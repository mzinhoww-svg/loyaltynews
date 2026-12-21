/**
 * Cards de executivos do setor de fidelidade (DP-138, 16/12/2026, escolha do proprietário).
 *
 * O conjunto `executive-cards/1` (data/executivos-fidelidade.v1.json) traz, por pessoa: nome, empresa, cargo atual, segmento, URL do perfil
 * público e, quando coletados, a foto padronizada (arquivo estático do portal) e a trajetória profissional do perfil público.
 *
 * Regras:
 *  - O cargo entra pelo contrato oficial `role-observation/1` como fonte SECUNDÁRIA (perfil público do LinkedIn): "a confirmar",
 *    nunca Move nem fato no portal (as regras de moves.ts continuam valendo).
 *  - Foto, trajetória, segmento e data de coleta vão para `person_extended` (a migração 0056 recusa qualquer outra chave).
 *  - Pessoa suprimida a pedido do titular nunca é recriada nem recebe atributo.
 *  - Idempotente: rodar de novo só revalida o cargo e regrava os atributos.
 *  - Sinal de troca de empresa (tarefa mensal) vai para `executive_change_signal`, pendente de revisão; nunca vira Move sozinho.
 */
import { createHash } from 'node:crypto';
import type { Db } from './db';
import { DEFAULT_CONFIG, type IntelligenceConfig } from './config';
import { ingestBatch, INGEST_SCHEMA_VERSION, type RoleObservationBatch } from './ingest';

const S = 'intelligence';
export const EXECUTIVE_CARDS_SCHEMA = 'executive-cards/1';
export const EXTENDED_KEYS = ['foto', 'trajetoria', 'segmento', 'coletado_em'] as const;

export interface CareerItem { org: string; title: string; from: string | null; to: string | null }
export interface ExecutiveCardInput {
  personName: string;
  orgName: string;
  title: string;
  segment: string;
  publicProfileUrl: string;
  /** Caminho do arquivo estático padronizado (ex.: /intelligence/executivos/abc.webp) ou null. */
  photo: string | null;
  career: CareerItem[];
}
export interface ExecutiveCardsDataset {
  schemaVersion: typeof EXECUTIVE_CARDS_SCHEMA;
  datasetId: string;
  collectedAt: string;
  collectedVia: string;
  decision: string;
  people: ExecutiveCardInput[];
}

const PHOTO = /^\/intelligence\/executivos\/[0-9a-f]{12}\.webp$/;
const PROFILE = /^https:\/\/(www\.)?linkedin\.com\/in\/[^/?#\s]+$/i;
const YM = /^\d{4}-\d{2}$/;

/** Confere o conjunto antes de qualquer gravação. Chave desconhecida em pessoa = recusado (nada de campo livre). */
export function validateExecutiveCards(x: unknown): string[] {
  const out: string[] = [];
  const ds = x as Partial<ExecutiveCardsDataset>;
  if (!ds || ds.schemaVersion !== EXECUTIVE_CARDS_SCHEMA) return [`schemaVersion deve ser ${EXECUTIVE_CARDS_SCHEMA}`];
  if (!ds.datasetId || !ds.collectedAt || Number.isNaN(Date.parse(ds.collectedAt))) out.push('datasetId/collectedAt inválidos');
  if (!Array.isArray(ds.people) || ds.people.length === 0) return [...out, 'people vazio'];
  const allowed = new Set(['personName', 'orgName', 'title', 'segment', 'publicProfileUrl', 'photo', 'career']);
  const seen = new Set<string>();
  ds.people.forEach((p, i) => {
    const w = `people[${i}]`;
    for (const k of Object.keys(p)) if (!allowed.has(k)) out.push(`${w}: chave não permitida ${k}`);
    for (const k of ['personName', 'orgName', 'title', 'segment'] as const) if (typeof p[k] !== 'string' || !p[k].trim()) out.push(`${w}.${k} vazio`);
    if (!PROFILE.test(p.publicProfileUrl ?? '')) out.push(`${w}.publicProfileUrl deve ser perfil público https://linkedin.com/in/...`);
    if (seen.has(p.publicProfileUrl)) out.push(`${w}: perfil repetido`);
    seen.add(p.publicProfileUrl);
    if (p.photo !== null && !PHOTO.test(p.photo ?? '')) out.push(`${w}.photo fora do padrão`);
    if (!Array.isArray(p.career)) out.push(`${w}.career deve ser lista`);
    else p.career.forEach((c, j) => {
      if (!c.org || !c.title) out.push(`${w}.career[${j}] sem empresa/cargo`);
      if (c.from !== null && !YM.test(c.from)) out.push(`${w}.career[${j}].from`);
      if (c.to !== null && !YM.test(c.to)) out.push(`${w}.career[${j}].to`);
    });
  });
  return out;
}

export interface ExecutiveLoadReport { people: number; ingested: number; attributes: number; skipped: number; rejected: number; reasons: Record<string, number> }

/** Carrega o conjunto (idempotente). `cfg.personIngestion` precisa estar ligado (flag intelligencePessoas). */
export async function loadExecutiveCards(db: Db, ds: ExecutiveCardsDataset, cfg: IntelligenceConfig = DEFAULT_CONFIG): Promise<ExecutiveLoadReport> {
  const issues = validateExecutiveCards(ds);
  if (issues.length) throw new Error(`conjunto executive-cards inválido: ${issues.slice(0, 5).join('; ')}`);
  const rep: ExecutiveLoadReport = { people: ds.people.length, ingested: 0, attributes: 0, skipped: 0, rejected: 0, reasons: {} };
  const bump = (k: string) => { rep.reasons[k] = (rep.reasons[k] ?? 0) + 1; };
  for (const p of ds.people) {
    const batch: RoleObservationBatch = {
      schemaVersion: INGEST_SCHEMA_VERSION,
      evidence: {
        sourceUrl: p.publicProfileUrl,
        sourceName: `Perfil público (LinkedIn) via ${ds.collectedVia}`.slice(0, 200),
        retrievedAt: ds.collectedAt,
        contentHash: `sha256:${createHash('sha256').update(`${p.personName}|${p.title}|${p.orgName}`).digest('hex')}`,
        excerpt: `${p.personName} — ${p.title} — ${p.orgName}`.slice(0, 500),
      },
      observations: [{
        personName: p.personName, publicProfileUrl: p.publicProfileUrl, orgName: p.orgName, title: p.title,
        kind: 'present', observedAt: ds.collectedAt, sourceLevel: 'secundaria',
      }],
    };
    const r = await ingestBatch(db, batch, cfg);
    const item = r.items[0];
    if (!item || item.status === 'rejected') { rep.rejected++; bump(item?.status === 'rejected' ? item.code : 'sem_resultado'); continue; }
    if (item.result.outcome === 'ignored' && item.result.reason === 'subject_suppressed') { rep.skipped++; bump('subject_suppressed'); continue; }
    rep.ingested++;
    // A pessoa pode já existir por outra via (ex.: citada em matéria) sem o perfil gravado: usa o id que a ingestão resolveu.
    const resolvedId = 'personId' in item.result ? (item.result.personId ?? null) : null;
    const row = (await db.query<{ id: string; ev: string }>(
      resolvedId
        ? `SELECT p.id, p.evidence_id AS ev FROM ${S}.person p WHERE p.id = $1 AND p.suppressed_at IS NULL`
        : `SELECT p.id, p.evidence_id AS ev FROM ${S}.person p WHERE p.public_profile_url = $1 AND p.suppressed_at IS NULL`,
      [resolvedId ?? p.publicProfileUrl],
    )).rows[0];
    if (!row) { rep.skipped++; bump('pessoa_nao_encontrada'); continue; }
    if (resolvedId) {
      await db.query(`UPDATE ${S}.person SET public_profile_url = $2 WHERE id = $1 AND public_profile_url IS NULL`, [row.id, p.publicProfileUrl]);
    }
    const attrs = { foto: p.photo, trajetoria: p.career, segmento: p.segment, coletado_em: ds.collectedAt.slice(0, 10) };
    await db.query(
      `INSERT INTO ${S}.person_extended (person_id, attributes, evidence_id, observed_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (person_id) DO UPDATE SET attributes = EXCLUDED.attributes, observed_at = EXCLUDED.observed_at`,
      [row.id, JSON.stringify(attrs), row.ev, ds.collectedAt],
    );
    rep.attributes++;
  }
  return rep;
}

// ---------------- Leitura para o Studio ----------------

export interface ExecutiveCard {
  id: string;
  name: string;
  profileUrl: string | null;
  organization: string | null;
  organizationId: string | null;
  title: string | null;
  certainty: 'declared' | 'inferred' | null;
  photo: string | null;
  segment: string | null;
  career: CareerItem[];
  collectedAt: string | null;
  pendingSignals: number;
}

/** Pessoas com card (atributos ampliados), sem suprimidas, com o cargo aberto mais recente. */
export async function listExecutiveCards(db: Db, opts: { segment?: string; q?: string } = {}): Promise<ExecutiveCard[]> {
  const params: unknown[] = [];
  const where: string[] = ['p.suppressed_at IS NULL'];
  if (opts.segment) { params.push(opts.segment); where.push(`x.attributes->>'segmento' = $${params.length}`); }
  if (opts.q) { params.push(`%${opts.q.toLowerCase()}%`); where.push(`(p.normalized_name LIKE $${params.length} OR lower(o.legal_name) LIKE $${params.length})`); }
  const rows = (await db.query<{
    id: string; full_name: string; public_profile_url: string | null; org: string | null; org_id: string | null; title: string | null;
    certainty: 'declared' | 'inferred' | null; attributes: Record<string, unknown>; pend: string;
  }>(
    `SELECT p.id, p.full_name, p.public_profile_url, o.legal_name AS org, o.id AS org_id, r.title, r.certainty, x.attributes,
            (SELECT count(*) FROM ${S}.executive_change_signal s WHERE s.person_id = p.id AND s.status = 'pendente')::text AS pend
       FROM ${S}.person p
       JOIN ${S}.person_extended x ON x.person_id = p.id
       LEFT JOIN LATERAL (SELECT ra.title, ra.certainty, ra.organization_id FROM ${S}.role_assignment ra
                           WHERE ra.person_id = p.id AND ra.valid_to IS NULL ORDER BY ra.valid_from DESC LIMIT 1) r ON true
       LEFT JOIN ${S}.organization o ON o.id = r.organization_id
      WHERE ${where.join(' AND ')}
      ORDER BY x.attributes->>'segmento', o.legal_name, p.full_name`,
    params,
  )).rows;
  return rows.map((r) => toCard(r));
}

export async function getExecutiveCard(db: Db, personId: string): Promise<ExecutiveCard | null> {
  const all = await db.query<{
    id: string; full_name: string; public_profile_url: string | null; org: string | null; org_id: string | null; title: string | null;
    certainty: 'declared' | 'inferred' | null; attributes: Record<string, unknown>; pend: string;
  }>(
    `SELECT p.id, p.full_name, p.public_profile_url, o.legal_name AS org, o.id AS org_id, r.title, r.certainty, x.attributes,
            (SELECT count(*) FROM ${S}.executive_change_signal s WHERE s.person_id = p.id AND s.status = 'pendente')::text AS pend
       FROM ${S}.person p
       JOIN ${S}.person_extended x ON x.person_id = p.id
       LEFT JOIN LATERAL (SELECT ra.title, ra.certainty, ra.organization_id FROM ${S}.role_assignment ra
                           WHERE ra.person_id = p.id AND ra.valid_to IS NULL ORDER BY ra.valid_from DESC LIMIT 1) r ON true
       LEFT JOIN ${S}.organization o ON o.id = r.organization_id
      WHERE p.id = $1 AND p.suppressed_at IS NULL`,
    [personId],
  );
  return all.rows[0] ? toCard(all.rows[0]) : null;
}

function toCard(r: {
  id: string; full_name: string; public_profile_url: string | null; org: string | null; org_id: string | null; title: string | null;
  certainty: 'declared' | 'inferred' | null; attributes: Record<string, unknown>; pend: string;
}): ExecutiveCard {
  const a = r.attributes ?? {};
  const photo = typeof a.foto === 'string' && PHOTO.test(a.foto) ? a.foto : null;
  return {
    id: r.id, name: r.full_name, profileUrl: r.public_profile_url, organization: r.org, organizationId: r.org_id, title: r.title,
    certainty: r.certainty, photo, segment: typeof a.segmento === 'string' ? a.segmento : null,
    career: Array.isArray(a.trajetoria) ? (a.trajetoria as CareerItem[]) : [],
    collectedAt: typeof a.coletado_em === 'string' ? a.coletado_em : null,
    pendingSignals: Number(r.pend) || 0,
  };
}

/** Resumo em uma linha da trajetória: anos no cargo atual, empresas anteriores mais recentes. Sem texto do perfil: só dados estruturados. */
export function careerSummary(career: CareerItem[], now = new Date()): string | null {
  if (!career.length) return null;
  const atual = career.find((c) => c.to === null);
  const anteriores = [...new Set(career.filter((c) => c.to !== null && c.org !== atual?.org).map((c) => c.org))].slice(0, 3);
  const partes: string[] = [];
  if (atual?.from) {
    const [y, m] = atual.from.split('-').map(Number) as [number, number];
    const meses = (now.getUTCFullYear() - y) * 12 + (now.getUTCMonth() + 1 - m);
    partes.push(meses >= 12 ? `${Math.floor(meses / 12)} ano${meses >= 24 ? 's' : ''} no cargo atual` : `${Math.max(meses, 0)} meses no cargo atual`);
  }
  if (anteriores.length) partes.push(`antes: ${anteriores.join(', ')}`);
  return partes.length ? partes.join('; ') : null;
}

// ---------------- Sinais de troca de empresa (tarefa mensal) ----------------

export interface NewsHit { url: string; title: string; text?: string; publishedAt?: string }
export type NewsSearch = (query: string, sinceIso: string) => Promise<NewsHit[]>;

/** Aplicado ao texto já sem acento (norm). */
const MOVE_WORDS = /\b(assume|assumiu|nomead[oa]|contrata(?:d[oa]|cao)?|anuncia|novo diretor|nova diretora|nov[oa] head|nov[oa] ceo|deixa|deixou|sai d[aoe]|chega a|chega ao|reforca|appointed|joins|named|hires)\b/i;
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Nome completo o bastante para buscar sem confundir: 2+ palavras e sobrenome não abreviado ("Rafael G." fica de fora). */
const fullName = (name: string) => { const t = norm(name).split(' '); const last = t[t.length - 1] ?? ''; return t.length >= 2 && !last.endsWith('.') && last.length >= 2; };

/** Notícia indica troca? Precisa citar o nome completo E um verbo de nomeação/saída. Só sinaliza; quem decide é a revisão. */
export function looksLikeMove(name: string, hit: NewsHit): boolean {
  if (!fullName(name)) return false; // nome abreviado ("Rafael G.") gera falso positivo
  const n = norm(name);
  const t = norm(`${hit.title} ${hit.text ?? ''}`);
  return t.includes(n) && MOVE_WORDS.test(t);
}

export interface ChangeScanReport { people: number; searched: number; signals: number; errors: number }

/** Uma passada: para cada pessoa com card, busca notícias desde `since` e grava sinais novos (idempotente por pessoa+URL). */
export async function scanExecutiveChanges(db: Db, search: NewsSearch, opts: { since: Date; maxPeople?: number; now?: Date; ownNews?: (name: string, sinceIso: string) => Promise<NewsHit[]> }): Promise<ChangeScanReport> {
  const people = await listExecutiveCards(db);
  const rep: ChangeScanReport = { people: people.length, searched: 0, signals: 0, errors: 0 };
  const sinceIso = opts.since.toISOString();
  // Com mais pessoas que o teto mensal, o ponto de partida gira a cada mês: todos são varridos em rodízio, com o mesmo custo.
  const max = opts.maxPeople ?? 500;
  const ref = opts.now ?? new Date();
  const start = people.length > max ? ((ref.getUTCFullYear() * 12 + ref.getUTCMonth()) * max) % people.length : 0;
  const turn = people.length > max ? [...people.slice(start), ...people.slice(0, start)].slice(0, max) : people;
  for (const p of turn) {
    if (!fullName(p.name)) continue;
    let hits: NewsHit[];
    try {
      hits = [...(await search(`"${p.name}" ${p.organization ?? ''}`.trim(), sinceIso)), ...(opts.ownNews ? await opts.ownNews(p.name, sinceIso) : [])];
      rep.searched++;
    } catch { rep.errors++; continue; }
    for (const h of hits) {
      if (!/^https:\/\//i.test(h.url) || !looksLikeMove(p.name, h)) continue;
      const ins = await db.query(
        `INSERT INTO ${S}.executive_change_signal (person_id, source_url, source_title, excerpt) VALUES ($1, $2, $3, $4)
         ON CONFLICT (person_id, source_url) DO NOTHING RETURNING id`,
        [p.id, h.url.slice(0, 2000), h.title.slice(0, 300), h.text ? h.text.slice(0, 500) : null],
      );
      if (ins.rows.length) rep.signals++;
    }
  }
  return rep;
}

export interface ChangeSignal { id: string; personId: string; personName: string; sourceUrl: string; sourceTitle: string; excerpt: string | null; detectedAt: string; status: string }

export async function listChangeSignals(db: Db, opts: { personId?: string; status?: 'pendente' | 'confirmado' | 'descartado' } = {}): Promise<ChangeSignal[]> {
  const params: unknown[] = [];
  const where: string[] = ['p.suppressed_at IS NULL'];
  if (opts.personId) { params.push(opts.personId); where.push(`s.person_id = $${params.length}`); }
  if (opts.status) { params.push(opts.status); where.push(`s.status = $${params.length}`); }
  const r = await db.query<{ id: string; person_id: string; full_name: string; source_url: string; source_title: string; excerpt: string | null; detected_at: string; status: string }>(
    `SELECT s.id, s.person_id, p.full_name, s.source_url, s.source_title, s.excerpt, s.detected_at::text, s.status
       FROM ${S}.executive_change_signal s JOIN ${S}.person p ON p.id = s.person_id
      WHERE ${where.join(' AND ')} ORDER BY s.detected_at DESC LIMIT 200`,
    params,
  );
  return r.rows.map((x) => ({ id: x.id, personId: x.person_id, personName: x.full_name, sourceUrl: x.source_url, sourceTitle: x.source_title, excerpt: x.excerpt, detectedAt: x.detected_at, status: x.status }));
}

export async function reviewChangeSignal(db: Db, id: string, status: 'confirmado' | 'descartado', reviewer: string): Promise<boolean> {
  const r = await db.query(
    `UPDATE ${S}.executive_change_signal SET status = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1 AND status = 'pendente' RETURNING id`,
    [id, status, reviewer],
  );
  return r.rows.length > 0;
}

// ---------------- Notícias do portal ligadas ao executivo ----------------

export interface RelatedArticle { slug: string; title: string; publishedAt: string | null; match: 'pessoa' | 'empresa' }

/** Matérias PUBLICADAS do próprio portal que citam o nome completo da pessoa (e, à parte, a empresa atual). Sem a tabela (pacote isolado), lista vazia. */
const PARTICULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'del', 'la']);
/** Nome completo e a forma curta que a imprensa usa (primeiro + último sobrenome): "Carla Patricia Cabral Da Fonseca" → "Carla Fonseca". */
export function nameVariants(name: string): string[] {
  const full = name.trim().replace(/\s+/g, ' ');
  const partes = full.split(' ').filter((p) => !PARTICULAS.has(p.toLowerCase()) && !/\.$/.test(p) && p.length > 1);
  const curto = partes.length >= 2 ? `${partes[0]} ${partes[partes.length - 1]}` : null;
  return curto && curto.toLowerCase() !== full.toLowerCase() ? [full, curto] : [full];
}

export async function relatedArticles(db: Db, name: string, organization: string | null, limit = 6): Promise<RelatedArticle[]> {
  const has = await db.query<{ t: string | null }>(`SELECT to_regclass('public.articles')::text AS t`);
  if (!has.rows[0]?.t) return [];
  const like = (t: string) => `%${t.replace(/[%_\\]/g, (c) => '\\' + c)}%`;
  const q = async (terms: string[], match: RelatedArticle['match']) =>
    (await db.query<{ slug: string; titulo: string; publicado_em: string | null }>(
      `SELECT slug, titulo, publicado_em::text FROM public.articles
        WHERE status = 'publicado' AND (titulo ILIKE ANY($1) OR resumo ILIKE ANY($1) OR corpo ILIKE ANY($1))
        ORDER BY publicado_em DESC NULLS LAST LIMIT $2`,
      [terms.map(like), limit],
    )).rows.map((r) => ({ slug: r.slug, title: r.titulo, publishedAt: r.publicado_em, match }));
  const pessoa = fullName(name) ? await q(nameVariants(name), 'pessoa') : [];
  // Empresa: nome próprio e palavra inteira. O pedaço de palavra dava "Stone" em outra palavra e "a esfera" da Sphere na Esfera (PR 266)
  const org = organization?.trim() ?? '';
  const inteira = (t: string) => `(^|[^[:alnum:]])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^[:alnum:]])`;
  const grafias = [...new Set([org, org.toUpperCase(), org.charAt(0).toUpperCase() + org.slice(1).toLowerCase()])].map(inteira);
  const empresa = org.length >= 3
    ? (await db.query<{ slug: string; titulo: string; publicado_em: string | null }>(
      `SELECT slug, titulo, publicado_em::text FROM public.articles
        WHERE status = 'publicado' AND (titulo ~ ANY($1) OR resumo ~ ANY($1) OR corpo ~ ANY($1))
        ORDER BY publicado_em DESC NULLS LAST LIMIT $2`,
      [grafias, limit],
    )).rows.map((r) => ({ slug: r.slug, title: r.titulo, publishedAt: r.publicado_em, match: 'empresa' as const }))
    : [];
  const seen = new Set(pessoa.map((a) => a.slug));
  return [...pessoa, ...empresa.filter((a) => !seen.has(a.slug))].slice(0, limit * 2);
}

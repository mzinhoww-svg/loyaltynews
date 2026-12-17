// LN 2027 (DP-141): carga das fichas de programas de fidelidade na subida do worker, para /programas não abrir vazia.
// Só com a flag lnProgramas (ADR-022). O arquivo (apps/workers/data/programas.v1.json) é texto da redação do Loyalty News, com fonte por
// bloco, como o Studio exige para publicar. Regras:
//  - cria SÓ programa cujo slug ainda não existe; programa que já existe (criado ou editado no Studio) nunca é tocado, nem suas mudanças;
//  - cada programa criado entra publicado, com a mesma foto pública que a publicação do Studio grava (fotoPublica), fontes por bloco,
//    mudanças com fonte (status publicado) e uma linha em ln_revisions (autor `sistema:carga-programas`);
//  - trava de sessão numa conexão única e tudo em uma transação: duas instâncias não carregam juntas e erro desfaz a carga inteira;
//  - registro inválido (texto acima do limite, bloco preenchido sem fonte, URL fora de https) recusa o arquivo inteiro antes de escrever.
// Logs: só contagens.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const BUNDLED_PROGRAMAS = 'apps/workers/data/programas.v1.json';
const LOCK_KEY = 'ln:programas-boot';
const AUTOR = 'sistema:carga-programas';

const TIPOS = ['aerea', 'banco', 'coalizao', 'varejo', 'cashback', 'hotelaria', 'cartao', 'outro'] as const;
const BLOCOS = ['geral', 'clube', 'acumulo', 'resgate', 'parceiros', 'validade', 'observacoes'] as const;
const CATEGORIAS = ['regras', 'parceiros', 'clube', 'validade', 'nome_marca', 'outro'] as const;
type Bloco = (typeof BLOCOS)[number];

export interface FonteArquivo { url: string; titulo: string }
export interface MudancaArquivo { data: string; categoria: string; resumo: string; url: string; titulo: string }
export interface ProgramaArquivo {
  slug: string; nome: string; tipo: string; empresa: string | null; site: string | null; motor: string | null; marca: string | null;
  resumo: string | null; temClube: boolean | null; nomeClube: string | null; niveis: string[]; parceiros: string[];
  acumulo: string | null; resgate: string | null; validade: string | null; observacoes: string | null;
  fontes: Partial<Record<Bloco, FonteArquivo[]>>; mudancas: MudancaArquivo[];
}
export interface ArquivoProgramas { versao: string; programas: ProgramaArquivo[] }

type Query = <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
export interface ProgramasConnection { db: { query: Query }; release: () => void }

export type ProgramasBootResult =
  | { status: 'off'; reason: string }
  | { status: 'skipped'; reason: 'locked' | 'invalid' | 'schema_missing' | 'file_missing' | 'nothing_to_create'; detail?: string }
  | { status: 'loaded'; criados: number; existentes: number; mudancas: number; fontes: number };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTPS = (u: unknown) => typeof u === 'string' && u.startsWith('https://') && u.length <= 500 && !/^https:\/\/[^/]*@/.test(u);
const txt = (v: unknown, max: number) => v === null || v === undefined || (typeof v === 'string' && v.trim().length > 0 && v.length <= max);

/** Campos de cada bloco (o mesmo mapa do Studio, lib/ln/programas.ts CAMPOS_DO_BLOCO). */
function blocosPreenchidos(p: ProgramaArquivo): Bloco[] {
  const cheio = (v: unknown) => v !== null && v !== undefined && (typeof v === 'boolean' || (Array.isArray(v) ? v.length > 0 : String(v).trim() !== ''));
  const campos: Record<Bloco, unknown[]> = {
    geral: [p.empresa, p.site, p.resumo], clube: [p.temClube, p.nomeClube, p.niveis], acumulo: [p.acumulo], resgate: [p.resgate],
    parceiros: [p.parceiros], validade: [p.validade], observacoes: [p.observacoes],
  };
  return BLOCOS.filter((b) => campos[b].some(cheio));
}

/** Valida o arquivo inteiro (pura). Devolve a lista de problemas; vazia = pode carregar. */
export function validarArquivoProgramas(a: unknown): string[] {
  const p: string[] = [];
  const arq = a as ArquivoProgramas;
  if (!arq || typeof arq !== 'object' || !Array.isArray(arq.programas)) return ['arquivo sem lista de programas'];
  const slugs = new Set<string>();
  const motores = new Set<string>();
  for (const x of arq.programas) {
    const s = String(x?.slug ?? '');
    const e = (m: string) => p.push(`${s || '(sem slug)'}: ${m}`);
    if (!SLUG.test(s) || s.length > 60) e('slug inválido');
    if (slugs.has(s)) e('slug repetido');
    slugs.add(s);
    if (x.motor) { if (motores.has(x.motor)) e('motor repetido'); motores.add(x.motor); }
    if (typeof x.nome !== 'string' || x.nome.length < 2 || x.nome.length > 80) e('nome fora de 2 a 80 caracteres');
    if (!(TIPOS as readonly string[]).includes(x.tipo)) e('tipo inválido');
    if (!txt(x.empresa, 120)) e('empresa acima de 120 caracteres');
    if (x.site !== null && !HTTPS(x.site)) e('site fora de https');
    if (!txt(x.resumo, 280)) e('resumo acima de 280 caracteres');
    if (!txt(x.nomeClube, 80)) e('nome do clube acima de 80 caracteres');
    if (!txt(x.acumulo, 4000) || !txt(x.resgate, 4000)) e('acúmulo ou resgate acima de 4000 caracteres');
    if (!txt(x.validade, 1000)) e('validade acima de 1000 caracteres');
    if (!txt(x.observacoes, 2000)) e('observações acima de 2000 caracteres');
    if (!Array.isArray(x.niveis) || x.niveis.some((n) => typeof n !== 'string' || !n.trim() || n.length > 60)) e('níveis inválidos');
    if (!Array.isArray(x.parceiros)) e('parceiros inválidos');
    for (const [b, l] of Object.entries(x.fontes ?? {})) {
      if (!(BLOCOS as readonly string[]).includes(b)) e(`bloco de fonte desconhecido ${b}`);
      for (const f of l ?? []) if (!HTTPS(f.url) || typeof f.titulo !== 'string' || f.titulo.length < 2 || f.titulo.length > 200) e(`fonte inválida no bloco ${b}`);
    }
    for (const b of blocosPreenchidos(x)) if (!x.fontes?.[b]?.length) e(`bloco ${b} preenchido sem fonte`);
    for (const m of x.mudancas ?? []) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(m.data)) e('mudança com data inválida');
      if (!(CATEGORIAS as readonly string[]).includes(m.categoria)) e('mudança com categoria inválida');
      if (typeof m.resumo !== 'string' || m.resumo.length < 10 || m.resumo.length > 300) e('mudança com resumo fora de 10 a 300 caracteres');
      if (!HTTPS(m.url) || typeof m.titulo !== 'string' || m.titulo.length < 2 || m.titulo.length > 200) e('mudança sem fonte válida');
    }
  }
  for (const x of arq.programas) for (const par of x.parceiros ?? []) if (!slugs.has(par) && !SLUG.test(par)) p.push(`${x.slug}: parceiro ${par} inválido`);
  return p;
}

/** Foto pública igual à que a publicação do Studio grava (apps/web/lib/ln/programas.ts fotoPublica). */
export function fotoDoArquivo(
  x: ProgramaArquivo,
  extra: { parceiros: { slug: string | null; nome: string }[]; agora: string },
) {
  const fontes: Partial<Record<Bloco, { url: string; titulo: string; verificadoEm: string }[]>> = {};
  for (const [b, l] of Object.entries(x.fontes ?? {})) if (l?.length) fontes[b as Bloco] = l.map((f) => ({ url: f.url, titulo: f.titulo, verificadoEm: extra.agora }));
  return {
    slug: x.slug, nome: x.nome, tipo: x.tipo, empresa: x.empresa, site: x.site, resumo: x.resumo, temClube: x.temClube, nomeClube: x.nomeClube,
    niveis: x.niveis, parceiros: extra.parceiros, acumulo: x.acumulo, resgate: x.resgate, validade: x.validade, observacoes: x.observacoes,
    marca: null, fontes, verificadoEm: extra.agora, publicadoEm: extra.agora,
  };
}

export async function bootProgramas(opts: {
  connect: () => Promise<ProgramasConnection>;
  flags?: (f: 'lnProgramas') => boolean;
  log?: (line: string) => void;
  cwd?: string;
  now?: () => Date;
  path?: string;
}): Promise<ProgramasBootResult> {
  const log = opts.log ?? ((l: string) => console.log(l));
  let on: boolean;
  try { on = (opts.flags ?? (() => false))('lnProgramas') === true; } catch { on = false; }
  if (!on) return { status: 'off', reason: 'flag lnProgramas desligada (ADR-022)' };
  const path = resolve(opts.cwd ?? process.cwd(), opts.path ?? BUNDLED_PROGRAMAS);
  if (!existsSync(path)) {
    log('[programas] não carregado: arquivo ausente no pacote');
    return { status: 'skipped', reason: 'file_missing' };
  }
  let arq: ArquivoProgramas;
  try { arq = JSON.parse(readFileSync(path, 'utf8')) as ArquivoProgramas; } catch { log('[programas] não carregado: arquivo ilegível'); return { status: 'skipped', reason: 'invalid' }; }
  const problemas = validarArquivoProgramas(arq);
  if (problemas.length) {
    log(`[programas] não carregado: ${problemas.length} problema(s) no arquivo; primeiro: ${problemas[0]}`);
    return { status: 'skipped', reason: 'invalid', detail: problemas[0] };
  }

  const conn = await opts.connect();
  const q = conn.db.query;
  let locked = false;
  try {
    const reg = await q<{ t: string | null }>(`SELECT to_regclass('public.ln_programs')::text AS t`);
    if (!reg.rows[0]?.t) { log('[programas] não carregado: tabelas da base de programas ausentes (migração 0057)'); return { status: 'skipped', reason: 'schema_missing' }; }
    const lk = await q<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY]);
    if (!lk.rows[0]?.ok) { log('[programas] outra instância está carregando; pulado'); return { status: 'skipped', reason: 'locked' }; }
    locked = true;

    const existentes = await q<{ id: string; slug: string; name: string; published: unknown; example: boolean }>(`SELECT id, slug, name, published, example FROM ln_programs`);
    const porSlug = new Map(existentes.rows.map((r) => [r.slug, r]));
    const motoresUsados = new Set((await q<{ m: string }>(`SELECT motor_program_id AS m FROM ln_programs WHERE motor_program_id IS NOT NULL`)).rows.map((r) => r.m));
    const novos = arq.programas.filter((x) => !porSlug.has(x.slug));
    if (!novos.length) { log(`[programas] nada a criar (${arq.programas.length} já existem)`); return { status: 'skipped', reason: 'nothing_to_create' }; }

    const agora = (opts.now ?? (() => new Date()))();
    const iso = agora.toISOString();
    const idDe = (slug: string) => porSlug.get(slug)?.id ?? `prog-${slug}`;
    const nomeDe = new Map<string, string>([...existentes.rows.map((r) => [r.slug, r.name] as const), ...arq.programas.map((x) => [x.slug, x.nome] as const)]);
    const noAr = new Set([...existentes.rows.filter((r) => r.published !== null && !r.example).map((r) => r.slug), ...novos.map((x) => x.slug)]);
    const conhecidos = new Set([...porSlug.keys(), ...novos.map((x) => x.slug)]);
    const marcas = new Map((await q<{ id: string; slug: string }>(`SELECT id, slug FROM ln_brands`)).rows.map((r) => [r.slug, r.id]));

    let nFontes = 0;
    let nMudancas = 0;
    await q('BEGIN');
    try {
      for (const x of novos) {
        const id = idDe(x.slug);
        const parceiros = x.parceiros.filter((s) => conhecidos.has(s));
        const motor = x.motor && !motoresUsados.has(x.motor) ? x.motor : null;
        const foto = fotoDoArquivo(x, { parceiros: parceiros.map((s) => ({ slug: noAr.has(s) ? s : null, nome: nomeDe.get(s) ?? s })), agora: iso });
        await q(
          `INSERT INTO ln_programs (id, slug, name, brand_id, company, kind, website, summary, has_club, club_name, tiers, transfer_partners,
             earn_rules, redeem_rules, points_validity, notes, status, owner_id, published_at, updated_at, verified_at, example, published, motor_program_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13,$14,$15,$16,'publicado',NULL,$17,$17,$17,false,$18::jsonb,$19)`,
          [id, x.slug, x.nome, (x.marca && marcas.get(x.marca)) || null, x.empresa, x.tipo, x.site, x.resumo, x.temClube, x.nomeClube,
            JSON.stringify(x.niveis), JSON.stringify(parceiros.map(idDe)), x.acumulo, x.resgate, x.validade, x.observacoes, agora, JSON.stringify(foto), motor],
        );
        for (const [b, l] of Object.entries(x.fontes ?? {})) {
          for (const [i, f] of (l ?? []).entries()) {
            const sid = `src-${x.slug}-${b}-${i + 1}`;
            await q(`INSERT INTO ln_sources (id, url, title, verified_at, verified_by, note) VALUES ($1,$2,$3,$4,$5,NULL) ON CONFLICT (id) DO NOTHING`, [sid, f.url, f.titulo, agora, AUTOR]);
            await q(`INSERT INTO ln_source_links (source_id, entity, entity_id, block) VALUES ($1,'program',$2,$3) ON CONFLICT DO NOTHING`, [sid, id, b]);
            nFontes++;
          }
        }
        for (const [i, m] of x.mudancas.entries()) {
          const cid = `chg-${x.slug}-${i + 1}`;
          const sid = `src-${x.slug}-mudanca-${i + 1}`;
          await q(`INSERT INTO ln_sources (id, url, title, verified_at, verified_by, note) VALUES ($1,$2,$3,$4,$5,NULL) ON CONFLICT (id) DO NOTHING`, [sid, m.url, m.titulo, agora, AUTOR]);
          await q(
            `INSERT INTO ln_program_changes (id, program_id, date, category, summary, source_id, news_id, status, example, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,NULL,'publicado',false,$7) ON CONFLICT (id) DO NOTHING`,
            [cid, id, m.data, m.categoria, m.resumo, sid, agora],
          );
          await q(`INSERT INTO ln_source_links (source_id, entity, entity_id, block) VALUES ($1,'program_change',$2,'geral') ON CONFLICT DO NOTHING`, [sid, cid]);
          nMudancas++;
        }
        await q(
          `INSERT INTO ln_revisions (id, entity, entity_id, author_id, from_status, to_status, comment, diff, created_at)
           VALUES ($1,'program',$2,$3,'rascunho','publicado',$4,NULL,$5)`,
          [`rev-${x.slug}-carga-${arq.versao}`.slice(0, 120), id, AUTOR, `Carga inicial da redação (${arq.versao}), autorizada pelo dono em 17/12/2026 (DP-141).`, agora],
        );
      }
      await q('COMMIT');
    } catch (e) {
      await q('ROLLBACK').catch(() => undefined);
      throw e;
    }
    const r = { status: 'loaded' as const, criados: novos.length, existentes: arq.programas.length - novos.length, mudancas: nMudancas, fontes: nFontes };
    log(`[programas] carga ${arq.versao}: ${r.criados} criados e publicados, ${r.existentes} já existiam, ${r.mudancas} mudanças, ${r.fontes} fontes`);
    return r;
  } finally {
    if (locked) await q(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}

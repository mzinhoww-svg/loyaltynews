// Matérias: CRUD, fontes, transições de estado e recibos de publicação (ADR-008).
// Regras: publicar só a partir de `aprovado`, com recibo da versão atual (hash do conteúdo igual), pela
// papel com permissão `publish` (a identidade de publicação do recibo é o canal `portal`, ADR-017 §5). Conteúdo publicado é imutável;
// `corrigido` registra errata (nota) sobre a versão publicada; corrigir o texto exige despublicar → rascunho.
import { and, asc, count, desc, eq, gte, ilike, inArray, like, ne, notInArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { schema } from '@ln/db';
import { canTransition, imageLabel, isImagePublishable, readingTimeMinutes, ContentType, ImageRights, type ArticleStatus } from '@ln/contracts';
import { can } from '@ln/auth';
import { draftContentSha256 } from '@ln/editorial';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { issueFromEditorial } from './editorial/receipt';
import { issueCorrectionReceipt } from './editorial/fabrica-correction';
import { evidenceIdsOf, gateFailures, PUBLISH_IDENTITY, rowContentSha, type ArticleRow } from './article-core';
import { publicImageOf, publicImagesOf } from './midia';
import { atribuicaoDe } from './atribuicao';
import { issueRevisionReceipt, openRevision } from './correcao';
import { HttpError, json, newId, parse, Paging, queryObject, readBody, type RouteFn } from './http';
import type { Db } from '@ln/auth';
import { SLUGS_REPETIDOS } from '@/lib/materias-unificadas';
import {
  ArticleCreate,
  ArticleQuery,
  ArticleSources,
  ArticleTransition,
  ArticleUpdate,
  ReceiptInput,
} from './schemas';

const EDITABLE: readonly ArticleStatus[] = ['rascunho', 'bloqueado'];
const PUBLISH_SET: readonly ArticleStatus[] = ['publicado', 'corrigido', 'despublicado'];
const NOTE_SET: readonly ArticleStatus[] = ['despublicado', 'corrigido', 'bloqueado'];

async function load(db: Db, id: string): Promise<ArticleRow> {
  const [row] = await db.select().from(schema.articles).where(eq(schema.articles.id, id));
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Matéria não encontrada.');
  return row;
}

const fonteSelect = {
  articleId: schema.articleSources.articleId,
  id: schema.evidences.id,
  sourceId: schema.evidences.sourceId,
  nome: schema.sources.nome,
  url: schema.evidences.url,
  capturadoEm: schema.evidences.capturadoEm,
  sha256: schema.evidences.sha256,
};

/** Fontes de UMA matéria com o nome legível da fonte (`sources.nome`), link e data de captura. */
async function fontesOf(db: Db, articleId: string) {
  return db
    .select(fonteSelect)
    .from(schema.articleSources)
    .innerJoin(schema.evidences, eq(schema.evidences.id, schema.articleSources.evidenceId))
    .innerJoin(schema.sources, eq(schema.sources.id, schema.evidences.sourceId))
    .where(eq(schema.articleSources.articleId, articleId))
    .orderBy(asc(schema.evidences.id));
}

/** Fonte pública mínima: nome legível, URL e data em que a fonte foi capturada/validada. */
export type FontePublica = { nome: string; url: string; capturadoEm: Date };

/**
 * Sem nome legível no cadastro não há proveniência: a linha não entra no payload público (fail-closed). O `nome` público é o do cadastro ou,
 * quando os termos da fonte exigem, a assinatura pelo endereço (parecer 88, item c; ./atribuicao). Só a projeção pública passa por aqui.
 */
export function fontePublicaDe(r: { nome: string | null; url: string; capturadoEm: Date }): FontePublica | null {
  const nome = (r.nome ?? '').trim();
  return nome ? { nome: atribuicaoDe(r.url, nome) ?? nome, url: r.url, capturadoEm: r.capturadoEm } : null;
}

/**
 * Projeção PÚBLICA das fontes: só `nome`, `url` e `capturadoEm`. `sourceId` (id interno da fonte) e `sha256` (hash de
 * captura) são metadados internos e não saem em rota pública (achado F1 da classificação de dados). Recebe as linhas
 * mesmo com campos a mais e devolve só os três permitidos.
 */
export function fontesPublicas<T extends { nome: string; url: string; capturadoEm: unknown }>(
  rows: readonly T[],
): { nome: string; url: string; capturadoEm: T['capturadoEm'] }[] {
  return rows.map((f) => ({ nome: f.nome, url: f.url, capturadoEm: f.capturadoEm }));
}

/** Fontes de várias matérias numa consulta (listagem), agrupadas por articleId. */
export async function fontesOfMany(db: Db, articleIds: string[]): Promise<Map<string, FontePublica[]>> {
  const out = new Map<string, FontePublica[]>();
  if (!articleIds.length) return out;
  const rows = await db
    .select(fonteSelect)
    .from(schema.articleSources)
    .innerJoin(schema.evidences, eq(schema.evidences.id, schema.articleSources.evidenceId))
    .innerJoin(schema.sources, eq(schema.sources.id, schema.evidences.sourceId))
    .where(inArray(schema.articleSources.articleId, articleIds))
    .orderBy(asc(schema.evidences.id));
  for (const r of rows) {
    const fonte = fontePublicaDe(r);
    if (!fonte) continue;
    const list = out.get(r.articleId) ?? [];
    list.push(fonte);
    out.set(r.articleId, list);
  }
  return out;
}

/** Primeira fonte nomeada do item; null quando não sobra nenhuma. */
export function fontePrincipal(fontes: readonly FontePublica[]): { nome: string; url: string } | null {
  const f = fontes[0];
  return f ? { nome: f.nome, url: f.url } : null;
}

/** Data de validação da proveniência: a captura mais recente entre as fontes citadas (com sha256). */
export function dataDeValidacao(fontes: readonly FontePublica[]): Date | null {
  let maior: Date | null = null;
  for (const f of fontes) if (!maior || f.capturadoEm > maior) maior = f.capturadoEm;
  return maior;
}

/** Imagem só sai pública com base de direito (D08): 'pendente' ou inválida vira null. */
function publishableImage(img: unknown): unknown {
  if (img == null) return null;
  const p = ImageRights.safeParse(img);
  return p.success && isImagePublishable(p.data) ? img : null;
}

/** ADR-018: rótulo visível ("Ilustração conceitual") para ilustração gerada; null nas demais. */
function withLabel(img: unknown): unknown {
  if (img == null || typeof img !== 'object') return img ?? null;
  return { ...(img as object), rotulo: imageLabel(img as { origem: never }) };
}

/** Imagem da LISTAGEM pública: só o que o card precisa (nada de origem, base de direito, edições ou ids internos). */
function imageCard(img: unknown) {
  if (img == null || typeof img !== 'object') return null;
  const i = img as { url?: string; textoAlternativo?: string; credito?: string; origem?: string };
  if (!i.url) return null;
  return { url: i.url, textoAlternativo: i.textoAlternativo ?? '', credito: i.credito ?? '', rotulo: imageLabel({ origem: i.origem as never }) };
}

function serialize(a: ArticleRow, withBody = true) {
  return {
    id: a.id,
    slug: a.slug,
    titulo: a.titulo,
    subtitulo: a.subtitulo,
    resumo: a.resumo,
    tipoConteudo: a.tipoConteudo,
    tempoLeituraMin: readingTimeMinutes(a.corpo),
    editoria: a.editoria,
    status: a.status,
    assinatura: a.assinatura,
    ...(withBody ? { corpo: a.corpo } : {}),
    imagem: a.imagem,
    classeDeDado: a.classeDeDado,
    patrocinado: a.patrocinado,
    rotuloPublieditorial: a.rotuloPublieditorial,
    versao: a.versao,
    publicadoEm: a.publicadoEm,
    criadoEm: a.criadoEm,
  };
}

/**
 * sha do conteúdo aprovado (ADR-017: função ÚNICA `publishedContentSha256`). Com rascunho no CMS editorial (mesmo id),
 * é `draftContentSha256` do RASCUNHO, a fonte da verdade; sem registro editorial (matéria só na tabela `articles`),
 * é calculado sobre a linha de `articles`. Recibo desse segundo caminho não é aceito pela rota de publicação do
 * Editorial (o hash difere: 409 sem efeito).
 */
async function approvedSha(db: Db, a: ArticleRow, evidenceIds: readonly string[]): Promise<string> {
  const rec = await new PgEditorialStore(db).getArticle(a.id);
  if (rec?.draft) return draftContentSha256(rec.draft);
  return rowContentSha(a, evidenceIds);
}

async function receiptFor(db: Db, a: ArticleRow) {
  const [r] = await db
    .select()
    .from(schema.publicationReceipts)
    .where(and(eq(schema.publicationReceipts.articleId, a.id), eq(schema.publicationReceipts.versao, a.versao)));
  return r ?? null;
}

/** Recibo da versão atual E com hash igual ao conteúdo de agora; senão null. */
async function validReceipt(db: Db, a: ArticleRow) {
  const r = await receiptFor(db, a);
  if (!r) return null;
  return r.conteudoSha256 === (await approvedSha(db, a, await evidenceIdsOf(db, a.id))) ? r : null;
}

async function assertEvidences(db: Db, ids: readonly string[]) {
  if (!ids.length) return;
  const found = await db.select({ id: schema.evidences.id }).from(schema.evidences).where(inArray(schema.evidences.id, [...ids]));
  const missing = ids.filter((i) => !found.some((f) => f.id === i));
  if (missing.length) throw new HttpError(422, 'UNKNOWN_EVIDENCE', 'Evidência inexistente.', { ids: missing });
}

async function assertEditoria(db: Db, slug: string) {
  const [e] = await db.select({ slug: schema.editorias.slug }).from(schema.editorias).where(eq(schema.editorias.slug, slug));
  if (!e) throw new HttpError(422, 'UNKNOWN_EDITORIA', 'Editoria inexistente (cadastre-a antes).', { slug });
}

// ---------- leitura (Studio) ----------
export const listArticles: RouteFn = async (_req, c) => {
  const q = parse(ArticleQuery.extend(Paging.shape), queryObject(c.url));
  const where = and(
    q.editoria ? eq(schema.articles.editoria, q.editoria) : undefined,
    q.status ? eq(schema.articles.status, q.status) : undefined,
    q.q ? ilike(schema.articles.titulo, `%${q.q.replace(/[%_\\]/g, '\\$&')}%`) : undefined,
  );
  const rows = await c.deps.db
    .select()
    .from(schema.articles)
    .where(where)
    .orderBy(desc(schema.articles.criadoEm), asc(schema.articles.id))
    .limit(q.limit)
    .offset(q.offset);
  const [total] = await c.deps.db.select({ n: count() }).from(schema.articles).where(where);
  return json({ data: rows.map((r) => serialize(r, false)), total: total?.n ?? 0, limit: q.limit, offset: q.offset });
};

export const getArticle: RouteFn = async (_req, c) => {
  const a = await load(c.deps.db, c.params.id ?? '');
  const [fontes, recibo, transicoes] = await Promise.all([
    fontesOf(c.deps.db, a.id),
    receiptFor(c.deps.db, a),
    c.deps.db
      .select()
      .from(schema.articleTransitions)
      .where(eq(schema.articleTransitions.articleId, a.id))
      .orderBy(asc(schema.articleTransitions.at)),
  ]);
  // P2-02 (auditoria do Studio): o Studio mostra QUEM aprovou pelo nome, não pelo id interno. Só o nome (nunca e-mail); null se o usuário não existe mais.
  let reciboView = recibo ? { ...recibo, aprovadorNome: null as string | null } : null;
  if (recibo && reciboView) {
    const [u] = await c.deps.db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, recibo.aprovador));
    reciboView = { ...reciboView, aprovadorNome: u?.name?.trim() || null };
  }
  return json({ data: { ...serialize(a), fontes, recibo: reciboView, transicoes } });
};

// ---------- escrita ----------
export const createArticle: RouteFn = async (req, c) => {
  const b = await readBody(req, ArticleCreate);
  await assertEditoria(c.deps.db, b.editoria);
  await assertEvidences(c.deps.db, b.evidenceIds);
  const id = newId();
  await c.deps.db.transaction(async (tx) => {
    await tx.insert(schema.articles).values({
      id,
      slug: b.slug,
      titulo: b.titulo,
      subtitulo: b.subtitulo ?? null,
      resumo: b.resumo ?? null,
      tipoConteudo: b.tipoConteudo,
      editoria: b.editoria,
      corpo: b.corpo,
      imagem: b.imagem ?? null,
      classeDeDado: b.classeDeDado,
      patrocinado: b.patrocinado,
      rotuloPublieditorial: b.rotuloPublieditorial ?? null,
    });
    if (b.evidenceIds.length) {
      await tx.insert(schema.articleSources).values([...new Set(b.evidenceIds)].map((evidenceId) => ({ articleId: id, evidenceId })));
    }
  });
  return json({ data: serialize(await load(c.deps.db, id)) }, 201, { location: `/api/materias/${id}` });
};

export const updateArticle: RouteFn = async (req, c) => {
  const b = await readBody(req, ArticleUpdate);
  const a = await load(c.deps.db, c.params.id ?? '');
  // ADR-019 §c.5: matéria publicada só muda por revisão de correção (caso aceito); a página fica como está até a publicação oficial
  if (a.status === 'publicado' || a.status === 'corrigido') return openRevision(c, a, b);
  if (b.casoCorrecaoId !== undefined) throw new HttpError(422, 'VALIDATION_ERROR', 'casoCorrecaoId só vale para matéria já publicada.', [{ path: 'casoCorrecaoId', message: 'matéria não publicada' }]);
  if (!EDITABLE.includes(a.status)) throw new HttpError(409, 'NOT_EDITABLE', `Matéria em ${a.status} não é editável.`);
  if (b.versaoEsperada !== a.versao) throw new HttpError(409, 'VERSION_MISMATCH', 'A matéria mudou; recarregue.', { versaoAtual: a.versao });
  if (b.editoria) await assertEditoria(c.deps.db, b.editoria);
  const patrocinado = b.patrocinado ?? a.patrocinado;
  const rotulo = b.rotuloPublieditorial === undefined ? a.rotuloPublieditorial : b.rotuloPublieditorial;
  if (patrocinado && !rotulo) throw new HttpError(422, 'VALIDATION_ERROR', 'Conteúdo pago sempre rotulado (F-074).', [{ path: 'rotuloPublieditorial', message: 'obrigatório' }]);
  const tipo = b.tipoConteudo ?? a.tipoConteudo;
  if (tipo === 'patrocinado' && !patrocinado) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Tipo patrocinado exige patrocinado=true (rótulo).', [{ path: 'patrocinado', message: 'obrigatório' }]);
  }
  const { versaoEsperada, ...fields } = b;
  delete fields.casoCorrecaoId; // só vale para matéria publicada (rejeitado acima)
  const updated = await c.deps.db
    .update(schema.articles)
    .set({ ...fields, versao: a.versao + 1 })
    .where(and(eq(schema.articles.id, a.id), eq(schema.articles.versao, versaoEsperada), inArray(schema.articles.status, [...EDITABLE])))
    .returning();
  if (!updated[0]) throw new HttpError(409, 'VERSION_MISMATCH', 'A matéria mudou; recarregue.');
  return json({ data: serialize(updated[0]) });
};

export const setArticleSources: RouteFn = async (req, c) => {
  const b = await readBody(req, ArticleSources);
  const a = await load(c.deps.db, c.params.id ?? '');
  if (!EDITABLE.includes(a.status)) throw new HttpError(409, 'NOT_EDITABLE', `Matéria em ${a.status} não é editável.`);
  if (b.versaoEsperada !== a.versao) throw new HttpError(409, 'VERSION_MISMATCH', 'A matéria mudou; recarregue.', { versaoAtual: a.versao });
  const ids = [...new Set(b.evidenceIds)];
  await assertEvidences(c.deps.db, ids);
  const next = await c.deps.db.transaction(async (tx) => {
    const upd = await tx
      .update(schema.articles)
      .set({ versao: a.versao + 1 })
      .where(and(eq(schema.articles.id, a.id), eq(schema.articles.versao, a.versao), inArray(schema.articles.status, [...EDITABLE])))
      .returning();
    if (!upd[0]) throw new HttpError(409, 'VERSION_MISMATCH', 'A matéria mudou; recarregue.');
    await tx.delete(schema.articleSources).where(eq(schema.articleSources.articleId, a.id));
    if (ids.length) await tx.insert(schema.articleSources).values(ids.map((evidenceId) => ({ articleId: a.id, evidenceId })));
    return upd[0];
  });
  return json({ data: { ...serialize(next), fontes: await fontesOf(c.deps.db, a.id) } });
};

export const deleteArticle: RouteFn = async (_req, c) => {
  const a = await load(c.deps.db, c.params.id ?? '');
  if (a.status !== 'rascunho') throw new HttpError(409, 'NOT_DELETABLE', 'Só rascunho pode ser excluído.');
  await c.deps.db.transaction(async (tx) => {
    await tx.delete(schema.articleSources).where(eq(schema.articleSources.articleId, a.id));
    await tx.delete(schema.articles).where(and(eq(schema.articles.id, a.id), eq(schema.articles.status, 'rascunho')));
  });
  return new Response(null, { status: 204 });
};

// ---------- recibo de publicação ----------
export const issueReceipt: RouteFn = async (req, c) => {
  const b = await readBody(req, ReceiptInput);
  // Com rascunho no CMS editorial (mesmo id), o recibo nasce DELE (ADR-017 §4): upsert em articles + recibo numa transação.
  const rec = await new PgEditorialStore(c.deps.db).getArticle(c.params.id ?? '');
  if (rec && b.correcao) return issueCorrectionReceipt(c, c.params.id ?? '', b, b.correcao); // recibo da versão corrigida (ADR-019 §c.5)
  if (b.correcao) throw new HttpError(409, 'NOT_FACTORY_ARTICLE', 'correcao só vale para matéria da Fábrica; a do CMS usa PATCH com casoCorrecaoId.');
  if (rec) return issueFromEditorial(c, c.params.id ?? '', b, rec);
  if (b.versao === undefined) throw new HttpError(400, 'VALIDATION_ERROR', 'Entrada inválida.', [{ path: 'versao', message: 'obrigatória' }]);
  const a = await load(c.deps.db, c.params.id ?? '');
  if (a.status === 'publicado' || a.status === 'corrigido') return issueRevisionReceipt(c, a, b); // recibo da revisão de correção (ADR-019 §c.5)
  if (a.status !== 'em_checagem') throw new HttpError(409, 'BAD_STATE', 'Recibo só é emitido para matéria em checagem.');
  if (b.versao !== a.versao) throw new HttpError(409, 'VERSION_MISMATCH', 'Versão do recibo difere da matéria.', { versaoAtual: a.versao });
  const evIds = await evidenceIdsOf(c.deps.db, a.id);
  const failures = gateFailures(a, evIds.length);
  if (failures.length) throw new HttpError(422, 'GATES_FAILED', 'A matéria não passa nas regras determinísticas.', failures);
  const hash = await approvedSha(c.deps.db, a, evIds);
  const existing = await receiptFor(c.deps.db, a);
  if (existing) {
    if (existing.conteudoSha256 === hash) return json({ data: existing }, 200);
    throw new HttpError(409, 'RECEIPT_STALE', 'Já existe recibo desta versão com outro conteúdo.');
  }
  const [r] = await c.deps.db
    .insert(schema.publicationReceipts)
    .values({
      id: newId(),
      articleId: a.id,
      versao: a.versao,
      conteudoSha256: hash,
      checagens: b.checagens,
      aprovador: c.session?.userId ?? 'desconhecido',
      identidadePublicacao: PUBLISH_IDENTITY,
      emitidoEm: c.deps.now(),
    })
    .returning();
  return json({ data: r }, 201);
};

// ---------- transições ----------
export const transitionArticle: RouteFn = async (req, c) => {
  const b = await readBody(req, ArticleTransition);
  const a = await load(c.deps.db, c.params.id ?? '');
  const session = c.session;
  if (!session) throw new HttpError(401, 'UNAUTHENTICATED', 'Autenticação obrigatória.');
  if (!canTransition(a.status, b.para)) {
    throw new HttpError(409, 'BAD_TRANSITION', `Transição ${a.status} → ${b.para} não permitida.`);
  }
  if (b.versaoEsperada !== undefined && b.versaoEsperada !== a.versao) {
    throw new HttpError(409, 'VERSION_MISMATCH', 'A matéria mudou; recarregue.', { versaoAtual: a.versao });
  }
  if (PUBLISH_SET.includes(b.para) && !can(session.role, 'materias', 'publish')) {
    throw new HttpError(403, 'FORBIDDEN', 'Sem permissão para publicar, despublicar ou corrigir.');
  }
  // Publicar e corrigir só pelo fluxo oficial (POST /api/studio/editorial/articles/{id}/publication): lá a flag, o recibo, o hash do
  // conteúdo, a projeção, a auditoria e o outbox (`article.published`/`article.corrected`) saem na MESMA transação. Esta rota genérica
  // nunca muda a matéria para 'publicado' nem 'corrigido' (nem com a flag ligada): recusa sem efeito algum.
  if (b.para === 'publicado' || b.para === 'corrigido') {
    if (!c.deps.flags.publicacaoPortal) throw new HttpError(403, 'FEATURE_DISABLED', 'Publicação desligada (flag publicacaoPortal).');
    throw new HttpError(409, 'USE_PUBLICATION_ROUTE', 'Publique pela rota de publicação do Editorial; esta rota não publica nem corrige.', {
      rota: `/api/studio/editorial/articles/${a.id}/publication`,
    });
  }
  if (NOTE_SET.includes(b.para) && !b.nota) throw new HttpError(422, 'NOTE_REQUIRED', 'Esta transição exige uma nota.');

  const evIds = await evidenceIdsOf(c.deps.db, a.id);
  let receiptId: string | null = null;
  if (b.para === 'em_checagem' && evIds.length < 1) {
    throw new HttpError(422, 'GATES_FAILED', 'Matéria sem fontes não vai para checagem.', ['fontes: ao menos uma evidência']);
  }
  if (b.para === 'aprovado') {
    const failures = gateFailures(a, evIds.length);
    if (failures.length) throw new HttpError(422, 'GATES_FAILED', 'A matéria não passa nas regras determinísticas.', failures);
    const receipt = await validReceipt(c.deps.db, a);
    if (!receipt) throw new HttpError(409, 'RECEIPT_REQUIRED', 'Exige recibo válido da versão atual.');
    receiptId = receipt.id;
  }

  const now = c.deps.now();
  const updated = await c.deps.db.transaction(async (tx) => {
    const upd = await tx
      .update(schema.articles)
      .set({ status: b.para })
      .where(and(eq(schema.articles.id, a.id), eq(schema.articles.status, a.status), eq(schema.articles.versao, a.versao)))
      .returning();
    if (!upd[0]) throw new HttpError(409, 'STATE_CONFLICT', 'A matéria mudou durante a operação; tente de novo.');
    await tx.insert(schema.articleTransitions).values({
      id: newId(),
      articleId: a.id,
      de: a.status,
      para: b.para,
      actorId: session.userId,
      nota: b.nota ?? null,
      receiptId,
      at: now,
    });
    return upd[0];
  });
  return json({ data: serialize(updated) });
};

// ---------- público (Portal): só publicado/corrigido ----------
const PUBLIC_STATUS = ['publicado', 'corrigido'] as const;

type ArticleRow2 = typeof schema.articles.$inferSelect;

/** Proveniência mínima do item público: uma fonte nomeada, a data de publicação e a data de validação. */
export type Proveniencia = {
  fonte: { nome: string; url: string };
  dataPublicacao: Date;
  dataValidacao: Date;
};

/** Proveniência do artigo, ou null quando falta fonte nomeada/publicação — nesse caso o item não sai. */
export function provenienciaDoArtigo(row: { publicadoEm: Date | null }, fontes: readonly FontePublica[]): Proveniencia | null {
  const fonte = fontePrincipal(fontes);
  const dataValidacao = dataDeValidacao(fontes);
  if (!fonte || !dataValidacao || !row.publicadoEm) return null;
  return { fonte, dataPublicacao: row.publicadoEm, dataValidacao };
}

/** Data da última correção de cada matéria corrigida (a mesma da errata). */
async function ultimasCorrecoes(db: Db, ids: string[]): Promise<Map<string, Date>> {
  if (!ids.length) return new Map();
  const t = schema.articleTransitions;
  const linhas = await db.select({ id: t.articleId, em: t.at }).from(t).where(and(inArray(t.articleId, ids), eq(t.para, 'corrigido'))).orderBy(asc(t.at));
  return new Map(linhas.map((l) => [l.id, l.em]));
}

/** Cartão público da matéria (o MESMO formato da listagem `/api/publico/materias`): serve a listagem e a home resolvida em `/api/publico/site`. */
export async function publicCards(db: Db, rows: ArticleRow2[], now: Date) {
  const [imagens, fontes, correcoes] = await Promise.all([
    publicImagesOf(db, rows.map((r) => publishableImage(r.imagem)), now),
    fontesOfMany(db, rows.map((r) => r.id)),
    ultimasCorrecoes(db, rows.filter((r) => r.status === 'corrigido').map((r) => r.id)),
  ]);
  return rows.map((r, i) => {
    const fontesDaMateria = fontes.get(r.id) ?? [];
    return {
      slug: r.slug,
      titulo: r.titulo,
      subtitulo: r.subtitulo,
      resumo: r.resumo,
      tipoConteudo: r.tipoConteudo,
      tempoLeituraMin: readingTimeMinutes(r.corpo),
      editoria: r.editoria,
      assinatura: r.assinatura,
      patrocinado: r.patrocinado,
      rotuloPublieditorial: r.rotuloPublieditorial,
      publicadoEm: r.publicadoEm,
      dataPublicacao: r.publicadoEm,
      dataValidacao: dataDeValidacao(fontesDaMateria),
      corrigida: r.status === 'corrigido',
      corrigidaEm: correcoes.get(r.id) ?? null,
      imagem: imageCard(imagens[i]),
      fontes: fontesDaMateria,
    };
  });
}

/**
 * Matéria publicada só aparece se tiver ao menos uma fonte COMPLETA: vínculo em `article_sources`, evidência e
 * `sources.nome` legível. `evidences.source_id` é anulável, então o vínculo sozinho não basta (a leitura não
 * confia no fluxo de escrita): sem nome de fonte a matéria não sai.
 */
const HAS_SOURCE = sql`EXISTS (
  SELECT 1
  FROM ${schema.articleSources}
  JOIN ${schema.evidences} ON ${schema.evidences.id} = ${schema.articleSources.evidenceId}
  JOIN ${schema.sources} ON ${schema.sources.id} = ${schema.evidences.sourceId}
  WHERE ${schema.articleSources.articleId} = ${schema.articles.id}
    AND btrim(${schema.sources.nome}) <> ''
)`;

/** Matérias que o público pode ver: publicado/corrigido, classe `public` e com ao menos uma fonte nomeada. */
export const publicArticlesWhere = (...extra: Array<ReturnType<typeof eq> | undefined>) =>
  and(inArray(schema.articles.status, [...PUBLIC_STATUS]), sql`${schema.articles.classeDeDado} = 'public'`, HAS_SOURCE, notInArray(schema.articles.slug, [...SLUGS_REPETIDOS]), ...extra);

/** Janelas de "Em alta", em dias de calendário (Brasília) contando hoje: a contagem é por dia, então 24h = hoje e ontem. */
const DIAS_DA_JANELA = { '24h': 2, '7d': 7, '30d': 30 } as const;
/** Mínimo de leituras para entrar no ranking: uma visita só não é "em alta". */
const LEITURAS_MINIMAS = 2;

/** Slugs mais lidos na janela, do maior para o menor (contagem própria, agregada e sem dado pessoal). Os números não saem na API. */
async function maisLidas(db: Db, janela: keyof typeof DIAS_DA_JANELA, now: Date): Promise<string[]> {
  const t = schema.analyticsPageViews;
  const desde = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(now.getTime() - (DIAS_DA_JANELA[janela] - 1) * 86_400_000));
  const total = sql<number>`sum(${t.views})::int`;
  const linhas = await db
    .select({ path: t.path })
    .from(t)
    .where(and(gte(t.day, desde), like(t.path, '/noticia/%'), ne(t.path, '/noticia/:id')))
    .groupBy(t.path)
    .having(gte(total, LEITURAS_MINIMAS))
    .orderBy(desc(total), asc(t.path))
    .limit(100);
  return linhas.map((l) => l.path.slice('/noticia/'.length));
}

/** Teto da listagem leve: o mesmo do sitemap (50 páginas de 100). */
const MAX_LEVES = 5000;
/** Slugs de uma matéria por vírgula (cartões que o portal já escolheu). */
const SlugsPedidos = z.string().max(3000).transform((v) => v.split(',').filter(Boolean)).pipe(z.array(z.string().max(250)).min(1).max(12));

export const publicListArticles: RouteFn = async (_req, c) => {
  // `tipo` (tipo de conteúdo: noticia, flash, analise…) combina com editoria, q, limit e offset; o `total` já reflete todos os filtros
  // `q` aparado antes do teto de 100: só espaços vira vazio (400, nunca "lista tudo que tem espaço"); " milhas " busca "milhas"
  const PublicQ = z.string().trim().min(1).max(100).optional();
  const q = parse(ArticleQuery.pick({ editoria: true }).extend({ q: PublicQ, tipo: ContentType.optional(), maisLidas: z.enum(['24h', '7d', '30d']).optional(), campos: z.literal('leves').optional(), slugs: SlugsPedidos.optional() }).extend(Paging.shape), queryObject(c.url));
  const ranking = q.maisLidas ? await maisLidas(c.deps.db, q.maisLidas, c.deps.now()) : null;
  const termo = q.q ? `%${q.q.replace(/[%_\\]/g, '\\$&')}%` : null;
  const where = and(
    inArray(schema.articles.status, [...PUBLIC_STATUS]),
    sql`${schema.articles.classeDeDado} = 'public'`,
    sql`${schema.articles.publicadoEm} IS NOT NULL`, // sem data de publicação não há proveniência completa
    HAS_SOURCE, // sem fonte nomeada o item não sai (fail-closed)
    notInArray(schema.articles.slug, [...SLUGS_REPETIDOS]), // a repetida leva para a que ficou
    q.editoria ? eq(schema.articles.editoria, q.editoria) : undefined,
    q.tipo ? eq(schema.articles.tipoConteudo, q.tipo) : undefined,
    ranking ? inArray(schema.articles.slug, ranking) : undefined,
    q.slugs ? inArray(schema.articles.slug, q.slugs) : undefined,
    termo ? or(ilike(schema.articles.titulo, termo), ilike(schema.articles.resumo, termo)) : undefined, // a busca casa título OU resumo
  );
  if (q.campos === 'leves') {
    // links internos do portal (SEO completo, R3): o acervo inteiro, sem corpo, imagem nem fontes; `limit` e `offset` não valem aqui
    const t = schema.articles;
    const leves = await c.deps.db
      .select({ slug: t.slug, titulo: t.titulo, resumo: t.resumo, editoria: t.editoria, publicadoEm: t.publicadoEm, patrocinado: t.patrocinado })
      .from(t).where(where).orderBy(desc(t.publicadoEm), asc(t.id)).limit(MAX_LEVES);
    return json({ data: leves, total: leves.length }, 200, { 'cache-control': 'public, max-age=60' });
  }
  const [rows, [total]] = await Promise.all([c.deps.db
    .select()
    .from(schema.articles)
    .where(where)
    .orderBy(
      ...(ranking?.length ? [sql`array_position(ARRAY[${sql.join(ranking.map((s) => sql`${s}`), sql`, `)}]::text[], ${schema.articles.slug})`] : []),
      desc(schema.articles.publicadoEm),
      asc(schema.articles.id),
    )
    .limit(q.limit)
    .offset(q.offset),
  c.deps.db.select({ n: count() }).from(schema.articles).where(where)]);
  // Defesa em profundidade: além do filtro SQL, só sai card com fonte nomeada e as duas datas.
  const data = (await publicCards(c.deps.db, rows, c.deps.now())).flatMap((card) =>
    card.fontes.length > 0 && card.dataPublicacao && card.dataValidacao ? [card] : [],
  );
  return json(
    { data, total: total?.n ?? 0, limit: q.limit, offset: q.offset },
    200,
    { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' },
  );
};

export const publicGetArticle: RouteFn = async (_req, c) => {
  const [a] = await c.deps.db
    .select()
    .from(schema.articles)
    .where(and(eq(schema.articles.slug, c.params.slug ?? ''), inArray(schema.articles.status, [...PUBLIC_STATUS]), sql`${schema.articles.classeDeDado} = 'public'`));
  if (!a) throw new HttpError(404, 'NOT_FOUND', 'Matéria não encontrada.');
  const [fontes, erratas] = await Promise.all([
    fontesOf(c.deps.db, a.id),
    c.deps.db
      .select({ nota: schema.articleTransitions.nota, em: schema.articleTransitions.at })
      .from(schema.articleTransitions)
      .where(and(eq(schema.articleTransitions.articleId, a.id), eq(schema.articleTransitions.para, 'corrigido')))
      .orderBy(asc(schema.articleTransitions.at)),
  ]);
  // A leitura não confia no fluxo: fonte sem nome legível não é proveniência; sem ela (ou sem data de
  // publicação) o item não sai — o mesmo 404 de inexistente.
  const fontesCompletas = fontes.flatMap((f) => {
    const fonte = fontePublicaDe(f);
    return fonte ? [fonte] : [];
  });
  const prov = provenienciaDoArtigo(a, fontesCompletas);
  if (!prov) throw new HttpError(404, 'NOT_FOUND', 'Matéria não encontrada.');
  // Campos públicos explícitos: nada interno (id, status, versão, classe de dado) sai por aqui.
  const pub = {
    slug: a.slug,
    titulo: a.titulo,
    subtitulo: a.subtitulo,
    resumo: a.resumo,
    tipoConteudo: a.tipoConteudo,
    tempoLeituraMin: readingTimeMinutes(a.corpo),
    editoria: a.editoria,
    assinatura: a.assinatura,
    corpo: a.corpo,
    imagem: withLabel(await publicImageOf(c.deps.db, publishableImage(a.imagem), c.deps.now())),
    patrocinado: a.patrocinado,
    rotuloPublieditorial: a.rotuloPublieditorial,
    publicadoEm: a.publicadoEm,
  };
  return json(
    {
      data: {
        ...pub,
        dataPublicacao: prov.dataPublicacao,
        dataValidacao: prov.dataValidacao,
        // F1 (classificação de dados): fonte pública só com nome, url e capturadoEm — sem sourceId/sha256.
        fontes: fontesPublicas(fontesCompletas),
        erratas,
      },
    },
    200,
    { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' },
  );
};

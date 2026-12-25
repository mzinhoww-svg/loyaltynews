// Webhook do Sorank, contrato versão 2: publica, atualiza e corrige artigos de /blog. As outras páginas do portal não são tocadas por aqui
// (decisão do proprietário, 25/12/2026: o Sorank tem uma área própria): correção para elas é recusada com 404.
//  - só responde 2xx depois de reler a página pública (no próprio servidor) e ver a mudança no HTML;
//  - Idempotency-Key aplicada devolve a mesma resposta; em processamento, 409; falha não é guardada;
//  - correção que o artigo não consegue mostrar é desfeita na hora e recusada com 404.
import { createHash, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { getDeps } from '@/app/api/_lib/deps';
import { SITE_URL } from '@/app/(portal)/_lib/site';
import { lerPagina, limparHtml, textoDe, type PaginaLida } from './html';
import { verArtigo } from './vista';
import { esquecerBlog, type Artigo } from './leitura';
import { enderecoDaImagem, slugDaUrl, slugDoCaminho, somarCorrecoes, type Correcoes, type RegraImagem } from './tipos';

const VERSAO = 2;
const CAPACIDADES = ['article.published', 'article.updated', 'article.audit_fix'] as const;
/** O contrato pede 5 MB; a folga cobre o envelope. */
const CORPO_MAX = 6 * 1024 * 1024;
/** O Sorank desiste em 30 s: entrega mais velha que isto morreu no meio e pode ser refeita. */
const ENTREGA_PRESA_MS = 60_000;
const LEITURA_MS = 8_000;

class Recusa extends Error {
  constructor(readonly status: number, mensagem: string) { super(mensagem); }
}
type Objeto = Record<string, unknown>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
interface Resposta { status: number; corpo: Objeto }

const responder = (status: number, corpo: Objeto) => Response.json(corpo, { status, headers: { 'cache-control': 'no-store' } });
const objeto = (v: unknown): Objeto | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Objeto) : null);
const texto = (v: unknown): string => (typeof v === 'string' ? v.replaceAll('\0', '').trim() : '');
const linha = (v: unknown): string => texto(v).replace(/\s+/g, ' ');
const urlDeImagem = (v: unknown): string | null => {
  const s = texto(v);
  try { return /^https?:$/.test(new URL(s).protocol) ? s : null; } catch { return null; }
};

/** Idioma que o navegador entende; o resto vira português. */
const idioma = (v: string): string => {
  try { return Intl.getCanonicalLocales(v)[0] ?? 'pt-BR'; } catch { return 'pt-BR'; }
};

/** Segredo exato, em tempo constante. Sem segredo no servidor a rota recusa tudo. */
export function autorizado(req: Request, segredo = process.env.SORANK_WEBHOOK_SECRET): boolean {
  const h = (s: string) => createHash('sha256').update(s, 'utf8').digest();
  const igual = timingSafeEqual(h(req.headers.get('authorization') ?? ''), h(`Bearer ${segredo ?? ''}`));
  return igual && (segredo ?? '').length >= 32;
}

// ---------------------------------------------------------------- página pública

export interface PaginaNoAr { status: number; html: string }
type Leitor = (caminho: string) => Promise<PaginaNoAr>;

async function lerDoServidor(caminho: string): Promise<PaginaNoAr> {
  const url = `http://127.0.0.1:${process.env.PORT || 3000}${caminho}`;
  const r = await fetch(url, { cache: 'no-store', redirect: 'manual', headers: { accept: 'text/html', 'user-agent': 'LoyaltyNews-Conferencia/1.0' }, signal: AbortSignal.timeout(LEITURA_MS) });
  const html = r.ok && (r.headers.get('content-type') ?? '').includes('text/html') ? await r.text() : '';
  return { status: r.status, html };
}
let leitor: Leitor = lerDoServidor;
/** Testes sem servidor trocam a leitura; `null` volta ao normal. */
export const setLeitorParaTeste = (l: Leitor | null): void => { leitor = l ?? lerDoServidor; };

async function abrir(slug: string): Promise<PaginaNoAr> {
  try { return await leitor(`/blog/${slug}`); } catch { throw new Recusa(503, 'The page could not be read right now. Try again.'); }
}

/** A data de atualização nunca fica antes da de publicação. */
const depoisDe = (a: Artigo, agora: Date) => (agora > a.publishedAt ? agora : a.publishedAt);
const urlDoArtigo = (slug: string) => `${SITE_URL}/blog/${slug}`;

// ---------------------------------------------------------------- idempotência

async function reservar(db: Db, chave: string, evento: string, agora: Date): Promise<Resposta | null> {
  const t = schema.blogEntregas;
  const nova = await db.insert(t).values({ chaveIdem: chave, evento, iniciadaEm: agora }).onConflictDoNothing().returning({ c: t.chaveIdem });
  if (nova.length) return null;
  const [e] = await db.select().from(t).where(eq(t.chaveIdem, chave));
  if (e?.status) return { status: e.status, corpo: e.resposta as Objeto };
  const retomada = await db.update(t).set({ iniciadaEm: agora })
    .where(and(eq(t.chaveIdem, chave), isNull(t.status), lt(t.iniciadaEm, new Date(agora.getTime() - ENTREGA_PRESA_MS)))).returning({ c: t.chaveIdem });
  if (retomada.length) return null;
  throw new Recusa(409, 'This request is already being processed.');
}

/** Uma gravação por vez em todo o blog: dois pedidos do mesmo artigo não se atropelam. */
const gravar = <T>(db: Db, f: (tx: Tx) => Promise<T>): Promise<T> => db.transaction(async (tx) => {
  await tx.execute(sql`select pg_advisory_xact_lock(7030063)`);
  return f(tx);
});

// ---------------------------------------------------------------- artigos

type DadosDoArtigo = Pick<Artigo, 'title' | 'metaDescription' | 'contentHtml' | 'featuredImageUrl' | 'featuredImageAlt' | 'language' | 'businessName'>;

function lerArtigoRecebido(p: Objeto): { id: string; slug: string; dados: DadosDoArtigo } {
  const a = objeto(p.article);
  if (!a) throw new Recusa(400, 'Missing article.');
  const id = typeof a.id === 'number' ? String(a.id) : texto(a.id);
  const title = linha(a.title);
  const contentHtml = limparHtml(texto(a.content), { site: SITE_URL });
  if (!id || id.length > 200) throw new Recusa(400, 'Missing article.id.');
  if (!title) throw new Recusa(400, 'Missing article.title.');
  if (!textoDe(contentHtml)) throw new Recusa(400, 'Missing article.content.');
  const foto = objeto(a.featured_image);
  const featuredImageUrl = urlDeImagem(foto?.url);
  return {
    id,
    slug: emSlug(texto(a.slug)) || emSlug(title) || 'artigo',
    dados: {
      title, contentHtml,
      metaDescription: linha(a.meta_description),
      featuredImageUrl,
      featuredImageAlt: featuredImageUrl ? linha(foto?.alt) || title : null,
      language: idioma(texto(a.language)),
      businessName: linha(objeto(p.business)?.name) || 'Loyalty News',
    },
  };
}

const emSlug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 120).replace(/^-+|-+$/g, '');

async function slugLivre(tx: Tx, base: string): Promise<string> {
  const t = schema.blogArtigos;
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await tx.select({ s: t.slug }).from(t).where(eq(t.slug, slug))).length) return slug;
  }
}

/** Data do pedido, nunca no futuro. */
function dataDoPedido(p: Objeto, agora: Date): Date {
  const d = new Date(texto(p.timestamp));
  return Number.isNaN(d.getTime()) || d > agora ? agora : d;
}

/**
 * Edição que chega depois de uma correção: o campo que o Sorank mudou agora vale; a correção dos outros continua. Sem isto, um texto
 * novo ficaria escondido atrás de uma reescrita antiga.
 */
function correcoesQueFicam(antes: Artigo, novo: DadosDoArtigo): Correcoes {
  const fica: Correcoes = { ...(antes.correcoes as Correcoes) };
  if (novo.title !== antes.title) { delete fica.title; delete fica.h1; }
  if (novo.metaDescription !== antes.metaDescription) delete fica.meta_description;
  if (novo.contentHtml !== antes.contentHtml) delete fica.content;
  if (fica.json_ld && (novo.title !== antes.title || novo.metaDescription !== antes.metaDescription || novo.featuredImageUrl !== antes.featuredImageUrl)) delete fica.json_ld;
  if (novo.featuredImageUrl !== antes.featuredImageUrl && fica.images) fica.images = fica.images.filter((r) => !r.hero);
  return fica;
}

async function aplicarArtigo(db: Db, p: Objeto, evento: 'article.published' | 'article.updated', revisao: number, agora: Date): Promise<Resposta & { alvo: string }> {
  const t = schema.blogArtigos;
  const { id, slug, dados } = lerArtigoRecebido(p);
  const r = await gravar(db, async (tx) => {
    const [antes] = await tx.select().from(t).where(eq(t.sorankArticleId, id));
    if (!antes) {
      if (evento === 'article.updated') throw new Recusa(404, 'Unknown article.');
      const publishedAt = dataDoPedido(p, agora);
      const novo: Artigo = { sorankArticleId: id, correcoes: {}, slug: await slugLivre(tx, slug), ...dados, revision: revisao, publishedAt, updatedAt: publishedAt };
      await tx.insert(t).values(novo);
      return { artigo: novo, criado: true };
    }
    if (revisao < antes.revision) return { artigo: antes, criado: false }; // versão mais velha que a do ar: não aplica
    const mudou = (Object.keys(dados) as (keyof DadosDoArtigo)[]).some((k) => dados[k] !== antes[k]);
    const [artigo] = await tx.update(t).set({ ...dados, revision: revisao, ...(mudou ? { correcoes: correcoesQueFicam(antes, dados), updatedAt: depoisDe(antes, agora) } : {}) })
      .where(eq(t.sorankArticleId, id)).returning();
    return { artigo: artigo!, criado: false };
  });
  esquecerBlog();
  const { artigo } = r;
  const url = urlDoArtigo(artigo.slug);
  const c = artigo.correcoes as Correcoes;
  const pag = await abrir(artigo.slug);
  const lida = lerPagina(pag.html);
  if (pag.status !== 200 || lida.canonical !== url || !lida.h1.includes(linha(c.h1 ?? artigo.title)) || !lida.corpos.includes(verArtigo(artigo).marca)) {
    // o artigo está gravado; repetir o pedido confere de novo, sem duplicar
    throw new Recusa(503, 'The article was saved but is not live yet. Try again.');
  }
  return { alvo: id, status: r.criado ? 201 : 200, corpo: { sorank_webhook_version: VERSAO, status: evento === 'article.updated' ? 'updated' : 'published', article_url: url } };
}

// ---------------------------------------------------------------- correções de auditoria

function lerMudancas(p: Objeto): Correcoes {
  const c = objeto(p.changes);
  if (!c) throw new Recusa(400, 'Missing changes.');
  const v: Correcoes = {};
  for (const k of ['title', 'h1', 'meta_description'] as const) {
    if (c[k] === undefined || c[k] === null) continue;
    const s = linha(c[k]);
    if (!s) throw new Recusa(400, `Empty changes.${k}.`);
    v[k] = s;
  }
  if (c.content !== undefined && c.content !== null) {
    v.content = limparHtml(texto(c.content), { site: SITE_URL });
    if (!textoDe(v.content)) throw new Recusa(400, 'Empty changes.content.');
  }
  if (Array.isArray(c.images)) {
    const regras = c.images.flatMap((bruta): RegraImagem[] => {
      const i = objeto(bruta);
      if (!i) return [];
      const new_src = texto(i.new_src) ? urlDeImagem(i.new_src) : undefined;
      if (new_src === null) throw new Recusa(400, 'Invalid changes.images[].new_src.');
      const r: RegraImagem = { src: texto(i.src), ...(new_src ? { new_src } : {}), ...(typeof i.alt === 'string' ? { alt: linha(i.alt) } : {}), ...(i.placement === 'hero' ? { hero: true } : {}) };
      return (r.src || r.hero) && (r.new_src || r.alt !== undefined) ? [r] : [];
    });
    if (regras.length) v.images = regras;
  }
  if (c.json_ld !== undefined) {
    if (c.json_ld !== null && typeof c.json_ld !== 'object') throw new Recusa(400, 'Invalid changes.json_ld.');
    v.json_ld = c.json_ld;
  }
  if (!Object.keys(v).length) throw new Recusa(400, 'No supported change.');
  return v;
}

/** Slug do artigo a corrigir: pela URL ou, sem ela, pelo slug. Outra página do site ou outro domínio não tem correção por aqui. */
function slugDoPedido(p: Objeto): string | null {
  const page = objeto(p.page);
  const url = texto(page?.url);
  if (url) return slugDaUrl(url, SITE_URL);
  const slug = texto(page?.slug).replace(/^\/?(blog\/)?/, '');
  return slugDoCaminho(`/blog/${slug}`);
}

/** JSON com as chaves em ordem: o banco (jsonb) não guarda a ordem recebida. */
const canonico = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (objeto(x) ? Object.fromEntries(Object.entries(x as Objeto).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

/** O que foi pedido e não apareceu no HTML público; vazio = está no ar. */
function faltaNoAr(pedido: Correcoes, artigo: Artigo, lida: PaginaLida): string[] {
  const falta: string[] = [];
  if (pedido.title !== undefined && lida.title !== pedido.title) falta.push('title');
  if (pedido.h1 !== undefined && !lida.h1.includes(pedido.h1)) falta.push('h1');
  if (pedido.meta_description !== undefined && lida.meta_description !== pedido.meta_description) falta.push('meta_description');
  if (pedido.content !== undefined && !lida.corpos.includes(verArtigo(artigo).marca)) falta.push('content');
  // as datas do bloco são sempre as da página, então a conferência é pela quantidade
  if (pedido.json_ld !== undefined && lida.json_ld.length !== (pedido.json_ld ? 1 : 0)) falta.push('json_ld');
  const end = (s: string) => enderecoDaImagem(s, SITE_URL);
  for (const r of pedido.images ?? []) {
    const alvo = r.new_src ?? r.src;
    const certa = lida.images.some((i) => (!alvo || end(i.src) === end(alvo)) && (r.alt === undefined || linha(i.alt) === r.alt));
    // numa reescrita, a imagem antiga pode ter saído junto com o texto antigo
    const saiu = pedido.content !== undefined && !r.hero && !lida.images.some((i) => end(i.src) === end(r.src));
    if (!certa && !saiu) falta.push('images');
  }
  return [...new Set(falta)];
}

async function aplicarCorrecao(db: Db, p: Objeto, agora: Date): Promise<Resposta & { alvo: string }> {
  const pedido = lerMudancas(p);
  const slug = slugDoPedido(p);
  const a = schema.blogArtigos;
  const h = schema.blogCorrecoes;
  const feito = await gravar(db, async (tx) => {
    const [antes] = slug ? await tx.select().from(a).where(eq(a.slug, slug)) : [];
    if (!antes) throw new Recusa(404, 'Unknown page: only the articles under /blog can be changed.');
    const correcoes = somarCorrecoes(antes.correcoes as Correcoes, pedido);
    if (canonico(correcoes) === canonico(antes.correcoes)) return { antes, artigo: antes, registro: null };
    const [artigo] = await tx.update(a).set({ correcoes, updatedAt: depoisDe(antes, agora) }).where(eq(a.sorankArticleId, antes.sorankArticleId)).returning();
    const [registro] = await tx.insert(h).values({ sorankArticleId: antes.sorankArticleId, mudancas: pedido, anterior: antes.correcoes, criadoEm: agora }).returning({ id: h.id });
    return { antes, artigo: artigo!, registro: registro!.id };
  });
  const { antes, artigo, registro } = feito;

  const desfazer = async () => {
    if (registro === null) return;
    await gravar(db, async (tx) => {
      await tx.update(a).set({ correcoes: antes.correcoes, updatedAt: antes.updatedAt }).where(eq(a.sorankArticleId, antes.sorankArticleId));
      await tx.delete(h).where(eq(h.id, registro));
    });
  };
  let falta: string[];
  try {
    const r = await abrir(artigo.slug);
    if (r.status !== 200) throw new Recusa(503, 'The page is temporarily unavailable. Try again.');
    falta = faltaNoAr(pedido, artigo, lerPagina(r.html));
  } catch (e) {
    await desfazer();
    throw e;
  }
  if (falta.length) {
    await desfazer();
    throw new Recusa(404, `This page cannot show the change: ${falta.join(', ')}.`);
  }
  return { alvo: artigo.sorankArticleId, status: 200, corpo: { sorank_webhook_version: VERSAO, status: 'updated' } };
}

/** Um pedido por vez: a conferência no ar e o eventual desfazer não se misturam com outra gravação. */
let fila: Promise<unknown> = Promise.resolve();
function emFila<T>(f: () => Promise<T>): Promise<T> {
  const minha = fila.then(f, f);
  fila = minha.catch(() => undefined);
  return minha;
}

// ---------------------------------------------------------------- entrada

async function guardarChaveIndexNow(db: Db, p: Objeto, agora: Date): Promise<void> {
  const chave = objeto(p.indexnow)?.key;
  if (typeof chave !== 'string' || !/^[A-Za-z0-9-]{8,128}$/.test(chave)) return;
  await db.insert(schema.blogEstado).values({ chave: 'indexnow', valor: chave, atualizadoEm: agora })
    .onConflictDoUpdate({ target: schema.blogEstado.chave, set: { valor: chave, atualizadoEm: agora } });
}

async function lerCorpo(req: Request): Promise<Objeto> {
  if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) throw new Recusa(400, 'Only JSON is accepted.');
  if (Number(req.headers.get('content-length') ?? 0) > CORPO_MAX) throw new Recusa(413, 'Body too large.');
  const bruto = await req.text();
  if (Buffer.byteLength(bruto) > CORPO_MAX) throw new Recusa(413, 'Body too large.');
  let v: unknown;
  try { v = JSON.parse(bruto); } catch { throw new Recusa(400, 'Invalid JSON.'); }
  const o = objeto(v);
  if (!o) throw new Recusa(400, 'Invalid JSON.');
  return o;
}

export async function receberWebhook(req: Request): Promise<Response> {
  if (!autorizado(req)) return responder(401, { error: 'Unauthorized' });
  let reserva: { db: Db; chave: string } | null = null;
  try {
    const p = await lerCorpo(req);
    const evento = p.event;
    if (evento !== 'webhook.test' && !CAPACIDADES.includes(evento as never)) throw new Recusa(400, 'Unknown event.');
    const deps = getDeps();
    if (!deps) throw new Recusa(503, 'Storage is not available. Try again.');
    const { db } = deps;
    const agora = deps.now();
    await guardarChaveIndexNow(db, p, agora);
    if (evento === 'webhook.test') return responder(200, { sorank_webhook_version: VERSAO, capabilities: [...CAPACIDADES] });

    const chave = texto(req.headers.get('idempotency-key')).slice(0, 300) || null;
    if (chave) {
      const pronta = await reservar(db, chave, evento as string, agora);
      if (pronta) return responder(pronta.status, pronta.corpo);
      reserva = { db, chave };
    }
    const revisao = Math.min(2_147_483_647, Math.max(0, Math.trunc(Number(req.headers.get('x-sorank-article-revision') ?? 0)) || 0));
    const r = await emFila(() => (evento === 'article.audit_fix'
      ? aplicarCorrecao(db, p, agora)
      : aplicarArtigo(db, p, evento as 'article.published' | 'article.updated', revisao, agora)));
    if (chave) await db.update(schema.blogEntregas).set({ status: r.status, resposta: r.corpo, alvo: r.alvo }).where(eq(schema.blogEntregas.chaveIdem, chave));
    return responder(r.status, r.corpo);
  } catch (e) {
    if (reserva) await reserva.db.delete(schema.blogEntregas).where(and(eq(schema.blogEntregas.chaveIdem, reserva.chave), isNull(schema.blogEntregas.status))).catch(() => undefined);
    if (e instanceof Recusa) return responder(e.status, { error: e.message });
    console.error('[blog] falha no webhook:', e instanceof Error ? e.message.split('\n')[0]!.slice(0, 200) : 'erro');
    return responder(503, { error: 'Temporary failure. Try again.' });
  }
}

// ---------------------------------------------------------------- gestão (mesmo segredo; não faz parte do contrato)

/** Lista artigos e correções. */
export async function listarGestao(req: Request): Promise<Response> {
  if (!autorizado(req)) return responder(401, { error: 'Unauthorized' });
  const deps = getDeps();
  if (!deps) return responder(503, { error: 'Storage is not available.' });
  const a = schema.blogArtigos;
  const [artigos, correcoes] = await Promise.all([
    deps.db.select({ id: a.sorankArticleId, slug: a.slug, title: a.title, revision: a.revision, publishedAt: a.publishedAt, updatedAt: a.updatedAt }).from(a).orderBy(desc(a.publishedAt)),
    deps.db.select().from(schema.blogCorrecoes).orderBy(desc(schema.blogCorrecoes.id)).limit(200),
  ]);
  return responder(200, { artigos, correcoes });
}

/** `{ acao: 'excluir_artigo', id }` tira um artigo do blog; `{ acao: 'desfazer', id }` volta o artigo ao que era antes da correção. */
export async function executarGestao(req: Request): Promise<Response> {
  if (!autorizado(req)) return responder(401, { error: 'Unauthorized' });
  const deps = getDeps();
  if (!deps) return responder(503, { error: 'Storage is not available.' });
  try {
    const p = await lerCorpo(req);
    const agora = deps.now();
    if (p.acao === 'excluir_artigo') {
      const a = schema.blogArtigos;
      const id = texto(p.id);
      const saiu = await gravar(deps.db, async (tx) => {
        const [r] = await tx.delete(a).where(eq(a.sorankArticleId, id)).returning({ slug: a.slug });
        if (r) await tx.delete(schema.blogEntregas).where(eq(schema.blogEntregas.alvo, id));
        return r?.slug;
      });
      esquecerBlog();
      return saiu ? responder(200, { excluido: saiu }) : responder(404, { error: 'Unknown article.' });
    }
    if (p.acao === 'desfazer') {
      const h = schema.blogCorrecoes;
      const a = schema.blogArtigos;
      const id = Number(p.id);
      const slug = await gravar(deps.db, async (tx) => {
        const [r] = Number.isSafeInteger(id) ? await tx.select().from(h).where(and(eq(h.id, id), isNull(h.desfeitoEm))) : [];
        if (!r) return null;
        // as correções seguintes foram feitas por cima desta: saem junto
        await tx.update(h).set({ desfeitoEm: agora }).where(and(eq(h.sorankArticleId, r.sorankArticleId), gte(h.id, r.id), isNull(h.desfeitoEm)));
        await tx.delete(schema.blogEntregas).where(and(eq(schema.blogEntregas.alvo, r.sorankArticleId), eq(schema.blogEntregas.evento, 'article.audit_fix')));
        const [artigo] = await tx.select().from(a).where(eq(a.sorankArticleId, r.sorankArticleId));
        await tx.update(a).set({ correcoes: r.anterior, updatedAt: depoisDe(artigo!, agora) }).where(eq(a.sorankArticleId, r.sorankArticleId));
        return artigo!.slug;
      });
      return slug ? responder(200, { desfeito: slug }) : responder(404, { error: 'Unknown fix.' });
    }
    return responder(400, { error: 'Unknown action.' });
  } catch (e) {
    if (e instanceof Recusa) return responder(e.status, { error: e.message });
    console.error('[blog] falha na gestão:', e instanceof Error ? e.message.split('\n')[0]!.slice(0, 200) : 'erro');
    return responder(503, { error: 'Temporary failure. Try again.' });
  }
}

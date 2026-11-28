// Seed de STAGING 100% rotulado. Só para o ambiente de staging (APP_ENV=staging): produção e qualquer outro valor recusam.
//   node dist/seed-staging.js apply    cria o conjunto de demonstração (idempotente: ids fixos `seed-stg-*`)
//   node dist/seed-staging.js check    confere que TODA linha do seed carrega o rótulo e que o SEO está em noindex
//   node dist/seed-staging.js remove   apaga só as linhas do seed (por id), nada mais
//   node dist/seed-staging.js fix-home acerta NO LUGAR os títulos de seção da home do seed (sem o rótulo de demonstração); idempotente, só staging
// Regras: (1) toda linha tem id `seed-stg-*`; (2) todo texto de CONTEÚDO visível ao leitor (matéria: título, subtítulo, resumo, corpo; evento:
// título, local; nota e SEO) começa com `[DEMO · staging]` ou o traz; o rótulo NUNCA vai em nome de seção (título de bloco da home) nem de
// editoria: o que é fictício é o conteúdo, não a estrutura do site (reauditoria do staging N-02); (3) a matéria fictícia NUNCA tem recibo inventado e só cita a fonte de
// DEMONSTRAÇÃO do próprio seed (nome com o rótulo, endereço `.invalid`, inativa), como os eventos: a leitura pública só mostra matéria com fonte
// nomeada (fail-closed; decisão do PM, 28/11); nunca fonte real; (4) o SEO do seed é `noindex` (staging não indexa);
// (5) nada de e-mail, pessoa ou empresa real; (6) o seed não toca em linha que não seja dele. As dez editorias são dado de referência
// oficial (@ln/contracts), não demonstração: entram só se faltarem e não contam como seed.
// Build: npm run build:seed-staging -w @ln/workers. Nunca imprime URL, senha nem PEM.
import { createHash } from 'node:crypto';
import { and, eq, inArray, like, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { audit } from '@ln/auth';
import type { Db } from '@ln/auth';
import { EDITORIAS } from '@ln/contracts';
import { schema } from '@ln/db';
import { pgPoolConfig } from '@ln/db/tls';

export const SEED_PREFIX = 'seed-stg-';
export const SEED_LABEL = '[DEMO · staging]';
const NOTICE = 'Conteúdo fictício de demonstração do ambiente de staging. Não é notícia nem informação real.';
/** Fonte FICTÍCIA do seed: `.invalid` nunca resolve (RFC 2606), então não há como confundi-la com fonte real nem coletá-la. */
export const SEED_SOURCE_ID = `${SEED_PREFIX}src-demo`;
export const SEED_SOURCE_NAME = `${SEED_LABEL} Fonte fictícia`;
export const SEED_SOURCE_URL = 'https://example.invalid/seed-staging';
const corpoDoSeed = `${SEED_LABEL} ${NOTICE}\n\nEste texto existe só para o staging exercitar listas, páginas e rotas. A fonte listada é fictícia (demonstração): não há recibo de revisão nem fato verificado por trás dele.`;
/** Texto das versões anteriores do seed (dizia não haver fonte): trocado no lugar quando a fonte de demonstração é ligada. */
const corpoAntigo = `${SEED_LABEL} ${NOTICE}\n\nEste texto existe só para o staging exercitar listas, páginas e rotas. Não há fonte, recibo de revisão nem fato verificado por trás dele.`;

export class SeedRefused extends Error {}

/** Só `APP_ENV=staging` semeia. Produção, vazio ou qualquer outro valor recusam (falha fechada). */
export function assertStaging(env: Record<string, string | undefined>): void {
  if (env.APP_ENV !== 'staging') throw new SeedRefused(`seed recusado: APP_ENV=${env.APP_ENV ? env.APP_ENV : '(vazio)'}; só vale em staging`);
}

const tag = (t: string) => `${SEED_LABEL} ${t}`;

/** Títulos REAIS das seções da home do seed (N-02/D-3): o rótulo de demonstração fica no conteúdo e na faixa de vitrine do portal, nunca aqui. */
export const HOME_TITULOS: Readonly<Record<string, string>> = { topo: 'Destaques', mercado: 'Mercado', ultimas: 'Últimas notícias', agenda: 'Agenda' };

const ARTIGOS = [
  { n: 1, editoria: 'mercado', titulo: 'Programa fictício amplia a rede de parceiros', publicada: true },
  { n: 2, editoria: 'programas', titulo: 'Clube fictício revisa regras de acúmulo', publicada: true },
  { n: 3, editoria: 'pontos', titulo: 'Campanha fictícia de bônus de transferência', publicada: true },
  { n: 4, editoria: 'bancos', titulo: 'Cartão fictício lança nova categoria', publicada: true },
  { n: 5, editoria: 'varejo', titulo: 'Cashback fictício chega a novas lojas', publicada: true },
  { n: 6, editoria: 'tech', titulo: 'Rascunho fictício sobre personalização', publicada: false },
] as const;

const EVENTOS = [
  { n: 1, titulo: 'Encontro fictício de fidelidade', inicio: '2099-03-10', fim: '2099-03-11' },
  { n: 2, titulo: 'Seminário fictício de CRM', inicio: '2099-05-20', fim: '2099-05-20' },
  { n: 3, titulo: 'Painel fictício de cartões', inicio: '2099-08-04', fim: '2099-08-05' },
] as const;

const artigoSlug = (n: number, editoria: string) => `demo-staging-${n}-${editoria}`;

export interface SeedReport {
  editoriasCriadas: number;
  artigos: number;
  /** Ligações matéria → fonte de demonstração criadas nesta chamada. */
  fontes: number;
  eventos: number;
  documentosSite: number;
}

/** Cria o conjunto (idempotente). Devolve o que foi criado nesta chamada (0 em chamadas repetidas). */
export async function applyStagingSeed(db: Db, env: Record<string, string | undefined>, now: Date = new Date()): Promise<SeedReport> {
  assertStaging(env);
  const report: SeedReport = { editoriasCriadas: 0, artigos: 0, fontes: 0, eventos: 0, documentosSite: 0 };
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    // dado de referência oficial: só as que faltam
    const ja = new Set((await t.select({ slug: schema.editorias.slug }).from(schema.editorias)).map((e) => e.slug));
    const faltam = EDITORIAS.filter((e) => !ja.has(e.slug));
    if (faltam.length) {
      await t.insert(schema.editorias).values(faltam.map((e) => ({ slug: e.slug, nome: e.nome }))).onConflictDoNothing();
      report.editoriasCriadas = faltam.length;
    }

    for (const a of ARTIGOS) {
      const id = `${SEED_PREFIX}art-${a.n}`;
      const slug = artigoSlug(a.n, a.editoria);
      const feito = await t.insert(schema.articles).values({
        id,
        slug,
        titulo: tag(a.titulo),
        subtitulo: tag('Demonstração'),
        resumo: `${SEED_LABEL} ${NOTICE}`,
        editoria: a.editoria,
        status: a.publicada ? 'publicado' : 'rascunho',
        corpo: corpoDoSeed,
        classeDeDado: 'public',
        publicadoEm: a.publicada ? new Date(now.getTime() - a.n * 86_400_000) : null,
      }).onConflictDoNothing().returning({ id: schema.articles.id });
      report.artigos += feito.length;

      // fonte de demonstração (também em staging já semeado pela versão anterior: repetir o `apply` liga a fonte)
      await t.insert(schema.sources).values({ id: SEED_SOURCE_ID, nome: SEED_SOURCE_NAME, url: SEED_SOURCE_URL, tipo: 'site' }).onConflictDoNothing();
      const evidenceId = `${SEED_PREFIX}evd-${a.n}`;
      await t.insert(schema.evidences).values({
        id: evidenceId, sourceId: SEED_SOURCE_ID, url: `${SEED_SOURCE_URL}/materia-${a.n}`, capturadoEm: now,
        sha256: createHash('sha256').update(`${id}\n${corpoDoSeed}`).digest('hex'),
      }).onConflictDoNothing();
      const ligada = await t.insert(schema.articleSources).values({ articleId: id, evidenceId }).onConflictDoNothing().returning({ articleId: schema.articleSources.articleId });
      report.fontes += ligada.length;
      await t.update(schema.articles).set({ corpo: corpoDoSeed }).where(and(eq(schema.articles.id, id), eq(schema.articles.corpo, corpoAntigo)));
    }

    for (const e of EVENTOS) {
      const feito = await t.insert(schema.agendaEvents).values({
        id: `${SEED_PREFIX}ev-${e.n}`,
        titulo: tag(e.titulo),
        inicio: e.inicio,
        fim: e.fim,
        local: tag('Local fictício'),
        editorias: [],
        patrocinado: false,
        fonteUrl: 'https://example.invalid/seed-staging',
        moderacao: 'aprovado',
        origem: 'interno',
      }).onConflictDoNothing().returning({ id: schema.agendaEvents.id });
      report.eventos += feito.length;
    }

    // Home e SEO publicados (F-29). O SEO é `noindex`: staging não indexa nada, nem o seed.
    const publicadas = ARTIGOS.filter((a) => a.publicada).map((a) => artigoSlug(a.n, a.editoria));
    const docs: Array<{ tipo: 'home' | 'seo_global'; conteudo: unknown }> = [
      {
        tipo: 'home',
        conteudo: {
          blocos: [
            // títulos de SEÇÃO sem rótulo (N-02): o rótulo fica nas matérias e nos eventos que aparecem dentro delas
            { tipo: 'destaque', id: 'topo', titulo: HOME_TITULOS.topo, materiaSlugs: publicadas.slice(0, 3) },
            { tipo: 'lista_editoria', id: 'mercado', titulo: HOME_TITULOS.mercado, editoria: 'mercado', limite: 3 },
            { tipo: 'ultimas', id: 'ultimas', titulo: HOME_TITULOS.ultimas, limite: 6 },
            { tipo: 'agenda', id: 'agenda', titulo: HOME_TITULOS.agenda, limite: 3 },
          ],
        },
      },
      {
        tipo: 'seo_global',
        conteudo: {
          tituloPadrao: tag('Loyalty News'),
          descricaoPadrao: `${SEED_LABEL} Ambiente de staging com conteúdo fictício. Não indexar.`,
          indexacao: 'noindex',
          sitemap: { incluirMaterias: false },
          dadosEstruturados: { organizacao: { nome: tag('Loyalty News'), url: 'https://staging.invalid', sameAs: [] } },
        },
      },
    ];
    for (const d of docs) {
      const id = `${SEED_PREFIX}site-${d.tipo}`;
      const [existe] = await t.select({ id: schema.siteDocumentos.id }).from(schema.siteDocumentos).where(eq(schema.siteDocumentos.id, id));
      if (existe) continue;
      // só entra como versão em vigor se o tipo ainda não tem documento publicado (não passa por cima do que alguém publicou)
      const [tem] = await t.select({ id: schema.siteDocumentos.id }).from(schema.siteDocumentos).where(and(eq(schema.siteDocumentos.tipo, d.tipo), inArray(schema.siteDocumentos.estado, ['publicado', 'agendado'])));
      if (tem) continue;
      const [m] = await t.select({ v: sql<number>`coalesce(max(${schema.siteDocumentos.versao}), 0)::int` }).from(schema.siteDocumentos).where(eq(schema.siteDocumentos.tipo, d.tipo));
      await t.insert(schema.siteDocumentos).values({
        id, tipo: d.tipo, versao: (m?.v ?? 0) + 1, estado: 'publicado', conteudo: d.conteudo, publicadoEm: now, nota: tag('seed de staging'), criadoPor: 'seed-staging', criadoEm: now,
      });
      report.documentosSite += 1;
    }

    await audit(t, { actorId: 'seed-staging', actorRole: 'cli', action: 'staging.seed_aplicado', resource: 'staging', resourceId: 'seed', detalhe: { ...report }, at: now });
  });
  return report;
}

export interface SeedCheck {
  ok: boolean;
  /** Linhas do seed por tabela. */
  linhas: Record<string, number>;
  /** Problemas (vazio quando ok). */
  problemas: string[];
}

/** Confere que toda linha do seed tem rótulo visível e que o SEO do seed é noindex. Só leitura. */
export async function checkStagingSeed(db: Db): Promise<SeedCheck> {
  const problemas: string[] = [];
  const linhas: Record<string, number> = {};
  const rotulado = (...textos: Array<string | null | undefined>) => textos.every((t) => typeof t === 'string' && t.includes(SEED_LABEL));

  // editoria é dado de referência: o rótulo de demonstração nunca vai no nome dela
  for (const e of await db.select().from(schema.editorias)) if (e.nome.includes(SEED_LABEL)) problemas.push(`editoria ${e.slug} com rótulo de demonstração no nome`);

  const arts = await db.select().from(schema.articles).where(like(schema.articles.id, `${SEED_PREFIX}%`));
  linhas.articles = arts.length;
  for (const a of arts) if (!rotulado(a.titulo, a.subtitulo, a.resumo, a.corpo)) problemas.push(`matéria ${a.id} sem rótulo em título/subtítulo/resumo/corpo`);
  // Toda matéria do seed cita a fonte de demonstração (sem ela some do portal) e SÓ ela: fonte real ou de terceiro faz a conferência falhar.
  if (arts.length > 0) {
    const ligadas = await db
      .select({ articleId: schema.articleSources.articleId, evidenceId: schema.evidences.id, url: schema.evidences.url, sourceId: schema.sources.id, nome: schema.sources.nome, base: schema.sources.url, ativo: schema.sources.ativo })
      .from(schema.articleSources)
      .innerJoin(schema.evidences, eq(schema.evidences.id, schema.articleSources.evidenceId))
      .innerJoin(schema.sources, eq(schema.sources.id, schema.evidences.sourceId))
      .where(inArray(schema.articleSources.articleId, arts.map((a) => a.id)));
    const ficticia = (u: string) => { try { return new URL(u).hostname.endsWith('.invalid'); } catch { return false; } };
    for (const a of arts) {
      const doArtigo = ligadas.filter((l) => l.articleId === a.id);
      if (doArtigo.length === 0) problemas.push(`matéria ${a.id} do seed sem a fonte de demonstração (rode apply)`);
      for (const l of doArtigo) {
        const ok = l.sourceId === SEED_SOURCE_ID && l.evidenceId.startsWith(SEED_PREFIX) && rotulado(l.nome) && ficticia(l.base) && ficticia(l.url) && !l.ativo;
        if (!ok) problemas.push(`matéria ${a.id} do seed cita fonte que não é a de demonstração (rótulo, endereço .invalid, inativa): ${l.evidenceId}`);
      }
    }
    linhas.article_sources = ligadas.length;
  }

  const evs = await db.select().from(schema.agendaEvents).where(like(schema.agendaEvents.id, `${SEED_PREFIX}%`));
  linhas.agenda_events = evs.length;
  for (const e of evs) if (!rotulado(e.titulo, e.local)) problemas.push(`evento ${e.id} sem rótulo em título/local`);

  const docs = await db.select().from(schema.siteDocumentos).where(like(schema.siteDocumentos.id, `${SEED_PREFIX}%`));
  linhas.site_documentos = docs.length;
  for (const d of docs) {
    if (!rotulado(d.nota)) problemas.push(`documento ${d.id} sem rótulo na nota`);
    const c = d.conteudo as { tituloPadrao?: string; indexacao?: string; blocos?: Array<{ titulo?: string }> };
    if (d.tipo === 'seo_global') {
      if (!rotulado(c.tituloPadrao)) problemas.push(`documento ${d.id} sem rótulo no título padrão`);
      if (c.indexacao !== 'noindex') problemas.push(`documento ${d.id}: o SEO do seed precisa ser noindex`);
    }
    // N-02: nome de seção NÃO leva o rótulo de demonstração (o conteúdo dentro dela é que leva)
    if (d.tipo === 'home') for (const b of c.blocos ?? []) if (typeof b.titulo === 'string' && b.titulo.includes(SEED_LABEL)) problemas.push(`documento ${d.id}: título de seção "${b.titulo}" com rótulo de demonstração`);
  }
  return { ok: problemas.length === 0, linhas, problemas };
}

export interface FixHomeReport {
  /** O documento `seed-stg-site-home` existe? */
  documentoDoSeed: boolean;
  /** Títulos de seção trocados agora (0 = já estava certo: idempotente). */
  titulosAlterados: number;
  /** A home EM VIGOR (publicada) é outro documento? Então ele não é tocado aqui (é do Studio); só avisamos. */
  homePublicadaDeOutro: string | null;
  /** Títulos com o rótulo na home em vigor de outro documento (precisam de ajuste pelo Studio). */
  rotuloNaHomeDeOutro: number;
}

/**
 * Acerta NO LUGAR os títulos de seção do documento de home DO SEED (`seed-stg-site-home`): staging já semeado com a versão antiga tinha
 * "[DEMO · staging] Destaques/Últimas/Agenda" (N-02/D-3) e o `apply` não sobrescreve documento existente. Só staging. Só esse documento e só o campo
 * `titulo` dos blocos conhecidos (topo, mercado, ultimas, agenda); matérias, slugs, limites, versão, estado e datas ficam iguais. Idempotente
 * (a segunda execução não muda nada). Se a home publicada for OUTRO documento (publicado pelo Studio), ele não é alterado: só aparece no relatório.
 */
export async function fixStagingHome(db: Db, env: Record<string, string | undefined>, now: Date = new Date()): Promise<FixHomeReport> {
  assertStaging(env);
  const report: FixHomeReport = { documentoDoSeed: false, titulosAlterados: 0, homePublicadaDeOutro: null, rotuloNaHomeDeOutro: 0 };
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const id = `${SEED_PREFIX}site-home`;
    const [doc] = await t.select().from(schema.siteDocumentos).where(eq(schema.siteDocumentos.id, id)).for('update');
    if (doc) {
      report.documentoDoSeed = true;
      const c = doc.conteudo as { blocos?: Array<{ id?: string; titulo?: unknown } & Record<string, unknown>> } & Record<string, unknown>;
      const blocos = (c.blocos ?? []).map((b) => {
        const certo = typeof b.id === 'string' ? HOME_TITULOS[b.id] : undefined;
        if (certo !== undefined && b.titulo !== certo) {
          report.titulosAlterados += 1;
          return { ...b, titulo: certo };
        }
        return b;
      });
      if (report.titulosAlterados > 0) {
        await t.update(schema.siteDocumentos).set({ conteudo: { ...c, blocos } }).where(eq(schema.siteDocumentos.id, id));
        await audit(t, { actorId: 'seed-staging', actorRole: 'cli', action: 'staging.seed_home_corrigida', resource: 'staging', resourceId: id, detalhe: { titulosAlterados: report.titulosAlterados }, at: now });
      }
    }
    const [vigor] = await t.select().from(schema.siteDocumentos).where(and(eq(schema.siteDocumentos.tipo, 'home'), eq(schema.siteDocumentos.estado, 'publicado')));
    if (vigor && vigor.id !== id) {
      report.homePublicadaDeOutro = vigor.id;
      const blocos = ((vigor.conteudo as { blocos?: Array<{ titulo?: unknown }> }).blocos ?? []);
      report.rotuloNaHomeDeOutro = blocos.filter((b) => typeof b.titulo === 'string' && b.titulo.includes(SEED_LABEL)).length;
    }
  });
  return report;
}

/** Apaga só o que é do seed (por id `seed-stg-*`). Matéria vem depois dos documentos que a citam. */
export async function removeStagingSeed(db: Db, env: Record<string, string | undefined>, now: Date = new Date()): Promise<Record<string, number>> {
  assertStaging(env);
  const out: Record<string, number> = {};
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    out.site_documentos = (await t.delete(schema.siteDocumentos).where(like(schema.siteDocumentos.id, `${SEED_PREFIX}%`)).returning({ id: schema.siteDocumentos.id })).length;
    out.agenda_events = (await t.delete(schema.agendaEvents).where(like(schema.agendaEvents.id, `${SEED_PREFIX}%`)).returning({ id: schema.agendaEvents.id })).length;
    await t.delete(schema.articleSources).where(like(schema.articleSources.articleId, `${SEED_PREFIX}%`));
    out.articles = (await t.delete(schema.articles).where(like(schema.articles.id, `${SEED_PREFIX}%`)).returning({ id: schema.articles.id })).length;
    // evidência/fonte de demonstração só saem se nada fora do seed as estiver usando (o seed não toca em linha alheia)
    out.evidences = (await t.delete(schema.evidences).where(and(like(schema.evidences.id, `${SEED_PREFIX}%`), sql`NOT EXISTS (SELECT 1 FROM ${schema.articleSources} WHERE ${schema.articleSources.evidenceId} = ${schema.evidences.id})`)).returning({ id: schema.evidences.id })).length;
    out.sources = (await t.delete(schema.sources).where(and(eq(schema.sources.id, SEED_SOURCE_ID), sql`NOT EXISTS (SELECT 1 FROM ${schema.evidences} WHERE ${schema.evidences.sourceId} = ${schema.sources.id})`)).returning({ id: schema.sources.id })).length;
    await audit(t, { actorId: 'seed-staging', actorRole: 'cli', action: 'staging.seed_removido', resource: 'staging', resourceId: 'seed', detalhe: { ...out }, at: now });
  });
  return out;
}

export async function run(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
  out: (s: string) => void = console.log,
  /** Só testes: banco já aberto. */
  injectedDb?: unknown,
): Promise<number> {
  const [cmd] = argv;
  if (cmd !== 'apply' && cmd !== 'check' && cmd !== 'remove' && cmd !== 'fix-home') {
    out('uso: apply | check | remove | fix-home (somente com APP_ENV=staging)');
    return 2;
  }
  if (cmd !== 'check') {
    try {
      assertStaging(env);
    } catch (e) {
      out((e as Error).message);
      return 2;
    }
  }
  const pool = injectedDb ? null : new Pool(pgPoolConfig(env, { max: 1 }));
  pool?.on('error', () => undefined); // C1
  try {
    const db = (injectedDb ?? drizzle(pool!, { schema })) as unknown as Db;
    if (cmd === 'apply') out(JSON.stringify(await applyStagingSeed(db, env)));
    else if (cmd === 'remove') out(JSON.stringify(await removeStagingSeed(db, env)));
    else if (cmd === 'fix-home') out(JSON.stringify(await fixStagingHome(db, env)));
    else {
      const r = await checkStagingSeed(db);
      out(JSON.stringify(r));
      return r.ok ? 0 : 1;
    }
    return 0;
  } finally {
    await pool?.end();
  }
}

const invokedDirectly = typeof process !== 'undefined' && process.argv[1] !== undefined && /seed-staging\.(js|ts)$/.test(process.argv[1]);
if (invokedDirectly) {
  run(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(`falha: ${e instanceof Error ? e.message : 'erro'}`); // só a mensagem
      process.exit(1);
    },
  );
}

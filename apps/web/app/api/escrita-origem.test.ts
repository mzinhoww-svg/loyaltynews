// Escrita com a sessão do Studio: em TODA rota de escrita (arquivos `route.ts` e tabelas dos despachantes), o pedido tem de vir do próprio site e no tipo de
// conteúdo esperado. Rota nova entra sozinha: ou recusa, ou é declarada abaixo como escrita que não usa a sessão. Dados MOCK; banco em memória; sem rede.
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EDITORIAS, FLAG_DEFAULTS, type FlagState } from '@ln/contracts';
import { createAuthHandler } from '@ln/auth';
import { ROUTES as COMERCIAL } from '@ln/commercial/api';
import { ALLOWED as ROTAS_DE_AUTH } from '../../../../packages/auth/src/handler';
import { chamar } from '../../lib/studio/backend';
import { marcarPedidoInterno, recusaDeEscrita } from './_lib/escrita';
import { makeApp, type Actor } from './_lib/testkit';
import { EDITORIAL_ROUTES } from './_lib/editorial';
import { INTELLIGENCE_ROUTES } from './_lib/intelligence';
import { SOCIAL_ROUTES } from './_lib/social';
import { FABRICA_SERVICE_ROUTES } from './_lib/editorial/servico-fabrica';
import { OPENBOT_SERVICE_ROUTES } from './_lib/editorial/servico-openbot';
import * as redirects from './site/redirects/route';
import * as redirect from './site/redirects/[id]/route';

const h = vi.hoisted(() => ({ rt: null as unknown, cookie: '' }));
vi.mock('@ln/auth/runtime', () => ({ getRuntime: () => h.rt }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(h.cookie ? { cookie: h.cookie } : {}),
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => undefined, delete: () => undefined }),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => { throw Object.assign(new Error(`REDIRECT ${url}`), { destino: url }); },
  notFound: () => { throw new Error('NOT_FOUND'); },
  useRouter: () => ({}),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined, unstable_cache: (f: unknown) => f, unstable_noStore: () => undefined }));

const SITE = 'http://localhost:3000';
/** Escritas que NÃO usam a sessão do Studio (assinatura própria, formulário público ou só do build de e2e): não mudam com esta regra. */
const SEM_SESSAO: readonly string[] = [
  // Blog: chamada de servidor, sem sessão; vale pelo segredo no Authorization (SORANK_WEBHOOK_SECRET)
  'POST /api/sorank/webhook', 'POST /api/sorank/gestao',
  'POST /api/openbot/callback', 'POST /api/openbot/heartbeat', 'POST /api/openbot/io/input', 'POST /api/openbot/io/result', 'POST /api/openbot/pull',
  'POST /api/publico/agenda/sugestoes', 'POST /api/publico/correcoes',
  // The Loyal (DP-132): inscrição e cancelamento são formulários públicos, sem sessão; sem a flag portalFormularios respondem 404
  'POST /api/publico/the-loyal', 'POST /api/publico/the-loyal/cancelar',
  // Alertas do Market Data (PR #180): formulário público, sem sessão (route('public'), honeypot e limite por IP); sem a flag respondem 404
  'POST /api/publico/alertas', 'POST /api/publico/alertas/cancelar',
  // Medição própria (flag analytics): beacon público, sem sessão e sem cookie; outra origem é descartada sem efeito
  'POST /api/analytics/collect',
  // Conta LN (Fase 3, flag lnConta): descadastro em um clique (RFC 8058) chega do provedor de e-mail sem Origin; vale pelo token assinado
  'POST /api/publico/conta/descadastro',
  'POST /api/commercial/leads', 'POST /api/commercial/ads/serve', 'POST /api/commercial/ads/event',
  'POST /api/editorial/right-of-reply',
  // Fábrica autônoma (worker → web): segredo de servidor, sem sessão (servico-fabrica.ts)
  'POST /api/servico/fabrica/materias/:articleId/recibos', 'POST /api/servico/fabrica/materias/:articleId/publicacao',
  // OpenBot → Studio (L-04b): assinatura HMAC do corpo, sem sessão (servico-openbot.ts)
  'POST /api/servico/openbot/fila', 'POST /api/servico/openbot/despublicacao', 'POST /api/servico/openbot/metricas',
];
/** Envio de arquivo: o tipo esperado é multipart. */
const MULTIPART: readonly string[] = ['POST /api/midia/arquivo', 'POST /api/commercial/studio/creatives/upload', 'POST /api/studio/marcas/[id]/logo',
  // Estudos (flag lnPro): cadastro e troca do PDF
  'POST /api/studio/estudos', 'PUT /api/studio/estudos/[id]/arquivo',
];

type Modulo = Record<string, unknown>;
const ROTAS = import.meta.glob<Modulo>('./**/route.ts');
const ESCRITAS = ['POST', 'PUT', 'PATCH', 'DELETE'] as const;
interface Chamada { chave: string; arquivo: string; metodo: (typeof ESCRITAS)[number]; url: string; params: Record<string, string | string[]> }

let app: Awaited<ReturnType<typeof makeApp>>;
let admin: Actor;

beforeAll(async () => {
  app = await makeApp(Object.fromEntries(Object.keys(FLAG_DEFAULTS).map((k) => [k, true])) as FlagState);
  h.rt = { db: app.db, auth: app.auth, handle: createAuthHandler({ auth: app.auth, db: app.db }) };
  admin = await app.actor('admin');
}, 180_000);
afterAll(async () => app.close());

const preencher = (caminho: string) => caminho.replace(/:[A-Za-z]+|\[[^\]]+\]/g, (seg) => (/slug/i.test(seg) ? EDITORIAS[0]!.slug : /attempt/i.test(seg) ? '1' : 'id-de-teste'));
function tabelaDe(arquivo: string): readonly { path: string; method: string }[] | null {
  if (arquivo.startsWith('api/auth/[...all]')) return ROTAS_DE_AUTH.map((r) => ({ method: r.method, path: `/api/auth${r.path}` }));
  if (arquivo.startsWith('api/commercial/[...path]')) return [...COMERCIAL];
  if (arquivo.startsWith('api/studio/editorial/[...path]')) return EDITORIAL_ROUTES.filter((r) => r.path.startsWith('/api/studio'));
  if (arquivo.startsWith('api/editorial/[...path]')) return EDITORIAL_ROUTES.filter((r) => !r.path.startsWith('/api/studio'));
  if (arquivo.startsWith('api/studio/intelligence/[...path]')) return INTELLIGENCE_ROUTES.filter((r) => r.path.startsWith('/api/studio'));
  if (arquivo.startsWith('api/intelligence/[...path]')) return INTELLIGENCE_ROUTES.filter((r) => !r.path.startsWith('/api/studio'));
  if (arquivo.startsWith('api/studio/social/[...path]')) return SOCIAL_ROUTES;
  if (arquivo.startsWith('api/servico/fabrica/[...path]')) return [...FABRICA_SERVICE_ROUTES];
  if (arquivo.startsWith('api/servico/openbot/[...path]')) return [...OPENBOT_SERVICE_ROUTES];
  if (arquivo.startsWith('api/studio/correcoes/[[...path]]')) return [['POST', '/p1/atribuir'], ['POST', '/p1/decidir']].map(([method, p]) => ({ method: method!, path: `/api/studio/correcoes${p}` }));
  return null;
}

async function escritas() {
  const chamadas: Chamada[] = [];
  const modulos = new Map<string, Modulo>();
  const semTabela: string[] = [];
  for (const [relativo, carregar] of Object.entries(ROTAS).sort(([a], [b]) => a.localeCompare(b))) {
    const arquivo = `api/${relativo.replace(/^\.\//, '')}`;
    const m = await carregar();
    modulos.set(arquivo, m);
    const base = `/${arquivo.replace(/\/?route\.ts$/, '')}`;
    const tabela = tabelaDe(arquivo);
    for (const metodo of ESCRITAS) {
      if (typeof m[metodo] !== 'function') continue;
      if (!tabela) {
        if (base.includes('...')) semTabela.push(arquivo);
        const params = Object.fromEntries([...base.matchAll(/\[([^\]]+)\]/g)].map((x) => [x[1]!, preencher(`[${x[1]}]`)]));
        chamadas.push({ chave: `${metodo} ${base}`, arquivo, metodo, url: preencher(base), params });
        continue;
      }
      const prefixo = base.replace(/\/\[.*$/, '');
      for (const r of tabela.filter((x) => x.method === metodo)) {
        const url = preencher(r.path);
        const resto = url.slice(prefixo.length).split('/').filter(Boolean);
        chamadas.push({ chave: `${metodo} ${r.path}`, arquivo, metodo, url, params: { path: resto, all: resto } });
      }
    }
  }
  // rota com arquivo próprio vence a mesma rota na tabela do despachante (precedência do Next)
  const proprias = new Set(chamadas.filter((c) => !tabelaDe(c.arquivo)).map((c) => c.chave));
  return { chamadas: chamadas.filter((c) => !tabelaDe(c.arquivo) || !proprias.has(c.chave)), modulos, semTabela };
}

const CORPO = JSON.stringify({ id: 'id-de-teste', slug: 'nova', nome: 'MOCK', titulo: 'MOCK', motivo: 'varredura', password: 'senha-longa-de-teste-1' });
async function pedir(modulos: Map<string, Modulo>, c: Chamada, headers: Record<string, string>, corpo: string = CORPO) {
  const req = new Request(new URL(`${SITE}${c.url}`), { method: c.metodo, headers: { cookie: admin.cookie, ...headers }, body: corpo });
  const fn = modulos.get(c.arquivo)![c.metodo] as (r: Request, n: unknown) => Promise<Response>;
  const res = await fn(req, { params: Promise.resolve(c.params) });
  const dados = (await res.json().catch(() => null)) as { error?: { code?: string }; code?: string } | null;
  return { status: res.status, code: dados?.error?.code ?? dados?.code ?? null };
}
const tipo = (c: Chamada) => (MULTIPART.includes(c.chave) ? 'multipart/form-data; boundary=x' : 'application/json');
const DO_SITE = (c: Chamada) => ({ origin: SITE, host: 'localhost:3000', 'content-type': tipo(c) });

async function retrato(): Promise<Record<string, string>> {
  const t = (await app.db.execute(sql`select table_schema as s, table_name as n from information_schema.tables where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema') order by 1, 2`)) as unknown as { rows: { s: string; n: string }[] };
  const out: Record<string, string> = {};
  for (const { s, n } of t.rows) {
    const r = (await app.db.execute(sql.raw(`select coalesce(md5(string_agg(x::text, '|' order by x::text)), '-') as h, count(*)::int as c from "${s}"."${n}" x`))) as unknown as { rows: { h: string; c: number }[] };
    out[`${s}.${n}`] = `${r.rows[0]!.c}:${r.rows[0]!.h}`;
  }
  return out;
}

const comSessao = (c: Chamada) => !SEM_SESSAO.includes(c.chave);

describe('escrita com a sessão do Studio: origem e tipo de conteúdo', () => {
  it('toda rota de escrita com sessão recusa outra origem, sem origem, origem nula e tipo inesperado, sem mudar o banco', async () => {
    const { chamadas, modulos, semTabela } = await escritas();
    expect(semTabela, 'despachante novo sem tabela nesta varredura').toEqual([]);
    const alvo = chamadas.filter(comSessao);
    expect(alvo.length).toBeGreaterThan(70);
    expect(alvo.filter((c) => c.chave.includes(' /api/auth/')).length, 'as rotas de conta entram na varredura').toBeGreaterThan(8);
    const casos: Array<[string, (c: Chamada) => Record<string, string>, number, string]> = [
      ['outra origem, texto simples', () => ({ origin: 'https://outro.exemplo.invalid', host: 'localhost:3000', 'content-type': 'text/plain;charset=UTF-8' }), 403, 'FORBIDDEN_ORIGIN'],
      ['outra origem, tipo certo', (c) => ({ ...DO_SITE(c), origin: 'https://outro.exemplo.invalid' }), 403, 'FORBIDDEN_ORIGIN'],
      ['sem origem', (c) => ({ host: 'localhost:3000', 'content-type': tipo(c) }), 403, 'FORBIDDEN_ORIGIN'],
      ['origem nula', (c) => ({ ...DO_SITE(c), origin: 'null' }), 403, 'FORBIDDEN_ORIGIN'],
      ['host parecido', (c) => ({ ...DO_SITE(c), origin: 'http://localhost:3000.exemplo.invalid' }), 403, 'FORBIDDEN_ORIGIN'],
      // origem cujo host COMEÇA com o host do site, mas é outro: tem de recusar
      ['host que começa com o do site', (c) => ({ ...DO_SITE(c), origin: 'http://localhost.exemplo.invalid', host: 'localhost' }), 403, 'FORBIDDEN_ORIGIN'],
      ['host que termina com o do site', (c) => ({ ...DO_SITE(c), origin: 'http://exemplo.invalid.localhost', host: 'localhost' }), 403, 'FORBIDDEN_ORIGIN'],
      ['do site, texto simples', (c) => ({ ...DO_SITE(c), 'content-type': 'text/plain;charset=UTF-8' }), 415, 'UNSUPPORTED_MEDIA_TYPE'],
      ['do site, formulário simples', (c) => ({ ...DO_SITE(c), 'content-type': 'application/x-www-form-urlencoded' }), 415, 'UNSUPPORTED_MEDIA_TYPE'],
      ['do site, tipo da outra família', (c) => ({ ...DO_SITE(c), 'content-type': MULTIPART.includes(c.chave) ? 'application/json' : 'multipart/form-data; boundary=x' }), 415, 'UNSUPPORTED_MEDIA_TYPE'],
    ];
    const antes = await retrato();
    const falhas: string[] = [];
    for (const c of alvo) {
      for (const [nome, cabecalhos, status, code] of casos) {
        const r = await pedir(modulos, c, cabecalhos(c));
        if (r.status !== status || r.code !== code) falhas.push(`${c.chave} [${nome}] = ${r.status} ${r.code}`);
      }
    }
    expect(falhas).toEqual([]);
    expect(await retrato()).toEqual(antes);
  }, 600_000);

  it('controle: do próprio site e com o tipo certo, nenhuma é barrada pela regra (também atrás de proxy)', async () => {
    const { chamadas, modulos } = await escritas();
    const barradas: string[] = [];
    for (const c of chamadas.filter(comSessao)) {
      for (const cab of [DO_SITE(c), { origin: 'https://studio.exemplo.invalid', host: 'interno:8080', 'x-forwarded-host': 'studio.exemplo.invalid', 'content-type': tipo(c) }]) {
        const r = await pedir(modulos, c, cab, MULTIPART.includes(c.chave) ? '--x--' : '{}');
        if (r.code === 'FORBIDDEN_ORIGIN' || r.code === 'UNSUPPORTED_MEDIA_TYPE') barradas.push(`${c.chave} = ${r.status} ${r.code}`);
      }
    }
    expect(barradas).toEqual([]);
  }, 600_000);

  it('a lista de escritas sem sessão não tem sobra e elas não passam pela regra', async () => {
    const { chamadas, modulos } = await escritas();
    const chaves = new Set(chamadas.map((c) => c.chave));
    expect(SEM_SESSAO.filter((k) => !chaves.has(k))).toEqual([]);
    expect(MULTIPART.filter((k) => !chaves.has(k))).toEqual([]);
    for (const c of chamadas.filter((x) => SEM_SESSAO.includes(x.chave))) {
      const r = await pedir(modulos, c, { origin: 'https://outro.exemplo.invalid', host: 'localhost:3000', 'content-type': 'application/json' }, '{}');
      expect(r.code, c.chave).not.toBe('FORBIDDEN_ORIGIN');
    }
  }, 120_000);

  it('a ponte do servidor (ações do Studio) segue escrevendo, sem Origin; DELETE sem corpo do próprio site também', async () => {
    // conta própria: a rodada de controle acima encerra a sessão do administrador pelas rotas de conta
    const quem = await app.actor('admin', 'ponte' as never);
    h.cookie = quem.cookie;
    try {
      const criada = await chamar<{ data: { id: string } }>(redirects.POST, '/api/site/redirects', { metodo: 'POST', corpo: { origem: '/ponte-interna', destino: '/noticias', codigo: 301 } });
      expect(criada.status, JSON.stringify(criada.body)).toBe(201);
      const id = (criada.body as { data: { id: string } }).data.id;
      const apagar = await redirect.DELETE(new Request(`${SITE}/api/site/redirects/${id}`, { method: 'DELETE', headers: { cookie: quem.cookie, origin: SITE, host: 'localhost:3000' } }), { params: Promise.resolve({ id }) });
      expect(apagar.status).toBeLessThan(300);
    } finally {
      h.cookie = '';
    }
  });

  it('a regra olha só método e cabeçalhos; nada vindo da rede faz um pedido passar por interno', () => {
    const r = (init: RequestInit) => new Request(`${SITE}/api/x`, init);
    for (const metodo of ['GET', 'HEAD', 'OPTIONS']) expect(recusaDeEscrita(r({ method: metodo }))).toBeNull();
    const forjado = r({ method: 'POST', headers: { 'x-ln-pedido-interno': '1', 'x-pedido-interno': 'true', 'content-type': 'application/json' }, body: '{}' });
    expect(recusaDeEscrita(forjado)?.code).toBe('FORBIDDEN_ORIGIN');
    expect(recusaDeEscrita(marcarPedidoInterno(r({ method: 'POST', body: '{}' })))).toBeNull();
    // uma cópia do pedido interno não herda a marca
    expect(recusaDeEscrita(new Request(marcarPedidoInterno(r({ method: 'POST', body: '{}' }))))?.status).toBe(403);
    const doSite = { origin: SITE, host: 'localhost:3000' };
    expect(recusaDeEscrita(r({ method: 'DELETE', headers: doSite }))).toBeNull();
    expect(recusaDeEscrita(r({ method: 'DELETE', headers: { ...doSite, 'content-type': 'text/plain' } }))?.status).toBe(415);
    expect(recusaDeEscrita(r({ method: 'DELETE', headers: { ...doSite, 'content-length': '3' } }))?.status).toBe(415);
    expect(recusaDeEscrita(r({ method: 'POST', headers: doSite }))?.status).toBe(415);
    expect(recusaDeEscrita(r({ method: 'POST', headers: { ...doSite, 'content-type': 'Application/JSON ; charset=utf-8' }, body: '{}' }))).toBeNull();
  });
});

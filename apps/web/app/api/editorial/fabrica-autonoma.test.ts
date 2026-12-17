// FÁBRICA AUTÔNOMA: rota de SERVIÇO (worker → web) contra o PostgreSQL de teste (PGlite). Identidade `servico:fabrica` autenticada por segredo
// de servidor; a autenticação humana do Studio fica intacta. Dados MOCK; nenhum modelo, rede ou serviço real.
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Collector, InMemoryAuditLog, createLlmGateway, createServicePublishingPort, draftContentSha256, publishApproved, runFactory,
  type ChatRequest, type ChatResult, type ChatTransport, type HttpTransport,
} from '@ln/editorial';
import { schema } from '@ln/db';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { call, makeApp } from '../_lib/testkit';
import * as recibosRoute from '../materias/[id]/recibos/route';
import * as servico from '../servico/fabrica/[...path]/route';
import { dispatchEditorial as d, setStoreFactoryForTest, sourceRegistry } from '../_lib/editorial';
import { FABRICA_SERVICE_ACTOR, serviceAuthRefusal } from '../_lib/editorial/servico-fabrica';
import { COLLECT_ON, FakeResolver, MOCK_ARTICLE_ALFA, MockFetcher, MOCK_PUBLIC_IP } from '../../../../../packages/editorial/fixtures/mock-web.mock';
import { goodDraftOutput } from '../../../../../packages/editorial/fixtures/mock-gateway.mock';

let app: Awaited<ReturnType<typeof makeApp>>;
let store: PgEditorialStore;
let chefe: Awaited<ReturnType<typeof app.actor>>;
let admin: Awaited<ReturnType<typeof app.actor>>;

const NOW = new Date('2026-11-25T12:00:00Z');
const SRC = 'procon-sp'; // fonte oficial com feed lido direto (o BC passou a ser lido pelo provedor no PR 255)
const STU = '/api/studio/editorial';
const SITE = 'https://loyaltynews.example';
const PAGE = 'https://www.procon.sp.gov.br/noticias/alfa-parceria';
const TOKEN = 'tok_' + 'a1b2c3d4'.repeat(6);
const TOKEN_SHA = createHash('sha256').update(TOKEN).digest('hex');
const WORKER_FLAGS = { editorialCollector: true, editorialPipeline: true, publicacaoPortal: true, publicacaoAutonoma: true } as const;

class FakeLlm implements ChatTransport {
  async chat(req: ChatRequest): Promise<ChatResult> {
    const ev = /"id":"(ev_[0-9a-f]+)"/.exec(req.messages[1]!.content)?.[1] ?? 'ev_x';
    const out: Record<string, unknown> = {
      triage: { relevant: true, editoria: 'mercado' }, context: { notes: [] },
      draft: { ...goodDraftOutput(ev), resumo: 'Programa fictício de teste fecha acordo de acúmulo com uma varejista.' },
      factcheck: { verdicts: ['c1', 'c2', 'c3', 'c4'].map((claimId) => ({ claimId, verdict: 'pass' })) },
      review: { approve: true, issues: [] },
    };
    // DP-116: tudo na Anthropic — Sonnet redige, Opus checa e revisa (mesmo provedor, modelo distinto), Haiku tria
    const model = req.taskClass === 'draft' ? 'claude-sonnet-5-5' : req.taskClass === 'factcheck' || req.taskClass === 'review' ? 'claude-opus-5-5' : 'claude-haiku-5-5';
    return { ok: true, provider: 'anthropic', model, text: JSON.stringify(out[req.taskClass]), usage: { inputTokens: 1, outputTokens: 1, costMicrosUsd: 0 } };
  }
}
const web = () => {
  const bcb = sourceRegistry.get(SRC)!;
  const html = MOCK_ARTICLE_ALFA.replace('https://ri.mock.example/noticias/alfa-parceria', PAGE);
  const feed = `<rss><channel><item><title>MOCK: Programa Alfa anuncia nova parceria</title><link>${PAGE}</link></item></channel></rss>`;
  return new MockFetcher({ [`https://${bcb.host}/robots.txt`]: 'User-agent: *\nDisallow:', [bcb.feedUrl!]: feed, [PAGE]: html });
};
const collector = () => new Collector(web(), { minSpacingMs: 0, now: () => NOW, resolver: new FakeResolver({ 'www.procon.sp.gov.br': [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON });

/** Pedido do worker: sem cookie, sem Origin, com o segredo do serviço. */
async function svc(path: string, body: unknown, auth: string | null = `Bearer ${TOKEN}`, extra: Record<string, string> = {}) {
  const res = await servico.POST(new Request(`http://localhost:3000${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}), ...extra }, body: JSON.stringify(body),
  }));
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const transport: HttpTransport = async (r) => svc(r.path, r.body);

beforeAll(async () => {
  app = await makeApp({ publicacaoPortal: true, publicacaoAutonoma: true });
  store = new PgEditorialStore(app.db);
  [chefe, admin] = [await app.actor('editor_chefe'), await app.actor('admin')];
  process.env.LN_FABRICA_SERVICE_TOKEN_SHA256 = TOKEN_SHA;
  const body = { termsStatus: 'approved', termsNote: 'Termos oficiais lidos pelo revisor responsável (MOCK).', urlVerified: true, robotsChecked: true, paywall: 'none' };
  expect((await call(d, 'POST', { path: `${STU}/sources/${SRC}/review`, body, as: chefe })).status).toBe(200);
  expect((await call(d, 'POST', { path: `${STU}/sources/${SRC}/enabled`, body: { enabled: true }, as: admin })).status).toBe(200);
  const r = await runFactory({ store, registry: sourceRegistry, collector: collector(), gateway: createLlmGateway(new FakeLlm()), audit: new InMemoryAuditLog(), flags: WORKER_FLAGS, now: () => NOW });
  expect(r.articles[0]?.status).toBe('aprovado');
}, 120_000);
afterAll(async () => {
  delete process.env.LN_FABRICA_SERVICE_TOKEN_SHA256;
  setStoreFactoryForTest(null);
  await app.close();
});

const approvedId = async () => (await store.listArticles()).find((a) => a.status === 'aprovado' || a.status === 'publicado')!.articleId;

describe('autenticação da identidade de serviço (servico:fabrica)', () => {
  it('conferência do segredo: sem variável a rota não existe; formato errado, token curto, errado ou ausente = recusado', () => {
    const h = (v?: string) => new Headers(v ? { authorization: v } : {});
    expect(serviceAuthRefusal(h(`Bearer ${TOKEN}`), undefined)?.status).toBe(404);
    expect(serviceAuthRefusal(h(`Bearer ${TOKEN}`), 'nao-hex')?.status).toBe(503);
    expect(serviceAuthRefusal(h('Bearer curto'), TOKEN_SHA)?.status).toBe(401);
    expect(serviceAuthRefusal(h(`Bearer ${TOKEN}x`), TOKEN_SHA)?.status).toBe(401);
    expect(serviceAuthRefusal(h(), TOKEN_SHA)?.status).toBe(401);
    expect(serviceAuthRefusal(h(`Bearer ${TOKEN}`), TOKEN_SHA)).toBeNull();
    expect(serviceAuthRefusal(h(`bearer ${TOKEN}`), TOKEN_SHA.toUpperCase())).toBeNull();
  });

  it('pela rota: sem segredo, segredo errado ou só a sessão de uma pessoa (cookie do editor-chefe) = 401; nada é gravado', async () => {
    const id = await approvedId();
    const path = `/api/servico/fabrica/materias/${id}/recibos`;
    expect((await svc(path, { checagens: [] }, null)).status).toBe(401);
    expect((await svc(path, { checagens: [] }, 'Bearer ' + 'x'.repeat(40))).status).toBe(401);
    expect((await svc(path, { checagens: [] }, null, { cookie: chefe.cookie, origin: 'http://localhost:3000' })).status).toBe(401);
    expect(await app.db.select().from(schema.publicationReceipts).where(eq(schema.publicationReceipts.articleId, id))).toHaveLength(0);
  });

  it('variável ausente no servidor: 404 (a rota não existe)', async () => {
    delete process.env.LN_FABRICA_SERVICE_TOKEN_SHA256;
    try {
      expect((await svc(`/api/servico/fabrica/materias/${await approvedId()}/recibos`, { checagens: [] })).status).toBe(404);
    } finally { process.env.LN_FABRICA_SERVICE_TOKEN_SHA256 = TOKEN_SHA; }
  });

  it('flags do SERVIDOR: publicacaoAutonoma ou publicacaoPortal desligada = 403 FEATURE_DISABLED', async () => {
    const id = await approvedId();
    for (const flag of ['publicacaoAutonoma', 'publicacaoPortal'] as const) {
      app.deps.flags[flag] = false;
      try {
        const r = await svc(`/api/servico/fabrica/materias/${id}/recibos`, { checagens: [] });
        expect(r.status).toBe(403);
        expect(r.body.error.code).toBe('FEATURE_DISABLED');
      } finally { app.deps.flags[flag] = true; }
    }
  });

  it('a rota HUMANA do Studio continua exigindo sessão: o segredo do serviço não abre POST /api/materias/:id/recibos', async () => {
    const id = await approvedId();
    const res = await recibosRoute.POST(new Request(`http://localhost:3000/api/materias/${id}/recibos`, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', host: 'localhost:3000', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ checagens: [] }),
    }), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(401);
  });
});

describe('escopo e gate refeito no servidor', () => {
  it('matéria que não é da Fábrica: 404 NOT_FACTORY_ARTICLE', async () => {
    const r = await svc('/api/servico/fabrica/materias/so-no-cms/recibos', { checagens: [{ tipo: 'fatos', resultado: 'aprovado' }] });
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe('NOT_FACTORY_ARTICLE');
  });

  it('aprovada mas com checagem (ou revisão) do MESMO modelo do redator (registro adulterado): 422 GATES_FAILED, sem recibo (DP-116)', async () => {
    const rec = (await store.getArticle(await approvedId()))!;
    expect(rec.draft).toMatchObject({ modelProvider: 'anthropic', modelId: 'claude-sonnet-5-5' });
    expect(rec.factcheck).toMatchObject({ provider: 'anthropic', model: 'claude-opus-5-5' }); // mesmo provedor, modelo distinto: aprovada
    const variants = [
      { id: 'art_adulterada', over: { factcheck: { ...rec.factcheck!, model: 'claude-sonnet-5-5' } } },
      { id: 'art_adulterada_rev', over: { review: { ...rec.review!, model: 'anthropic/claude-sonnet-5.5' } } }, // prefixo e ponto não disfarçam o mesmo modelo
    ];
    for (const v of variants) {
      const forged = { ...rec, ...v.over, articleId: v.id, draft: { ...rec.draft!, slug: v.id.replace(/_/g, '-') } };
      await store.putArticle(forged);
      const r = await svc(`/api/servico/fabrica/materias/${v.id}/recibos`, { checagens: [{ tipo: 'fatos', resultado: 'aprovado' }] });
      expect(r.status, v.id).toBe(422);
      expect(r.body.error.details).toContain('cross_provider_check_failed');
      expect(await app.db.select().from(schema.publicationReceipts).where(eq(schema.publicationReceipts.articleId, v.id))).toHaveLength(0);
      await store.putArticle({ ...forged, status: 'bloqueado' }); // fora do caminho dos próximos testes
    }
  });

  it('conteúdo SIMULADO: 422 (nunca recibo)', async () => {
    const rec = (await store.getArticle(await approvedId()))!;
    await store.putArticle({ ...rec, articleId: 'art_simulada', draft: { ...rec.draft!, slug: 'simulada', headline: 'SIMULADO' } });
    const r = await svc('/api/servico/fabrica/materias/art_simulada/recibos', { checagens: [{ tipo: 'fatos', resultado: 'aprovado' }] });
    expect(r.status).toBe(422);
    expect(r.body.error.details).toContain('simulated_content');
    await store.putArticle({ ...(await store.getArticle('art_simulada'))!, status: 'bloqueado' });
  });
});

describe('worker → recibo → publicação pelas rotas de serviço (publishApproved, trigger worker)', () => {
  it('publica com o MESMO hash, aprovador e publicador = servico:fabrica, outbox e auditoria; repetir não duplica', async () => {
    const id = await approvedId();
    const rep = await publishApproved({ store, port: createServicePublishingPort(transport), siteBaseUrl: SITE, flags: WORKER_FLAGS, trigger: 'worker', }, { onlyIds: [id] });
    expect(rep.rows[0]).toMatchObject({ articleId: id, outcome: 'published' });
    const rec = (await store.getArticle(id))!;
    expect(rec.status).toBe('publicado');
    expect(rec.publication?.contentSha256).toBe(draftContentSha256(rec));
    const [receipt] = await app.db.select().from(schema.publicationReceipts).where(eq(schema.publicationReceipts.articleId, id));
    expect(receipt?.aprovador).toBe(FABRICA_SERVICE_ACTOR);
    expect(receipt?.conteudoSha256).toBe(rec.publication!.contentSha256);
    // DP-116: o recibo (interno) registra o modelo redator e o checador/revisor, lidos do registro editorial
    const checagens = receipt?.checagens as Array<{ tipo: string; autorModelo?: string; redatorModelo?: string }>;
    expect(checagens.find((c) => c.tipo === 'fatos')).toMatchObject({ autorModelo: 'claude-opus-5-5', redatorModelo: 'claude-sonnet-5-5' });
    expect(checagens.find((c) => c.tipo === 'editor')).toMatchObject({ autorModelo: 'claude-opus-5-5', redatorModelo: 'claude-sonnet-5-5' });
    const logs = await app.db.select().from(schema.auditLog).where(eq(schema.auditLog.resourceId, id));
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(['materia.recibo_emitido', 'materia.publicada', 'materia.publicada_autonoma']));
    expect(logs.every((l) => !l.actorId || l.actorId === FABRICA_SERVICE_ACTOR)).toBe(true);
    expect((await store.listOutbox()).some((o) => o.idempotencyKey === `article.published:${id}:${rec.publication!.contentSha256}`)).toBe(true);
    const again = await publishApproved({ store, port: createServicePublishingPort(transport), siteBaseUrl: SITE, flags: WORKER_FLAGS, trigger: 'worker' }, { onlyIds: [id] });
    expect(again.rows).toEqual([]);
  });

  it('acervo retroativo: matéria marcada no registro vai ao ar com a data ORIGINAL do fato em articles.publicado_em', async () => {
    const rec = (await store.getArticle(await approvedId()))!;
    const semPub = { ...rec }; delete semPub.publication;
    await store.putArticle({ ...semPub, articleId: 'art_acervo', status: 'aprovado', draft: { ...rec.draft!, slug: 'acervo-retroativo' }, retroativa: { dataOriginal: '2026-10-01T12:00:00.000Z', origem: 'acervo' } });
    const rep = await publishApproved({ store, port: createServicePublishingPort(transport), siteBaseUrl: SITE, flags: WORKER_FLAGS, trigger: 'worker' }, { onlyIds: ['art_acervo'] });
    expect(rep.rows[0]).toMatchObject({ articleId: 'art_acervo', outcome: 'published' });
    const [row] = await app.db.select({ publicadoEm: schema.articles.publicadoEm }).from(schema.articles).where(eq(schema.articles.id, 'art_acervo'));
    expect(row?.publicadoEm?.toISOString()).toBe('2026-10-01T12:00:00.000Z');
  });

  it('sem publicacaoAutonoma no worker, nada é tentado (waiting_flag)', async () => {
    const rec = (await store.getArticle(await approvedId()))!;
    await store.putArticle({ ...rec, articleId: 'art_espera', status: 'aprovado', draft: { ...rec.draft!, slug: 'espera' } });
    const rep = await publishApproved({ store, port: createServicePublishingPort(transport), siteBaseUrl: SITE, flags: { publicacaoPortal: true }, trigger: 'worker' }, { onlyIds: ['art_espera'] });
    expect(rep.rows[0]?.outcome).toBe('waiting_flag');
  });
});

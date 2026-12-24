// Fábrica AUTÔNOMA (worker de produção) contra o PostgreSQL de teste (PGlite): flags, parada de emergência, teto diário no banco, trava,
// idempotência por item de fonte, publicação pela porta de serviço com o gate refeito, ganchos e CLI de fontes. Nada chama rede ou modelo real:
// coleta com fetcher MOCK e transporte LLM FALSO (o caminho do gateway real é coberto em packages/modelops/src/production-policy.test.ts).
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { describe, expect, it } from 'vitest';
import { createTestDb, isRealTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import type { FlagName } from '@ln/contracts';
import {
  Collector, SEED_SOURCES, SourceRegistry, applyPublication, createLlmGateway, draftContentSha256, sourceFingerprint,
  type ArticleRecord, type ChatRequest, type ChatResult, type ChatTransport, type PublishingPort,
} from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { createImageBankHooks, type ImageBankRepo } from './image-bank';
import { PUBLISHED_ACTION } from './factory-health';
import { ACERVO_ESPERA_FRANQUIA_MS, AUTOPILOT_ARTICLE_ACTION, AUTOPILOT_PUBLISH_SLOT_ACTION, autopilotConfig, saoPauloDayStart, startEditorialAutopilot, type AutopilotLock, type EditorialAutopilotOptions } from './editorial-autopilot';
import { enableSources, parseSourcesEnableArgs } from './sources-enable';
import { factoryHealth, parseRun, parseSkip, RUN_ACTION, runDetail, SKIP_ACTION } from './factory-health';
import { COLLECT_ON, FakeResolver, MOCK_ARTICLE_ALFA, MOCK_PUBLIC_IP, MockFetcher } from '../../../packages/editorial/fixtures/mock-web.mock';
import { goodDraftOutput } from '../../../packages/editorial/fixtures/mock-gateway.mock';
import { NOTA_VERSAO } from '@ln/editorial';

let template: Blob | File | undefined;
async function freshDb(): Promise<{ db: Db; client: PGlite }> {
  if (isRealTestDb()) {
    const t = await createTestDb();
    return { db: t.db as unknown as Db, client: t.client as unknown as PGlite };
  }
  if (!template) {
    const base = await createTestDb();
    template = await base.client.dumpDataDir('none');
    await base.close();
  }
  const client = new PGlite({ loadDataDir: template });
  await client.waitReady;
  return { db: drizzle(client, { schema }) as unknown as Db, client };
}

const NOW = new Date('2026-12-05T15:00:00Z');
const SITE = 'https://loyaltynews.example';
// O BC passou a ser lido pelo provedor (17/12/2026); aqui ele segue como fonte de feed direto, o caminho que este teste exercita.
const registry = new SourceRegistry(SEED_SOURCES.map((s) => (s.id === 'bcb' ? { ...s, acesso: undefined } : s)));
const BCB = registry.get('bcb')!;
const PAGE = 'https://www.bcb.gov.br/noticias/alfa-parceria';
const ALL_ON: readonly FlagName[] = ['editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma', 'publicacaoPortal'];
const flagsOf = (on: readonly FlagName[]) => (f: FlagName) => on.includes(f);

class FakeLlm implements ChatTransport {
  calls: ChatRequest[] = [];
  async chat(req: ChatRequest): Promise<ChatResult> {
    this.calls.push(req);
    const ev = /"id":"(ev_[0-9a-f]+)"/.exec(req.messages[1]!.content)?.[1] ?? 'ev_x';
    const out: Record<string, unknown> = {
      triage: { relevant: true, editoria: 'mercado' }, context: { notes: [] },
      draft: { ...goodDraftOutput(ev), resumo: 'Programa fictício de teste fecha acordo de acúmulo com uma varejista.' },
      factcheck: { verdicts: ['c1', 'c2', 'c3', 'c4'].map((claimId) => ({ claimId, verdict: 'pass' })) },
      review: { approve: true, issues: [] },
    };
    // DP-116: checagem/revisão excluem o MODELO do redator e respondem de outro modelo
    const provider = req.excludeModels?.length || req.excludeProviders.includes('anthropic') ? 'openai' : 'anthropic';
    return { ok: true, provider, model: `${provider}-mock`, text: JSON.stringify(out[req.taskClass]), usage: { inputTokens: 1, outputTokens: 1, costMicrosUsd: 0 } };
  }
}

const web = (items: string[] = [PAGE]) => {
  const feed = `<rss><channel>${items.map((u, i) => `<item><title>MOCK: Programa Alfa anuncia nova parceria ${i}</title><link>${u}</link></item>`).join('')}</channel></rss>`;
  const pages = Object.fromEntries(items.map((u) => [u, MOCK_ARTICLE_ALFA.replace('https://ri.mock.example/noticias/alfa-parceria', u)]));
  return new MockFetcher({ [`https://${BCB.host}/robots.txt`]: 'User-agent: *\nDisallow:', [BCB.feedUrl!]: feed, ...pages });
};
const collector = (items?: string[]) => new Collector(web(items), { minSpacingMs: 0, now: () => NOW, resolver: new FakeResolver({ 'www.bcb.gov.br': [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON });

/** Porta de serviço FALSA: recibo com o hash do registro e publicação pela mesma função do servidor (applyPublication). */
class FakePort implements PublishingPort {
  receipts: string[] = [];
  failPublish = false;
  throwPublish = false;
  constructor(private readonly store: PgEditorialStore) {}
  receiptInputs: Array<Record<string, unknown>> = [];
  async issueReceipt(input: { articleId: string; factcheckProvider: string | null; factcheckModel?: string | null; draftModel?: string | null; reviewModel?: string | null }) {
    const { articleId } = input;
    const rec = (await this.store.getArticle(articleId))!;
    this.receiptInputs.push(input);
    this.receipts.push(articleId);
    return { ok: true as const, receiptId: `rcb_${this.receipts.length}`, contentSha256: draftContentSha256(rec) };
  }
  async publish({ articleId, receiptId, url }: { articleId: string; receiptId: string; url: string }) {
    if (this.throwPublish) throw new Error('The operation was aborted due to timeout');
    if (this.failPublish) return { ok: false as const, code: 'HTTP_503', message: 'web fora do ar' };
    const r = await applyPublication(this.store, { articleId, receiptId, url, publishedAt: NOW.toISOString() });
    return r.ok ? { ok: true as const } : { ok: false as const, code: r.code, message: r.message };
  }
}

async function setup(env: Record<string, string> = {}, over: Partial<EditorialAutopilotOptions> = {}) {
  const { db, client } = await freshDb();
  const store = new PgEditorialStore(db);
  const llm = new FakeLlm();
  const port = new FakePort(store);
  const lines: string[] = [];
  const illustrated: string[] = [];
  const published: ArticleRecord[] = [];
  const opts: EditorialAutopilotOptions = {
    db, flags: flagsOf(ALL_ON), env: { NEXT_PUBLIC_SITE_URL: SITE, LN_FACTORY_MAX_AGE_DAYS: '30', LN_BODY_MIN_WORDS: '0', ...env }, store, port, modelGateway: createLlmGateway(llm), collector: collector(), registry,
    now: () => NOW, log: (l) => lines.push(l),
    hooks: { illustrate: async (a) => { illustrated.push(a.articleId); }, onPublished: async (a) => { published.push(a); } },
    ...over,
  };
  return { db, client, store, llm, port, lines, illustrated, published, opts };
}

/** Fonte habilitada no CMS (revisão + habilitação, como o Studio grava). */
async function enableInCms(store: PgEditorialStore) {
  const rows = await enableSources(store, { reviewer: 'revisor-teste', note: 'Termos oficiais do BCB conferidos pelo revisor (teste).', at: NOW, apply: true, ids: ['bcb'] }, registry);
  expect(rows).toEqual([{ sourceId: 'bcb', outcome: 'enabled' }]);
}

describe('fábrica autônoma: liga só com as quatro flags', () => {
  it.each(['editorialCollector', 'editorialPipeline', 'modelosHabilitados', 'publicacaoAutonoma'] as const)('sem %s não liga (null, nada agendado)', async (off) => {
    const { opts, client } = await setup();
    expect(startEditorialAutopilot({ ...opts, flags: flagsOf(ALL_ON.filter((f) => f !== off)) }, false)).toBeNull();
    await client.close();
  });
});

describe('fábrica autônoma: rodada', () => {
  it('matéria corrigida (número sem fonte e devolução da revisão) é publicada e a linha do log diz isso (24/12/2026)', async () => {
    const llm = new FakeLlm();
    const original = llm.chat.bind(llm);
    const vezes: Record<string, number> = {};
    llm.chat = async (req) => {
      const r = await original(req);
      const n = (vezes[req.taskClass] = (vezes[req.taskClass] ?? 0) + 1);
      if (!r.ok) return r;
      const o = JSON.parse(r.text) as Record<string, unknown>;
      if (req.taskClass === 'draft' && n === 1) o['body'] = `${String(o['body'])} O programa cresceu 87% em 2026.`;
      if (req.taskClass === 'review' && n === 1) { o['approve'] = false; o['issues'] = ['troque o verbo do primeiro parágrafo']; }
      return { ...r, text: JSON.stringify(o) };
    };
    const s = await setup({}, { modelGateway: createLlmGateway(llm) });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles[0]).toMatchObject({ status: 'aprovado', publication: 'published', correcoes: 1, numeroRetirado: true });
    expect(s.lines.some((l) => l.includes('publicação=published') && l.includes(' correcoes=1 numero_retirado=sim'))).toBe(true);
    expect((await s.store.getArticle(r.articles[0]!.articleId))!.draft!.body).not.toContain('87%');
    await s.client.close();
  });

  it('fonte habilitada no CMS → coleta → rascunho → checagem de OUTRO provedor → aprovada → ilustração → publicada (trigger worker) → onPublished; 2ª rodada não repete', async () => {
    const s = await setup();
    await enableInCms(s.store);
    const ap = startEditorialAutopilot(s.opts, false)!;
    const r = await ap.tick();
    expect(r.ran).toBe(true);
    expect(r.articles).toHaveLength(1);
    expect(r.articles[0]).toMatchObject({ sourceId: 'bcb', status: 'aprovado', publication: 'published' });
    const rec = (await s.store.getArticle(r.articles[0]!.articleId))!;
    expect(rec.status).toBe('publicado');
    expect(rec.draft!.modelProvider).not.toBe(rec.factcheck!.provider);
    expect(s.llm.calls.map((c) => c.taskClass)).toEqual(['triage', 'context', 'draft', 'factcheck', 'review']);
    expect(s.illustrated).toEqual([rec.articleId]);
    expect(s.published.map((a) => a.status)).toEqual(['publicado']);
    expect(s.lines.some((l) => l.includes(rec.articleId) && l.includes('publicação=published') && l.includes(`url=${SITE}/noticia/`))).toBe(true);
    const audit = await s.store.listAudit();
    expect(audit.filter((a) => a.action === AUTOPILOT_ARTICLE_ACTION).map((a) => a.target)).toEqual([rec.articleId]);
    expect(audit.filter((a) => a.action === AUTOPILOT_PUBLISH_SLOT_ACTION)).toHaveLength(1);
    // idempotência por item de fonte: mesma URL canônica = mesma matéria; nada redigido nem publicado de novo
    const again = await startEditorialAutopilot({ ...s.opts, collector: collector() }, false)!.tick();
    expect(again.articles).toEqual([]);
    expect(s.llm.calls).toHaveLength(5);
    expect(s.port.receipts).toHaveLength(1);
    await s.client.close();
  });

  it('caminho rápido: a aprovada vai ao ar assim que termina o pipeline, antes do fim da rodada, e não é publicada duas vezes', async () => {
    const s = await setup();
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    const id = r.articles[0]!.articleId;
    const pubAt = s.lines.findIndex((l) => l.includes(id) && l.includes('publicação=published'));
    const fimDaColeta = s.lines.findIndex((l) => l.includes('coleta fontes='));
    expect(pubAt).toBeGreaterThanOrEqual(0);
    expect(fimDaColeta).toBeGreaterThan(pubAt); // o resumo da coleta só sai depois que runFactory termina
    expect(r.articles).toHaveLength(1);
    expect(s.port.receipts).toHaveLength(1);
    await s.client.close();
  });

  it('sem fonte habilitada no CMS nada é coletado nem gasto (a Fábrica não habilita fonte)', async () => {
    const s = await setup();
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles).toEqual([]);
    expect(s.llm.calls).toHaveLength(0);
    expect((await s.store.getSourceState('bcb'))).toBeUndefined();
    await s.client.close();
  });

  it('atualidade (padrão 7 dias): item publicado na fonte há 12 dias é descartado sem redação nem modelo', async () => {
    const s = await setup({ LN_FACTORY_MAX_AGE_DAYS: '' });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles.filter((a) => a.publication === 'published')).toHaveLength(0);
    expect(s.llm.calls).toHaveLength(0);
    expect(s.lines.some((l) => /publicado\(s\) na fonte há mais de 7 dias descartado/.test(l))).toBe(true);
    expect(autopilotConfig({}).maxAgeDays).toBe(7);
    expect(autopilotConfig({ LN_FACTORY_MAX_AGE_DAYS: '0' }).maxAgeDays).toBe(0);
  });

  it('parada de emergência LN_FACTORY_PAUSED=1: nada roda', async () => {
    const s = await setup({ LN_FACTORY_PAUSED: '1' });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r).toMatchObject({ ran: false, skipped: 'paused' });
    expect(s.llm.calls).toHaveLength(0);
    expect(s.lines.join('\n')).toMatch(/PAUSADA/);
    await s.client.close();
  });

  it('teto diário contado no BANCO: vale entre instâncias/reinícios; com o teto cheio nada é redigido', async () => {
    const s = await setup({ LN_FACTORY_MAX_DAILY: '1' });
    await enableInCms(s.store);
    // outra instância (ou antes do reinício) já usou a vaga de hoje
    await s.store.reserveRead({ action: AUTOPILOT_PUBLISH_SLOT_ACTION, target: 'factory-autopilot', atMs: NOW.getTime() - 60_000, max: 1, windowMs: 3_600_000 });
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.skipped).toBe('daily_cap');
    expect(s.llm.calls).toHaveLength(0);
    await s.client.close();
  });

  it('teto diário limita quantas matérias entram no pipeline e quantas são publicadas', async () => {
    const pages = [PAGE, 'https://www.bcb.gov.br/noticias/beta-parceria', 'https://www.bcb.gov.br/noticias/gama-parceria'];
    const s = await setup({ LN_FACTORY_MAX_DAILY: '1' }, { collector: collector(pages) });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles.length).toBeLessThanOrEqual(1);
    expect(r.articles.filter((a) => a.publication === 'published')).toHaveLength(1);
    expect(s.port.receipts.length).toBeLessThanOrEqual(1);
    await s.client.close();
  });

  it('o dia é o de São Paulo (00:00 BRT = 03:00 UTC)', () => {
    expect(new Date(saoPauloDayStart(new Date('2026-12-05T02:59:00Z'))).toISOString()).toBe('2026-12-04T03:00:00.000Z');
    expect(new Date(saoPauloDayStart(new Date('2026-12-05T03:00:00Z'))).toISOString()).toBe('2026-12-05T03:00:00.000Z');
  });

  it('outra instância com a trava: pula a rodada', async () => {
    const lock: AutopilotLock = { tryAcquire: async () => null };
    const s = await setup({}, { lock });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r).toMatchObject({ ran: false, skipped: 'locked' });
    expect(s.llm.calls).toHaveLength(0);
    await s.client.close();
  });

  it('publicacaoPortal desligada ou URL do Portal ausente: nada roda (não gasta modelo à toa)', async () => {
    const s = await setup();
    await enableInCms(s.store);
    expect(await startEditorialAutopilot({ ...s.opts, flags: flagsOf(ALL_ON.filter((f) => f !== 'publicacaoPortal')) }, false)!.tick()).toMatchObject({ skipped: 'portal_flag_off' });
    expect(await startEditorialAutopilot({ ...s.opts, env: {} }, false)!.tick()).toMatchObject({ skipped: 'not_configured' });
    expect(await startEditorialAutopilot({ ...s.opts, port: undefined }, false)!.tick()).toMatchObject({ skipped: 'not_configured' });
    expect(s.llm.calls).toHaveLength(0);
    await s.client.close();
  });

  it('publicação falhou (web fora do ar): a aprovada fica aprovada e é publicada na rodada seguinte, sem redigir de novo', async () => {
    const s = await setup();
    await enableInCms(s.store);
    s.port.failPublish = true;
    const r1 = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r1.articles[0]).toMatchObject({ status: 'aprovado', publication: 'failed', code: 'HTTP_503' });
    expect((await s.store.getArticle(r1.articles[0]!.articleId))?.status).toBe('aprovado');
    s.port.failPublish = false;
    const r2 = await startEditorialAutopilot({ ...s.opts, collector: collector() }, false)!.tick();
    expect(r2.articles).toHaveLength(1);
    expect(r2.articles[0]).toMatchObject({ articleId: r1.articles[0]!.articleId, sourceId: 'bcb', publication: 'published' });
    expect(s.llm.calls).toHaveLength(5);
    await s.client.close();
  });

  it('publicação que estoura o tempo (exceção) não derruba a rodada: a matéria segue aprovada e sai na rodada seguinte', async () => {
    const s = await setup();
    await enableInCms(s.store);
    s.port.throwPublish = true;
    const r1 = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r1.ran).toBe(true);
    expect(r1.articles[0]).toMatchObject({ status: 'aprovado', publication: 'not_attempted' });
    expect(r1.articles[0]!.code).toMatch(/^publicacao_falhou:/);
    expect((await s.store.getArticle(r1.articles[0]!.articleId))?.status).toBe('aprovado');
    s.port.throwPublish = false;
    const r2 = await startEditorialAutopilot({ ...s.opts, collector: collector() }, false)!.tick();
    expect(r2.articles[0]).toMatchObject({ articleId: r1.articles[0]!.articleId, publication: 'published' });
    await s.client.close();
  });

  it('aprovada pendente de rodada anterior vai ao ar no INÍCIO da rodada, antes de redigir as novas (21/12/2026)', async () => {
    const s = await setup();
    await enableInCms(s.store);
    s.port.throwPublish = true;
    const r1 = await startEditorialAutopilot(s.opts, false)!.tick();
    const pendente = r1.articles[0]!.articleId;
    const chamadasAntes = s.llm.calls.length;
    s.port.throwPublish = false;
    const quando: Record<string, number> = {};
    const publicar = s.port.publish.bind(s.port);
    s.port.publish = async (x) => { quando[x.articleId] = s.llm.calls.length; return publicar(x); };
    const GAMA = 'https://www.bcb.gov.br/noticias/gama-cartao';
    const gama = `<html><head><title>MOCK Gama</title><meta property="article:published_time" content="2026-12-05T10:00:00-03:00"/></head><body><article><h1>MOCK: Banco Gama lança cartão com cashback</h1>
<p>O Banco Gama (empresa fictícia) lançou hoje um cartão de crédito com devolução de 3% em supermercados e farmácias de todo o país.</p>
<p>De acordo com o anúncio MOCK, "o produto mira clientes de alta renda", disse o executivo fictício João Exemplo durante evento em São Paulo.</p>
<p>A anuidade será zerada no primeiro ano para quem gastar acima de 5 mil reais por mês, segundo o material distribuído à imprensa.</p></article></body></html>`;
    const feed = `<rss><channel><item><title>MOCK: Programa Alfa anuncia nova parceria 0</title><link>${PAGE}</link></item><item><title>MOCK: Banco Gama lança cartão</title><link>${GAMA}</link></item></channel></rss>`;
    const web2 = new MockFetcher({ [`https://${BCB.host}/robots.txt`]: 'User-agent: *\nDisallow:', [BCB.feedUrl!]: feed, [PAGE]: MOCK_ARTICLE_ALFA.replace('https://ri.mock.example/noticias/alfa-parceria', PAGE), [GAMA]: gama });
    const col2 = new Collector(web2, { minSpacingMs: 0, now: () => NOW, resolver: new FakeResolver({ 'www.bcb.gov.br': [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON });
    const r2 = await startEditorialAutopilot({ ...s.opts, collector: col2 }, false)!.tick();
    expect(s.llm.calls.length).toBeGreaterThan(chamadasAntes); // houve redação nova nesta rodada
    expect(r2.articles.some((a) => a.articleId !== pendente)).toBe(true);
    expect(quando[pendente]).toBe(chamadasAntes);
    expect((await s.store.getArticle(pendente))?.status).toBe('publicado');
    await s.client.close();
  });

  it('queda no meio da rodada (antes do registro da tentativa): a aprovada não fica esquecida, sai na rodada seguinte (21/12/2026)', async () => {
    const s = await setup();
    await enableInCms(s.store);
    s.port.throwPublish = true;
    const gravar = s.store.appendAudit.bind(s.store);
    s.store.appendAudit = async (a) => { if (a.action === AUTOPILOT_ARTICLE_ACTION) throw new Error('processo caiu'); return gravar(a); };
    await startEditorialAutopilot(s.opts, false)!.tick();
    const [aprovada] = await s.store.listArticles();
    expect(aprovada?.status).toBe('aprovado');
    expect((await s.store.listAudit()).some((a) => a.action === AUTOPILOT_ARTICLE_ACTION)).toBe(false);
    s.port.throwPublish = false;
    s.store.appendAudit = gravar;
    const r2 = await startEditorialAutopilot({ ...s.opts, collector: collector() }, false)!.tick();
    expect(r2.articles[0]).toMatchObject({ articleId: aprovada!.articleId, publication: 'published' });
    await s.client.close();
  });

  it('a trilha registra a rodada de coleta e a matéria no ar: é o que as sondas públicas leem', async () => {
    const s = await setup();
    await enableInCms(s.store);
    await startEditorialAutopilot(s.opts, false)!.tick();
    const trilha = await s.store.listAudit();
    expect(trilha.filter((a) => a.action === 'collector.round' && a.detail?.startsWith('rodada boa; '))).toHaveLength(1);
    expect(trilha.filter((a) => a.action === PUBLISHED_ACTION).map((a) => a.target)).toEqual([s.published[0]!.articleId]);
    expect(await s.store.lastGoodRoundAt()).toBe(NOW.toISOString());
    await s.client.close();
  });

  it('gate refeito na publicação: rascunho adulterado depois da aprovação (checagem do MESMO modelo) não é publicado', async () => {
    const s = await setup();
    await enableInCms(s.store);
    s.port.failPublish = true;
    const r1 = await startEditorialAutopilot(s.opts, false)!.tick();
    const rec = (await s.store.getArticle(r1.articles[0]!.articleId))!;
    await s.store.putArticle({ ...rec, factcheck: { ...rec.factcheck!, provider: rec.draft!.modelProvider, model: rec.draft!.modelId! } });
    s.port.failPublish = false;
    const r2 = await startEditorialAutopilot({ ...s.opts, collector: collector() }, false)!.tick();
    expect(r2.articles[0]).toMatchObject({ publication: 'failed', code: 'gate_failed' });
    expect((await s.store.getArticle(rec.articleId))?.status).toBe('aprovado');
    await s.client.close();
  });

  it('ilustração que falha não impede a publicação; onPublished que falha só é registrado', async () => {
    const s = await setup({}, { hooks: { illustrate: async () => { throw new Error('sem imagem'); }, onPublished: async () => { throw new Error('rede social fora'); } } });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles[0]?.publication).toBe('published');
    expect(s.lines.join('\n')).toMatch(/ilustração falhou/);
    expect(s.lines.join('\n')).toMatch(/onPublished falhou/);
    await s.client.close();
  });

  it('DP-116: sem ANTHROPIC_API_KEY loga no_provider e nada é redigido (OpenRouter não é usado nem consultado)', async () => {
    let fetched = 0;
    const s = await setup({ OPENROUTER_API_KEY: 'chave-de-teste' }, { modelGateway: undefined, fetchImpl: (async () => { fetched++; throw new Error('não deveria chamar'); }) as unknown as typeof fetch });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.skipped).toBe('no_provider');
    expect(r.articles).toEqual([]);
    expect(fetched).toBe(0);
    expect(s.lines.join('\n')).toMatch(/no_provider: ANTHROPIC_API_KEY ausente/);
    await s.client.close();
  });
});

describe('fábrica autônoma: trilha de saúde (L-11) e vigia de dentro do processo', () => {
  const trail = async (store: PgEditorialStore) => (await store.listAudit()).filter((a) => a.action === RUN_ACTION || a.action === SKIP_ACTION);

  it('rodada publicada grava as contagens em formato fixo (sem texto de matéria) e a saúde fica ok', async () => {
    const s = await setup();
    await enableInCms(s.store);
    await startEditorialAutopilot(s.opts, false)!.tick();
    const t = await trail(s.store);
    expect(t).toHaveLength(1);
    expect(parseRun(t[0]!.detail)).toEqual({ articles: 1, approved: 1, published: 1, blocked: 0, halted: false });
    expect(t[0]!.detail).not.toMatch(/Alfa|bcb\.gov|http/i);
    expect(factoryHealth(t, NOW, { usedMicro: 0, capMicro: 50_000_000 })).toMatchObject({ estado: 'ok', motivos: [], ultimaRodadaOkEm: NOW.toISOString() });
    expect(s.lines.join('\n')).not.toMatch(/ALERTA fábrica/);
    await s.client.close();
  });

  it('pausa, flag do portal e configuração ausente gravam o pulo (só o código); a pausa vira estado `pausada`', async () => {
    const s = await setup({ LN_FACTORY_PAUSED: '1' });
    await startEditorialAutopilot(s.opts, false)!.tick();
    expect((await trail(s.store)).map((a) => parseSkip(a.detail))).toEqual(['pausada']);
    expect(factoryHealth(await trail(s.store), NOW, null).estado).toBe('pausada');
    await startEditorialAutopilot({ ...s.opts, env: { NEXT_PUBLIC_SITE_URL: SITE }, flags: flagsOf(ALL_ON.filter((f) => f !== 'publicacaoPortal')) }, false)!.tick();
    await startEditorialAutopilot({ ...s.opts, env: {}, port: undefined }, false)!.tick();
    expect((await trail(s.store)).map((a) => parseSkip(a.detail))).toEqual(['pausada', 'portal_desligado', 'nao_configurada']);
    await s.client.close();
  });

  it('três rodadas seguidas com tudo bloqueado: o vigia escreve ALERTA no log (rodada sem matéria nova é neutra)', async () => {
    const s = await setup();
    for (let i = 0; i < 3; i++) {
      await s.store.appendAudit({ at: new Date(NOW.getTime() - (3 - i) * 3_600_000).toISOString(), userId: null, action: RUN_ACTION, target: 'factory-autopilot', detail: runDetail({ articles: 2, approved: 0, published: 0, blocked: 2, halted: false }, null) });
    }
    await startEditorialAutopilot(s.opts, false)!.tick(); // sem fonte habilitada: rodada sem matéria
    const h = factoryHealth(await trail(s.store), NOW, null);
    expect(h).toMatchObject({ estado: 'alerta', rodadasSeguidasTodasBloqueadas: 3, motivos: ['tudo_bloqueado'] });
    expect(s.lines.join('\n')).toMatch(/ALERTA fábrica: estado=alerta motivos=tudo_bloqueado rodadasSeguidasTodasBloqueadas=3/);
    await s.client.close();
  });
});

describe('configuração', () => {
  it('padrões e validação', () => {
    expect(autopilotConfig({})).toMatchObject({ paused: false, maxDaily: 4, maxDailyAttempts: 12, intervalMs: 120 * 60_000 });
    expect(autopilotConfig({ LN_FACTORY_PAUSED: '1', LN_FACTORY_MAX_DAILY: '2' })).toMatchObject({ paused: true, maxDaily: 2, maxDailyAttempts: 6 });
    expect(() => autopilotConfig({ LN_FACTORY_MAX_DAILY: '-1' })).toThrow(/LN_FACTORY_MAX_DAILY/);
    expect(() => autopilotConfig({ LN_FACTORY_MAX_DAILY: 'quatro' })).toThrow(/LN_FACTORY_MAX_DAILY/);
  });
});

describe('CLI de fontes (opcional)', () => {
  it('argumentos: revisor, nota e ids obrigatórios; data ISO', () => {
    expect(parseSourcesEnableArgs(['--reviewer', 'ana', '--note', 'Termos oficiais conferidos em 05/12.', '--date', '2026-12-05T12:00:00Z', 'bcb', 'cvm', 'bcb'])).toMatchObject({ reviewer: 'ana', apply: false, ids: ['bcb', 'cvm'] });
    expect(() => parseSourcesEnableArgs(['bcb'])).toThrow(/reviewer/);
    expect(() => parseSourcesEnableArgs(['--reviewer', 'ana', '--note', 'curta', 'bcb'])).toThrow(/note/);
    expect(() => parseSourcesEnableArgs(['--reviewer', 'ana', '--note', 'Termos oficiais conferidos em 05/12.'])).toThrow(/fonte/);
    expect(() => parseSourcesEnableArgs(['--reviewer', 'ana', '--note', 'Termos oficiais conferidos em 05/12.', '--date', 'ontem', 'bcb'])).toThrow(/date/);
  });

  it('sem --apply nada é gravado; fonte já habilitada no CMS é mantida como está; pesquisador não revisa', async () => {
    const { db, client } = await freshDb();
    const store = new PgEditorialStore(db);
    const base = { note: 'Termos oficiais conferidos pelo revisor (teste).', at: NOW, ids: ['bcb'] };
    expect(await enableSources(store, { ...base, reviewer: 'revisor-teste', apply: false }, registry)).toEqual([{ sourceId: 'bcb', outcome: 'would_enable' }]);
    expect(await store.getSourceState('bcb')).toBeUndefined();
    // habilitada pelo CMS (revisão de outra pessoa): a CLI não sobrescreve
    await enableSources(store, { ...base, reviewer: 'chefe-cms', apply: true }, registry);
    const before = await store.getSourceState('bcb');
    expect(before?.review?.fingerprint).toBe(sourceFingerprint(BCB));
    expect(await enableSources(store, { ...base, reviewer: 'revisor-teste', apply: true }, registry)).toMatchObject([{ sourceId: 'bcb', outcome: 'already_enabled' }]);
    expect(await store.getSourceState('bcb')).toEqual(before);
    const researcher = BCB.verification!.researchedBy!;
    expect(await enableSources(store, { ...base, ids: ['cvm'], reviewer: registry.get('cvm')!.verification!.researchedBy!, apply: true }, registry)).toMatchObject([{ sourceId: 'cvm', outcome: 'refused' }]);
    expect(researcher).toBeTruthy();
    expect(await enableSources(store, { ...base, ids: ['nao-existe'], reviewer: 'x', apply: true }, registry)).toMatchObject([{ outcome: 'refused' }]);
    await client.close();
  });
});

/** SDK da Anthropic FALSO: responde pelo texto da tarefa no system (triagem, contexto, rascunho). Nada sai para a rede. */
class FakeAnthropic {
  calls: Array<{ model: string; system: string; streamed: boolean }> = [];
  private reply(p: { model: string; system?: unknown; messages: Array<{ content: unknown }> }, streamed: boolean) {
    const system = JSON.stringify(p.system ?? '');
    this.calls.push({ model: p.model, system, streamed });
    const ev = /"id":"(ev_[0-9a-f]+)"/.exec(String(p.messages[0]?.content))?.[1] ?? 'ev_x';
    const out = system.includes('Tarefa: triagem') ? { relevant: true, editoria: 'mercado' }
      : system.includes('Tarefa: contexto') ? { notes: [] }
      : system.includes('Tarefa: checagem') ? { verdicts: ['c1', 'c2', 'c3', 'c4'].map((claimId) => ({ claimId, verdict: 'pass' })) }
      : system.includes('Tarefa: revis') ? { approve: true, issues: [] }
      : { ...goodDraftOutput(ev), resumo: 'Programa fictício de teste fecha acordo de acúmulo com uma varejista.' };
    return Promise.resolve({
      id: `msg_${this.calls.length}`, type: 'message', role: 'assistant', model: p.model, stop_reason: 'end_turn', stop_sequence: null, stop_details: null,
      content: [{ type: 'text', text: JSON.stringify(out), citations: null }], usage: { input_tokens: 900, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    });
  }
  create(p: never) { return this.reply(p, false) as never; }
  stream(p: never) { return { finalMessage: () => this.reply(p, true) as never }; }
}

describe('fábrica autônoma: texto todo na API da Anthropic (DP-116; SDK falso; integração real NÃO verificada aqui)', () => {
  it('LN_MODEL_CHECK igual a LN_MODEL_DRAFT: a rodada NÃO redige (mesmo modelo não é independente); nenhuma chamada à Anthropic', async () => {
    const sdk = new FakeAnthropic();
    const s = await setup({ ANTHROPIC_API_KEY: 'chave-de-teste', LN_MODEL_DRAFT: 'claude-sonnet-5-5', LN_MODEL_CHECK: 'claude-sonnet-5-5' }, { modelGateway: undefined, anthropicMessages: sdk as never });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.skipped).toBe('no_independent_provider');
    expect(r.articles).toEqual([]);
    expect(sdk.calls).toHaveLength(0);
    await s.client.close();
  });

  it('Sonnet redige, Opus checa e revisa (mesmo provedor, modelo distinto), Haiku tria; recibo com os dois modelos; Opus fora do escalonamento; publicada', async () => {
    const sdk = new FakeAnthropic();
    const s = await setup({ ANTHROPIC_API_KEY: 'chave-de-teste' }, { modelGateway: undefined, anthropicMessages: sdk as never });
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles[0]).toMatchObject({ status: 'aprovado', publication: 'published' });
    const rec = (await s.store.getArticle(r.articles[0]!.articleId))!;
    expect(rec.draft).toMatchObject({ modelProvider: 'anthropic', modelId: 'claude-sonnet-5-5' });
    expect(rec.factcheck).toMatchObject({ provider: 'anthropic', model: 'claude-opus-5-5' });
    expect(sdk.calls.map((c) => [c.model, c.streamed])).toEqual([
      ['claude-haiku-5-5', false], ['claude-haiku-5-5', false], ['claude-sonnet-5-5', true], ['claude-opus-5-5', true], ['claude-opus-5-5', true],
    ]);
    expect(s.port.receiptInputs[0]).toMatchObject({ draftModel: 'claude-sonnet-5-5', factcheckModel: 'claude-opus-5-5', reviewModel: 'claude-opus-5-5' });
    const rows = await s.client.query<{ provider: string; state: string; model: string; escalation: boolean }>('select provider, state, model, escalation from budget_reservations order by seq');
    expect(rows.rows).toHaveLength(5);
    expect(rows.rows.every((x) => x.provider === 'anthropic' && x.state === 'conciliada')).toBe(true);
    // DP-116: o Opus da checagem/revisão conta na verba anthropic, não no sublimite de escalonamento
    expect(rows.rows.filter((x) => x.model === 'claude-opus-5-5').map((x) => x.escalation)).toEqual([false, false]);
    await s.client.close();
  });

  it('modelo sem preço em LN_MODEL_DRAFT/LN_MODEL_CHECK: não redige', async () => {
    for (const env of [{ LN_MODEL_DRAFT: 'claude-inexistente' }, { LN_MODEL_CHECK: 'claude-inexistente' }] as Array<Record<string, string>>) {
      const sdk = new FakeAnthropic();
      const s = await setup({ ANTHROPIC_API_KEY: 'k', ...env }, { modelGateway: undefined, anthropicMessages: sdk as never });
      await enableInCms(s.store);
      const r = await startEditorialAutopilot(s.opts, false)!.tick();
      expect(r.articles).toEqual([]);
      expect(r.skipped).toBe('bad_model_config');
      expect(r.detail).toMatch(/LN_MODEL_CHECK/);
      expect(sdk.calls).toHaveLength(0);
      await s.client.close();
    }
  });

  it('ilustração que deixa o rascunho reprovável (imagem gerada sem conferência humana) é desfeita e a matéria é publicada', async () => {
    const holder: { db?: Db } = {};
    const s = await setup({}, {
      hooks: {
        illustrate: async (a) => {
          await new PgEditorialStore(holder.db!).putArticle({ ...a, draft: { ...a.draft!, image: { mode: 'conceptual', url: 'https://img.example/x.png', alt: 'Ilustração', generatedBy: 'flux', promptVersion: 'v1', promptSha256: 'x' } } });
        },
      },
    });
    holder.db = s.db;
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles[0]?.publication).toBe('published');
    expect((await s.store.getArticle(r.articles[0]!.articleId))!.draft!.image.mode).not.toBe('conceptual');
    expect(s.lines.join('\n')).toMatch(/ilustração descartada/);
    await s.client.close();
  });

  it('banco de imagens: matéria aprovada sem imagem recebe a foto do banco antes de publicar, com crédito e link, e passa no gate', async () => {
    const holder: { db?: Db } = {};
    const used: string[] = [];
    const bank: ImageBankRepo = {
      add: async () => true,
      candidates: async (tags) => [{ id: 'foto-1', url: 'https://img.banco.example/foto.jpg', credit: 'Reprodução/Fonte', creditLink: 'https://fonte.example/m', basis: { kind: 'validated_exception', reference: 'DP-126: teste', registeredAt: '2026-12-07T00:00:00.000Z', validatedBy: 'proprietario' }, alt: null, tags: tags.filter((t) => t.startsWith('editoria:')), editoria: null, sourceId: 'fonte-x', useCount: 0, lastUsedAt: null }],
      markUsed: async (id) => { used.push(id); },
      deactivate: async () => {},
    };
    const s = await setup({}, {
      hooks: {
        illustrate: async (a) => {
          const withoutImage = { ...a, draft: { ...a.draft!, image: { mode: 'none' as const, reason: 'sem imagem candidata' } } };
          await new PgEditorialStore(holder.db!).putArticle(withoutImage);
          await createImageBankHooks({ store: new PgEditorialStore(holder.db!), bank, log: () => {} }).illustrate(withoutImage);
        },
      },
    });
    holder.db = s.db;
    await enableInCms(s.store);
    const r = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r.articles[0]?.publication).toBe('published');
    expect((await s.store.getArticle(r.articles[0]!.articleId))!.draft!.image).toMatchObject({ mode: 'source_image', url: 'https://img.banco.example/foto.jpg', credit: 'Reprodução/Fonte' });
    expect(used).toEqual(['foto-1']);
    expect(s.lines.join('\n')).not.toMatch(/ilustração descartada/);
    await s.client.close();
  });
});

describe('acervo retroativo (17/12/2026): barrada antiga de nota alta vai ao ar com a data original, Haiku redige, Sonnet checa, sem LinkedIn', () => {
  /** 1ª rodada barra o item por ser antigo (12 dias); a reavaliação dá nota alta ("antiga"), como no PR 260. */
  async function barradaAntiga(env: Record<string, string>, over: Partial<EditorialAutopilotOptions> = {}) {
    const s = await setup({ LN_FACTORY_MAX_AGE_DAYS: '7', LN_ACERVO_RETROATIVO: 'off', ...env }, over);
    await enableInCms(s.store);
    const r1 = await startEditorialAutopilot(s.opts, false)!.tick();
    expect(r1.articles).toEqual([]);
    const [rec] = await s.store.listArticles();
    expect(rec).toMatchObject({ status: 'bloqueado' });
    const data = rec!.evidences[0]!.publishedAt!;
    await s.client.query(`INSERT INTO editorial_reavaliacao (article_id, versao, at, nota, faixa, proposta, editoria, source_id, motivo_original, record)
      VALUES ($1, $2, now(), 90, 'alta', 'revisao', 'mercado', 'bcb', 'antiga', $3::json)`, [rec!.articleId, NOTA_VERSAO, JSON.stringify({ original: { publicadoNaFonte: data }, nota: { decisao: 'PUBLICAR_IMEDIATAMENTE' } })]);
    return { s, id: rec!.articleId, data };
  }
  const ligado = (s: Awaited<ReturnType<typeof setup>>, uso: number, env: Record<string, string> = {}) =>
    startEditorialAutopilot({ ...s.opts, env: { ...s.opts.env, LN_ACERVO_RETROATIVO: 'on', ...env }, collector: collector(), usoOrcamento: async () => uso }, false)!;

  it('publica com a data original, não chama o gancho de redes e marca "reentrou" pelo sistema', async () => {
    const { s, id, data } = await barradaAntiga({});
    await ligado(s, 0.5).tick();
    const rec = (await s.store.getArticle(id))!;
    expect(rec.status).toBe('publicado');
    expect(rec.retroativa).toEqual({ dataOriginal: new Date(data).toISOString(), origem: 'acervo' });
    expect(s.published).toEqual([]); // LinkedIn e afins: nunca para o acervo
    expect(s.illustrated).toEqual([id]);
    const dec = await s.client.query<{ decisao: string; usuario: string }>(`SELECT decisao, usuario FROM editorial_reavaliacao_decisao WHERE article_id = $1`, [id]);
    expect(dec.rows).toEqual([{ decisao: 'reentrou', usuario: 'sistema:acervo' }]);
    expect(s.lines.some((l) => /acervo retroativo: lote 1, publicadas 1/.test(l))).toBe(true);
    // próxima rodada: nada repete
    const antes = s.llm.calls.length;
    await ligado(s, 0.5).tick();
    expect(s.llm.calls.length).toBe(antes);
    await s.client.close();
  });

  it('acervoAgora: roda só o lote do acervo, sem coleta nem notícia nova', async () => {
    const { s, id } = await barradaAntiga({});
    const ap = ligado(s, 0.5);
    expect(await ap.acervoAgora()).toBe(true);
    expect((await s.store.getArticle(id))!.status).toBe('publicado');
    expect(s.published).toEqual([]);
    expect(s.lines.some((l) => /acervo retroativo: lote 1, publicadas 1/.test(l))).toBe(true);
    await s.client.close();
  });

  it('com trava própria (acervoLock) o lote anda durante a rodada da Fábrica; sem ela, pula e diz por quê (21/12/2026)', async () => {
    const { s, id } = await barradaAntiga({});
    const livre: AutopilotLock = { tryAcquire: async () => async () => {} };
    const sem = ligado(s, 0.5);
    const rodadaA = sem.tick();
    expect(await sem.acervoAgora()).toBe(false);
    expect(s.lines.some((l) => /acervo retroativo: lote pulado \(rodada da Fábrica em curso\)/.test(l))).toBe(true);
    await rodadaA;
    const ap = startEditorialAutopilot({ ...s.opts, env: { ...s.opts.env, LN_ACERVO_RETROATIVO: 'on' }, collector: collector(), usoOrcamento: async () => 0.5, acervoLock: livre }, false)!;
    const rodadaB = ap.tick();
    expect(await ap.acervoAgora()).toBe(true);
    await rodadaB;
    expect((await s.store.getArticle(id))!.status).toBe('publicado');
    expect(s.lines.filter((l) => /acervo retroativo: lote 1, publicadas 1/.test(l))).toHaveLength(1);
    await s.client.close();
  });

  it('a rodada da Fábrica não pega a aprovada que o lote do acervo está ilustrando: publica uma vez só e o registro segue publicado (22/12/2026)', async () => {
    const { s, id } = await barradaAntiga({});
    // a barrada já tinha passado pela Fábrica no dia: era isso que a punha entre as pendentes da rodada
    await s.store.appendAudit({ at: NOW.toISOString(), userId: null, action: AUTOPILOT_ARTICLE_ACTION, target: id, detail: 'bloqueado' });
    let rodada: Promise<unknown> | null = null;
    const ap = startEditorialAutopilot({
      ...s.opts, env: { ...s.opts.env, LN_ACERVO_RETROATIVO: 'on' }, collector: collector(), usoOrcamento: async () => 0.5, acervoLock: { tryAcquire: async () => async () => {} },
      hooks: {
        illustrate: async (a) => {
          s.illustrated.push(a.articleId);
          if (!rodada) { rodada = ap.tick(); await rodada; }
          await s.store.putArticle({ ...a, draft: { ...a.draft!, image: { mode: 'none', reason: 'foto escolhida depois' } } });
        },
      },
    }, false)!;
    expect(await ap.acervoAgora()).toBe(true);
    expect(s.illustrated).toEqual([id]);
    expect(s.port.receipts).toEqual([id]);
    expect((await s.store.getArticle(id))!.status).toBe('publicado');
    await s.client.close();
  });

  it('OpenCode Go (LN_OPENCODE_API_KEY): DeepSeek Flash tria e redige, DeepSeek Pro checa e revisa; ignora o limite de uso; nada na Anthropic', async () => {
    const sdk = new FakeAnthropic();
    const { s, id } = await barradaAntiga({ ANTHROPIC_API_KEY: 'chave-de-teste' }, { modelGateway: undefined, anthropicMessages: sdk as never });
    const chamadas: Array<{ model: string; auth: string; sessao: string }> = [];
    const opencodeFetch = (async (_url: string, init: { headers: Record<string, string>; body: string }) => {
      const b = JSON.parse(init.body) as { model: string; messages: Array<{ role: string; content: string }> };
      chamadas.push({ model: b.model, auth: init.headers['authorization']!, sessao: init.headers['x-opencode-session']! });
      const system = b.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
      const ev = /"id":"(ev_[0-9a-f]+)"/.exec(b.messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n'))?.[1] ?? 'ev_x';
      const out = system.includes('Tarefa: triagem') ? { relevant: true, editoria: 'mercado' }
        : system.includes('Tarefa: contexto') ? { notes: [] }
        : system.includes('Tarefa: checagem') ? { verdicts: ['c1', 'c2', 'c3', 'c4'].map((claimId) => ({ claimId, verdict: 'pass' })) }
        : system.includes('Tarefa: revis') ? { approve: true, issues: [] }
        : { ...goodDraftOutput(ev), resumo: 'Programa fictício de teste fecha acordo de acúmulo com uma varejista.' };
      return new Response(JSON.stringify({ model: b.model, choices: [{ message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 900, completion_tokens: 300, cost: 0 } }), { status: 200 });
    }) as unknown as typeof fetch;
    const ap = startEditorialAutopilot({ ...s.opts, env: { ...s.opts.env, LN_ACERVO_RETROATIVO: 'on', LN_OPENCODE_API_KEY: 'oc-teste' }, collector: collector(), usoOrcamento: async () => 0.99, opencodeFetch }, false)!;
    expect(await ap.acervoAgora()).toBe(true);
    expect(sdk.calls).toHaveLength(0);
    expect(chamadas.map((c) => c.model)).toEqual(['deepseek-v4.1-flash', 'deepseek-v4.1-flash', 'deepseek-v4.1-flash', 'deepseek-v4-pro', 'deepseek-v4-pro']);
    expect(chamadas.every((c) => c.auth === 'Bearer oc-teste' && c.sessao === 'ln-acervo')).toBe(true);
    const rec = (await s.store.getArticle(id))!;
    expect(rec.status).toBe('publicado');
    expect(rec.draft).toMatchObject({ modelProvider: 'opencode-go', modelId: 'deepseek-v4.1-flash' });
    expect(rec.factcheck).toMatchObject({ model: 'deepseek-v4-pro' });
    await s.client.close();
  });

  it('franquia do modelo esgotada no meio: a matéria continua na fila, o acervo espera 1 h e depois a publica (22/12/2026)', async () => {
    const { s, id } = await barradaAntiga({});
    const gateway = s.opts.modelGateway!;
    let esgotada = true, chamadas = 0, agora = NOW.getTime();
    const modelGateway = { ...gateway, invoke: async (req: never) => { chamadas++; return esgotada ? { ok: false as const, refusal: 'budget_exhausted' as const, detail: 'franquia (HTTP 429)' } : gateway.invoke(req); } } as typeof gateway;
    const ap = startEditorialAutopilot({ ...s.opts, modelGateway, now: () => new Date(agora), env: { ...s.opts.env, LN_ACERVO_RETROATIVO: 'on' }, collector: collector(), usoOrcamento: async () => 0.5 }, false)!;
    await ap.acervoAgora();
    expect(chamadas).toBe(1);
    expect((await s.store.getArticle(id))!.status).toBe('bloqueado');
    esgotada = false;
    await ap.acervoAgora(); // 5 min depois: ainda espera
    expect(chamadas).toBe(1);
    agora += ACERVO_ESPERA_FRANQUIA_MS;
    await ap.acervoAgora();
    expect((await s.store.getArticle(id))!.status).toBe('publicado');
    await s.client.close();
  });

  it('para no limite de uso do orçamento: nada redigido', async () => {
    const { s, id } = await barradaAntiga({});
    const antes = s.llm.calls.length;
    await ligado(s, 0.83).tick();
    expect(s.llm.calls.length).toBe(antes);
    expect((await s.store.getArticle(id))!.status).toBe('bloqueado');
    expect(s.lines.some((l) => /acervo retroativo: parado pelo orçamento \(uso 83%, limite 82%\)/.test(l))).toBe(true);
    await s.client.close();
  });

  it('na API da Anthropic: Haiku tria e redige, Sonnet checa e revisa', async () => {
    const sdk = new FakeAnthropic();
    const { s, id } = await barradaAntiga({ ANTHROPIC_API_KEY: 'chave-de-teste' }, { modelGateway: undefined, anthropicMessages: sdk as never });
    expect(sdk.calls).toHaveLength(0);
    await ligado(s, 0.5).tick();
    expect(sdk.calls.map((c) => c.model)).toEqual(['claude-haiku-5-5', 'claude-haiku-5-5', 'claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-sonnet-5-5']);
    const rec = (await s.store.getArticle(id))!;
    expect(rec.status).toBe('publicado');
    expect(rec.draft).toMatchObject({ modelId: 'claude-haiku-5-5' });
    expect(rec.factcheck).toMatchObject({ model: 'claude-sonnet-5-5' });
    await s.client.close();
  });
});

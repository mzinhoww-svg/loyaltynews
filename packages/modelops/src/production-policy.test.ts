// Política de PRODUÇÃO da Fábrica autônoma + cliente REAL do OpenRouter (sem rede: fetch injetado). O teste de rede de verdade fica em
// openrouter.real.test.ts, atrás de LN_TEST_OPENROUTER=1.
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadPolicyFile } from './policy';
import { route } from './router';
import { verifiedModelIds, reverifyPolicy, OPENROUTER_MODELS_URL, OPENROUTER_ZDR_URL } from './policy-runtime';
import { RealOpenRouterClient, enrichBody, normalizeResponse, OPENROUTER_URL } from './openrouter-client';
import { buildRequestBody, checkEvidence } from './openrouter';
import { buildModelGateway } from './compose';
import { MemoryLedgerStore } from './ledger';
import { callModel } from './gateway';
import type { ModelPolicy } from './types';
import { BudgetGate, gateConfigFromPolicy } from './budget';
import { capForMonth, isUncappedMonth, UNCAPPED_ENV, UNCAPPED_MICRO } from './budget-steps';

const FILE = fileURLToPath(new URL('../fixtures/model.policy.producao-fabrica-v1.json', import.meta.url));
const loaded = loadPolicyFile(FILE);
const POLICY = loaded.policy as ModelPolicy;
const NOW = new Date('2026-12-05T20:00:00Z');

/** Resposta como a da API real (05/12/2026): sem `generation`; com `provider` (host) e `usage.cost`. */
const realLike = (model: string, content: string, cost = 0.0000152) => ({
  id: 'gen-1', object: 'chat.completion', model, provider: 'Google',
  choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }],
  usage: { prompt_tokens: 42, completion_tokens: 22, total_tokens: 64, cost, is_byok: false },
});

describe('meses sem teto (decisão do proprietário de 21/12/2026: "Tire o budget", sem teto em dezembro e janeiro)', () => {
  beforeEach(() => { process.env[UNCAPPED_ENV] = '2026-12,2027-01'; });
  afterEach(() => { delete process.env[UNCAPPED_ENV]; });
  it('dezembro de 2026 e janeiro de 2027 sem teto, degrau, verba esgotável, sublimite nem reserva', () => {
    for (const at of [new Date('2026-12-17T15:00:00Z'), new Date('2027-01-01T02:59:00Z'), new Date('2027-01-15T12:00:00Z')]) {
      const c = gateConfigFromPolicy(POLICY, at);
      expect(c.capMicro).toBe(UNCAPPED_MICRO);
      expect(c.ceilingMicro).toEqual({ premium: UNCAPPED_MICRO, non_essential: UNCAPPED_MICRO, essential: UNCAPPED_MICRO, reserve: UNCAPPED_MICRO });
      expect(c.providerAllocationMicro['anthropic']).toBe(UNCAPPED_MICRO);
      expect(c.escalationSublimitMicro).toBe(UNCAPPED_MICRO);
      expect(c.reserveMicro).toBe(UNCAPPED_MICRO);
      // provedor com verba zero continua desligado
      for (const [k, v] of Object.entries(gateConfigFromPolicy(POLICY, new Date('2026-11-20T12:00:00Z')).providerAllocationMicro)) {
        if (v === 0) expect(c.providerAllocationMicro[k]).toBe(0);
      }
    }
  });
  it('novembro e fevereiro seguem na política (150)', () => {
    expect(gateConfigFromPolicy(POLICY, new Date('2026-11-20T12:00:00Z')).capMicro).toBe(150_000_000);
    expect(gateConfigFromPolicy(POLICY, new Date('2027-02-10T12:00:00Z')).capMicro).toBe(150_000_000);
    expect(isUncappedMonth('2027-02')).toBe(false);
  });
  it('mês sem teto ainda recusa com a parada de emergência e grava o gasto no ledger', async () => {
    const store = new MemoryLedgerStore();
    const gate = new BudgetGate(gateConfigFromPolicy(POLICY, new Date('2026-12-21T12:00:00Z')), store);
    const base = { taskId: 'x', taskClass: 'non_essential' as const, lane: 'text' as const, provider: 'anthropic', model: 'claude-sonnet-5-5', escalation: false, at: new Date('2026-12-21T12:00:00Z') };
    const r = await gate.reserve({ ...base, amountUsd: 500 });
    expect(r.ok).toBe(true);
    expect((await gate.snapshot(base.at)).totalMicro).toBe(500_000_000);
  });
  it('sem a env, dezembro volta a 160 com degraus 115/130/136 (tirar a env desfaz sem deploy)', () => {
    delete process.env[UNCAPPED_ENV];
    const dez = gateConfigFromPolicy(POLICY, new Date('2026-12-17T15:00:00Z'));
    expect(dez.capMicro).toBe(160_000_000);
    expect(dez.ceilingMicro).toEqual({ premium: 115_000_000, non_essential: 130_000_000, essential: 136_000_000, reserve: 160_000_000 });
    expect(gateConfigFromPolicy(POLICY, new Date('2027-01-15T12:00:00Z')).capMicro).toBe(180_000_000);
  });
  it('capForMonth: só sobe e só sobre o teto de 150', () => {
    expect(capForMonth(50, '2027-01')).toBe(50);
    expect(capForMonth(150, '2027-03')).toBe(150);
  });
});

describe('política de produção (model.policy.producao-fabrica-v1.json)', () => {
  it('é válida, com production_enabled e só modelos baratos alcançáveis', () => {
    expect(loaded.ok, loaded.errors.join(' | ')).toBe(true);
    expect(POLICY.rules.production_enabled).toBe(true);
    expect(POLICY.routes['premium']).toEqual([]);
    expect(POLICY.routes['strategic']).toEqual([]);
    expect(POLICY.routes['economy']).toEqual(['claude-haiku-5-5']);
    expect(POLICY.routes['review']?.[0]).toBe('openai-gpt-6-luna');
    for (const id of [...POLICY.routes['economy']!, ...POLICY.routes['review']!]) {
      const m = POLICY.models.find((x) => x.id === id)!;
      expect(m.binding!.price_usd_per_mtok.output).toBeLessThanOrEqual(5);
    }
  });

  it('redator e checador de provedores (autores) diferentes; qualificados e ZDR só os verificados', () => {
    const v = verifiedModelIds(POLICY);
    expect(v.qualifiedModelIds).toEqual(['claude-haiku-5-5', 'openai-gpt-6-luna']);
    expect(v.zdrVerifiedModelIds).toEqual(['claude-haiku-5-5', 'openai-gpt-6-luna']);
    const base = { dataClasses: ['public'], unpublished: true, mode: 'production' as const, ...v, now: NOW };
    const draft = route(POLICY, { ...base, task: 'editorial_draft' });
    expect(draft).toMatchObject({ status: 'eligible', primary: 'claude-haiku-5-5' });
    // DP-116: verba do openai zerada (passou para a Anthropic): a checagem pelo OpenRouter (caminho legado) não tem mais verba e falha fechada
    expect(POLICY.rules.budget_allocation_usd).toMatchObject({ openai: 0, anthropic: 126, audit_errata_reserve: 24 });
    const fc = route(POLICY, { ...base, task: 'fact_check', draftModelId: 'anthropic/rascunho' });
    expect(fc).toMatchObject({ status: 'blocked' });
    const rv = route(POLICY, { ...base, task: 'editorial_review', draftModelId: 'anthropic/rascunho' });
    expect(rv).toMatchObject({ status: 'blocked' });
    // checagem sem autor do rascunho: bloqueia (falha fechada)
    expect(route(POLICY, { ...base, task: 'fact_check' })).toMatchObject({ status: 'blocked', reason: 'draft_author_unknown' });
  });

  it('preço vence em 7 dias sem reverificação: o roteador bloqueia', () => {
    const v = verifiedModelIds(POLICY);
    const later = new Date('2026-12-20T00:00:00Z');
    expect(route(POLICY, { task: 'editorial_draft', dataClasses: ['public'], unpublished: true, mode: 'production', ...v, now: later })).toMatchObject({ status: 'blocked', reason: 'no_eligible_candidate' });
  });
});

describe('reverificação em execução (listagem pública)', () => {
  const listing = {
    data: [
      { id: 'anthropic/claude-haiku-5.5', canonical_slug: 'anthropic/claude-haiku-5.5-20261007', pricing: { prompt: '0.0000001', completion: '0.0000005' } },
      { id: 'openai/gpt-6-luna', canonical_slug: 'openai/gpt-6-luna-20260922', pricing: { prompt: '0.0000001', completion: '0.0000005' } },
      { id: 'openai/gpt-6.1-terra', canonical_slug: 'openai/gpt-6.1-terra-20261026', pricing: { prompt: '0.000001', completion: '0.000005' } },
    ],
  };
  const zdr = {
    data: [
      { model_id: 'anthropic/claude-haiku-5.5', pricing: { prompt: '0.0000001', completion: '0.0000005' }, supported_parameters: ['max_tokens'] },
      { model_id: 'openai/gpt-6-luna', pricing: { prompt: '0.0000002', completion: '0.000001' }, supported_parameters: ['max_tokens'] }, // fast (2x)
      { model_id: 'openai/gpt-6-luna', pricing: { prompt: '0.0000001', completion: '0.0000005' }, supported_parameters: ['max_tokens'] },
    ],
  };
  const fetcher = (l: unknown, z: unknown) => (async (url: string) => {
    if (url === OPENROUTER_MODELS_URL) return new Response(JSON.stringify(l), { status: 200 });
    if (url === OPENROUTER_ZDR_URL) return new Response(JSON.stringify(z), { status: 200 });
    return new Response('?', { status: 404 });
  }) as unknown as typeof fetch;

  it('preço igual ao catálogo: renova price_as_of; ZDR confirmado', async () => {
    const r = await reverifyPolicy(POLICY, fetcher(listing, zdr), new Date('2026-12-20T00:00:00Z'));
    expect(r.problems).toEqual([]);
    expect(r.refreshed).toEqual(['claude-haiku-5-5', 'openai-gpt-6-luna', 'openai-text-review']);
    expect(r.zdrVerifiedModelIds).toEqual(['claude-haiku-5-5', 'openai-gpt-6-luna']);
    expect(r.policy.models[0]!.binding!.price_as_of).toBe('2026-12-20T00:00:00.000Z');
    expect(POLICY.models[0]!.binding!.price_as_of).toBe('2026-12-05T18:52:00Z'); // original intacto
  });

  it('preço subiu, versão mudou ou ZDR sumiu: não renova / não confirma (falha fechada)', async () => {
    const up = structuredClone(listing);
    up.data[0]!.pricing.completion = '0.000001';
    up.data[1]!.canonical_slug = 'openai/gpt-6-luna-20270101';
    const r = await reverifyPolicy(POLICY, fetcher(up, { data: [zdr.data[1]] }), NOW);
    expect(r.refreshed).toEqual(['openai-text-review']);
    expect(r.problems.join(' ')).toMatch(/claude-haiku-5-5: preço da listagem acima do catálogo/);
    expect(r.problems.join(' ')).toMatch(/versão mudou/);
    expect(r.zdrVerifiedModelIds).toEqual([]); // o único ZDR da luna custa 2x o catálogo
  });

  it('listagem fora do ar: nada renovado e nenhum ZDR confirmado', async () => {
    const down = (async () => { throw new Error('ECONNRESET'); }) as unknown as typeof fetch;
    const r = await reverifyPolicy(POLICY, down, NOW);
    expect(r.refreshed).toEqual([]);
    expect(r.zdrVerifiedModelIds).toEqual([]);
    expect(r.problems).toHaveLength(2);
  });
});

describe('cliente REAL do OpenRouter (fetch injetado)', () => {
  it('pede usage.cost e envia o teto por token do catálogo; monta a evidência a partir do corpo da resposta', async () => {
    const seen: { url: string; body: Record<string, unknown>; auth: string }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      seen.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get('authorization') ?? '' });
      return new Response(JSON.stringify(realLike('anthropic/claude-haiku-5.5', '{"ok":true}')), { status: 200 });
    }) as unknown as typeof fetch;
    const c = RealOpenRouterClient.fromEnv({ OPENROUTER_API_KEY: 'proxy-injected' }, { fetchImpl: fake, prices: POLICY });
    const r = await c.chat(buildRequestBody({ openrouterId: 'anthropic/claude-haiku-5.5', messages: [{ role: 'user', content: 'x' }], maxTokens: 10, zdrRequired: true }));
    expect(seen[0]!.url).toBe(OPENROUTER_URL);
    expect(seen[0]!.auth).toBe('Bearer proxy-injected');
    expect(seen[0]!.body).toMatchObject({ usage: { include: true }, provider: { data_collection: 'deny', zdr: true, require_parameters: true, max_price: { prompt: 0.1, completion: 0.5 } } });
    expect(r.generation).toEqual({ model: 'anthropic/claude-haiku-5.5', provider_name: 'Google', total_cost: 0.0000152, upstream_id: 'gen-1', source: 'chat_response' });
    expect(checkEvidence(r)).toEqual([]);
  });

  it('resposta sem custo ou sem host: nada é inventado (a evidência continua incompleta)', () => {
    const noCost = realLike('openai/gpt-6-luna', '{}') as Record<string, unknown>;
    delete (noCost['usage'] as Record<string, unknown>)['cost'];
    expect(checkEvidence(normalizeResponse(noCost))).toContain('generation');
    const noHost = { ...realLike('openai/gpt-6-luna', '{}'), provider: undefined };
    expect(normalizeResponse(noHost).generation).toBeUndefined();
    expect(enrichBody(buildRequestBody({ openrouterId: 'x/desconhecido', messages: [], maxTokens: 1, zdrRequired: false }), POLICY).provider.max_price).toBeUndefined();
  });

  it('sem chave: erro explícito (a chave nunca aparece em mensagem)', () => {
    expect(() => RealOpenRouterClient.fromEnv({})).toThrow(/OPENROUTER_API_KEY ausente/);
  });

  it('gateway de produção: portão de saldo + ledger; custo REAL da resposta é o que fica no ledger', async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      if (url.endsWith('/credits')) return new Response(JSON.stringify({ data: { total_credits: 10, total_usage: 1 } }), { status: 200 });
      return new Response(JSON.stringify(realLike('anthropic/claude-haiku-5.5', '{"relevant":true}', 0.000031)), { status: 200 });
    }) as unknown as typeof fetch;
    const ledger = new MemoryLedgerStore();
    const gw = buildModelGateway({ OPENROUTER_API_KEY: 'proxy-injected' }, { policy: POLICY, ledgerStore: ledger, flags: { modelosHabilitados: true }, fetchImpl: fake });
    expect(gw.real).toBe(true);
    expect(gw.deps.balance).toBeDefined();
    const v = verifiedModelIds(POLICY);
    const out = await callModel(gw.deps, {
      task: 'editorial_draft', dataClasses: ['public'], unpublished: true, mode: 'production', ...v, now: NOW,
      messages: [{ role: 'user', content: 'x' }], idempotencyKey: 'art_1:draft:0',
      estimate: { promptTokens: 2000, cacheWriteTokens: 0, cacheReadTokens: 0, maxOutputTokens: 3000, uncertain: true },
    });
    expect(out).toMatchObject({ status: 'ok', model: 'anthropic/claude-haiku-5.5', costUsd: 0.000031 });
    expect(calls[0]).toMatch(/\/credits$/); // saldo lido ANTES da primeira chamada
    const snap = await gw.deps.gate.snapshot(NOW);
    expect(snap.totalMicro).toBe(31);
    expect(snap.providerMicro["anthropic"]).toBe(31);
    expect(snap.openReservations).toBe(0);
  });

  it('saldo do provedor negativo: a chamada NÃO sai (portão de saldo)', async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ data: { total_credits: 15, total_usage: 15.09 } }), { status: 200 });
    }) as unknown as typeof fetch;
    const gw = buildModelGateway({ OPENROUTER_API_KEY: 'k' }, { policy: POLICY, ledgerStore: new MemoryLedgerStore(), flags: { modelosHabilitados: true }, fetchImpl: fake });
    const out = await callModel(gw.deps, {
      task: 'editorial_draft', dataClasses: ['public'], unpublished: true, mode: 'production', ...verifiedModelIds(POLICY), now: NOW,
      messages: [], estimate: { promptTokens: 10, cacheWriteTokens: 0, cacheReadTokens: 0, maxOutputTokens: 10, uncertain: true },
    });
    expect(out).toMatchObject({ status: 'blocked', reason: 'budget_refused', detail: 'insufficient_balance' });
    expect(calls.every((u) => u.endsWith('/credits'))).toBe(true);
  });
});

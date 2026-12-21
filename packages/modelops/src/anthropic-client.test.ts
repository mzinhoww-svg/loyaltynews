// Cliente da Anthropic com o SDK FALSO (unitário): custo de `usage` (cache 1,25× / 0,1×), reserva/commit no BudgetGate, idempotência,
// recusa/max_tokens, erros tipados do SDK. NÃO prova a integração real: nenhuma chamada sai daqui (a chave não existe nesta sessão).
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { loadPolicyFile } from './policy';
import { BudgetGate, gateConfigFromPolicy } from './budget';
import { MemoryLedgerStore } from './ledger';
import { DEFAULT_CHECK_MODEL, DEFAULT_DRAFT_MODEL, DEFAULT_TRIAGE_MODEL, anthropicCostUsd, anthropicMaxCostUsd, callAnthropic, isAnthropicEscalation, type AnthropicCall, type AnthropicMessagesApi } from './anthropic-client';
import type { ModelPolicy } from './types';

const POLICY = loadPolicyFile(fileURLToPath(new URL('../fixtures/model.policy.producao-fabrica-v1.json', import.meta.url))).policy as ModelPolicy;
const NOW = new Date('2026-12-05T15:00:00Z');

function message(over: Partial<Anthropic.Message> = {}): Anthropic.Message {
  return {
    id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_sequence: null, stop_details: null,
    content: [{ type: 'text', text: '{"ok":true}', citations: null }],
    usage: { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 2000, cache_read_input_tokens: 10_000 },
    ...over,
  } as unknown as Anthropic.Message;
}

class FakeMessages implements AnthropicMessagesApi {
  created: Anthropic.MessageCreateParamsNonStreaming[] = [];
  streamed: Anthropic.MessageStreamParams[] = [];
  constructor(private readonly reply: () => Promise<Anthropic.Message>) {}
  create(p: Anthropic.MessageCreateParamsNonStreaming) { this.created.push(p); return this.reply(); }
  stream(p: Anthropic.MessageStreamParams) { this.streamed.push(p); return { finalMessage: () => this.reply() }; }
}

const gate = () => new BudgetGate(gateConfigFromPolicy(POLICY), new MemoryLedgerStore());
const call = (over: Partial<AnthropicCall> = {}): AnthropicCall => ({
  task: 'editorial_draft', model: 'claude-opus-5-5', system: 'SISTEMA CONGELADO', user: 'entrada', maxOutputTokens: 16_000, promptTokens: 3000,
  effort: 'medium', stream: true, idempotencyKey: 'art_1:draft:0', now: NOW, ...over,
});

describe('custo da Anthropic a partir de usage', () => {
  it('entrada, saída, escrita de cache 1,25× e leitura 0,1× do preço de entrada', () => {
    // Opus 5.5: US$ 4 / US$ 20 por MTok
    const c = anthropicCostUsd('claude-opus-5-5', { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 2000, cache_read_input_tokens: 10_000 })!;
    expect(c).toBeCloseTo((1000 * 4 + 2000 * 4 * 1.25 + 10_000 * 4 * 0.1 + 500 * 20) / 1e6, 12);
    expect(anthropicCostUsd('claude-haiku-5-5', { input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(0.5, 9); // acima de 100K: preço longo
    expect(anthropicCostUsd('claude-haiku-5-5', { input_tokens: 10_000, output_tokens: 1000 })).toBeCloseTo((10_000 * 0.1 + 1000 * 0.5) / 1e6, 12);
    expect(anthropicCostUsd('modelo-desconhecido', { input_tokens: 1, output_tokens: 1 })).toBeNull();
    expect(anthropicMaxCostUsd('claude-opus-5-5', 3000, 16_000)).toBeCloseTo((3000 * 4 * 1.25 + 16_000 * 20) / 1e6, 12);
  });
});

describe('callAnthropic (SDK falso)', () => {
  it('requisição: system congelado primeiro com cache_control, effort explícito, sem thinking/temperature/top_p; streaming no rascunho', async () => {
    const m = new FakeMessages(async () => message());
    const r = await callAnthropic({ messages: m, gate: gate() }, call());
    expect(r.status).toBe('ok');
    expect(m.created).toHaveLength(0);
    const p = m.streamed[0]!;
    expect(p.system).toEqual([{ type: 'text', text: 'SISTEMA CONGELADO', cache_control: { type: 'ephemeral' } }]);
    expect(p.output_config).toEqual({ effort: 'medium' });
    expect(p).not.toHaveProperty('thinking');
    expect(p).not.toHaveProperty('temperature');
    expect(p).not.toHaveProperty('top_p');
    const t = await callAnthropic({ messages: m, gate: gate() }, call({ task: 'classification', model: 'claude-haiku-5-5', stream: false, effort: 'low', idempotencyKey: 'art_1:triage:0' }));
    expect(t.status).toBe('ok');
    expect(m.created[0]?.model).toBe('claude-haiku-5-5');
  });

  it('imagem opcional vai como bloco de imagem por URL antes do texto (checagem de relevância da foto)', async () => {
    const m = new FakeMessages(async () => message());
    await callAnthropic({ messages: m, gate: gate() }, call({ task: 'classification', model: 'claude-haiku-5-5', stream: false, effort: 'low', idempotencyKey: 'img:1', imageUrl: 'https://cdn.example/foto.jpg' }));
    expect(m.created[0]!.messages[0]!.content).toEqual([{ type: 'image', source: { type: 'url', url: 'https://cdn.example/foto.jpg' } }, { type: 'text', text: 'entrada' }]);
  });

  it('imagem já baixada vai em base64 e tem preferência sobre o endereço (gov.br recusa o robô do provedor)', async () => {
    const m = new FakeMessages(async () => message());
    await callAnthropic({ messages: m, gate: gate() }, call({ task: 'classification', model: 'claude-haiku-5-5', stream: false, effort: 'low', idempotencyKey: 'img:2', imageUrl: 'https://cdn.example/foto.jpg', imageData: { mediaType: 'image/jpeg', base64: 'AAAA' } }));
    expect(m.created[0]!.messages[0]!.content).toEqual([{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } }, { type: 'text', text: 'entrada' }]);
  });

  it('custo real vai ao ledger (commit) e a mesma chave de idempotência não cobra de novo', async () => {
    const g = gate();
    const m = new FakeMessages(async () => message());
    const r = await callAnthropic({ messages: m, gate: g }, call());
    expect(r.status).toBe('ok');
    const expected = anthropicCostUsd('claude-opus-5-5', message().usage)!;
    if (r.status === 'ok') expect(r.costUsd).toBeCloseTo(expected, 12);
    const snap = await g.snapshot(NOW);
    expect(snap.providerMicro['anthropic']).toBe(Math.round(expected * 1e6));
    const again = await callAnthropic({ messages: m, gate: g }, call());
    expect(again).toMatchObject({ status: 'blocked', reason: 'budget_duplicate_execution' });
    expect(m.streamed).toHaveLength(1);
  });

  it('recusa e max_tokens: custam (commit) mas a saída não é usada', async () => {
    const g = gate();
    const refusal = await callAnthropic({ messages: new FakeMessages(async () => message({ stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber', explanation: null } as never })), gate: g }, call({ idempotencyKey: 'a' }));
    expect(refusal).toMatchObject({ status: 'blocked', reason: 'model_refusal' });
    const cut = await callAnthropic({ messages: new FakeMessages(async () => message({ stop_reason: 'max_tokens' })), gate: g }, call({ idempotencyKey: 'b' }));
    expect(cut).toMatchObject({ status: 'blocked', reason: 'max_tokens' });
    expect((await g.snapshot(NOW)).totalMicro).toBeGreaterThan(0);
  });

  it('erros tipados: 429 e 401 liberam a reserva (sem cobrança); conexão caída fica pendente', async () => {
    const g = gate();
    const rl = await callAnthropic({ messages: new FakeMessages(async () => { throw new Anthropic.RateLimitError(429, {}, 'rate', new Headers()); }), gate: g }, call({ idempotencyKey: 'x' }));
    expect(rl).toMatchObject({ status: 'blocked', reason: 'provider_rate_limited' });
    const auth = await callAnthropic({ messages: new FakeMessages(async () => { throw new Anthropic.AuthenticationError(401, {}, 'key', new Headers()); }), gate: g }, call({ idempotencyKey: 'y' }));
    expect(auth).toMatchObject({ status: 'blocked', reason: 'provider_auth' });
    const net = await callAnthropic({ messages: new FakeMessages(async () => { throw new Anthropic.APIConnectionError({ message: 'reset' }); }), gate: g }, call({ idempotencyKey: 'z' }));
    expect(net).toMatchObject({ status: 'blocked', reason: 'pending_reconciliation' });
    const snap = await g.snapshot(NOW);
    expect(snap.pendingReservations).toBe(1);
    expect(snap.openReservations).toBe(0);
  });

  it('modelo sem preço ou tarefa determinística: recusa antes de qualquer chamada', async () => {
    const m = new FakeMessages(async () => message());
    expect(await callAnthropic({ messages: m, gate: gate() }, call({ model: 'claude-x' }))).toMatchObject({ status: 'blocked', reason: 'budget_unknown_cost' });
    expect(await callAnthropic({ messages: m, gate: gate() }, call({ task: 'social_publish' }))).toMatchObject({ status: 'blocked', reason: 'unknown_class' });
    expect(m.streamed).toHaveLength(0);
  });

  it('DP-116: padrões Sonnet redige, Opus checa/revisa, Haiku tria', () => {
    expect([DEFAULT_DRAFT_MODEL, DEFAULT_CHECK_MODEL, DEFAULT_TRIAGE_MODEL]).toEqual(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']);
    expect(isAnthropicEscalation('claude-opus-5-5', 'fact_check', 'essential')).toBe(false);
    expect(isAnthropicEscalation('claude-opus-5-5', 'editorial_review', 'essential')).toBe(false);
    expect(isAnthropicEscalation('claude-opus-5-5', 'editorial_draft', 'essential')).toBe(true);
    expect(isAnthropicEscalation('claude-sonnet-5-5', 'editorial_draft', 'essential')).toBe(false);
  });

  it('DP-116: Opus na checagem/revisão conta na verba anthropic (126), NÃO no sublimite de escalonamento (15); teto total e idempotência valem', async () => {
    expect(POLICY.rules.budget_allocation_usd).toMatchObject({ anthropic: 126, openai: 0 });
    const g = gate();
    const opus = (task: string, key: string) => callAnthropic({ messages: new FakeMessages(async () => message({ model: 'claude-opus-5-5' })), gate: g }, call({ task, model: 'claude-opus-5-5', idempotencyKey: key }));
    // várias checagens/revisões no Opus: reservas somam além de US$ 15 e todas passam (verba da Anthropic)
    for (let i = 0; i < 60; i++) expect((await opus(i % 2 ? 'fact_check' : 'editorial_review', `art_${i}:check:0`)).status).toBe('ok');
    const snap = await g.snapshot(NOW);
    expect(snap.escalationMicro).toBe(0);
    expect(snap.providerMicro['anthropic']).toBeGreaterThan(0);
    // reserva acima do sublimite: no rascunho (escalonamento) é recusada; na checagem passa
    const big = { maxOutputTokens: 900_000 }; // ~US$ 18 no Opus: acima do sublimite de 15
    const draftBig = await callAnthropic({ messages: new FakeMessages(async () => message()), gate: g }, call({ ...big, idempotencyKey: 'big:draft' }));
    expect(draftBig).toMatchObject({ status: 'blocked', reason: 'budget_escalation_sublimit' });
    const checkBig = await callAnthropic({ messages: new FakeMessages(async () => message()), gate: g }, call({ ...big, task: 'fact_check', idempotencyKey: 'big:check' }));
    expect(checkBig.status).toBe('ok');
    expect(await opus('fact_check', 'art_1:check:0')).toMatchObject({ status: 'blocked', reason: 'budget_duplicate_execution' });
  });

  it('parada persistida (kill switch) recusa', async () => {
    const g = gate();
    await g.setKill('global', true, 'teste', NOW);
    expect(await callAnthropic({ messages: new FakeMessages(async () => message()), gate: g }, call())).toMatchObject({ status: 'blocked', reason: 'kill_global' });
  });
});

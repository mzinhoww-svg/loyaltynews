// Execução repetida (22/12/2026 03:59Z): o worker reiniciou no meio da rodada, a chamada já paga ficou no ledger e a resposta se perdeu.
// Na rodada seguinte a mesma chave era recusada, virava "orçamento esgotado" e parava a rodada inteira. SDK falso, ledger em memória.
import { fileURLToPath } from 'node:url';
import type Anthropic from '@anthropic-ai/sdk';
import { BudgetGate, gateConfigFromPolicy, loadPolicyFile, MemoryLedgerStore, type AnthropicMessagesApi, type ModelPolicy } from '@ln/modelops';
import { describe, expect, it } from 'vitest';
import { createAnthropicTransport, REFAZER_EXECUCAO } from './editorial-factory';

const POLICY = loadPolicyFile(fileURLToPath(new URL('../../../packages/modelops/fixtures/model.policy.producao-fabrica-v1.json', import.meta.url))).policy as ModelPolicy;

function transporte() {
  let chamadas = 0;
  const msg = { id: 'm', model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: '{"relevant":true}' }], usage: { input_tokens: 10, output_tokens: 5 } } as unknown as Anthropic.Message;
  const messages: AnthropicMessagesApi = { create: async () => { chamadas++; return msg; }, stream: () => ({ finalMessage: async () => { chamadas++; return msg; } }) };
  const t = createAnthropicTransport({ deps: { messages, gate: new BudgetGate(gateConfigFromPolicy(POLICY), new MemoryLedgerStore()) }, now: () => new Date('2026-12-05T15:00:00Z') });
  const triar = (idempotencyKey: string) => t.chat({
    taskClass: 'triage', messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }], idempotencyKey, estimate: { promptTokens: 100, maxOutputTokens: 200 }, excludeProviders: [],
  } as unknown as Parameters<typeof t.chat>[0]);
  return { triar, chamadas: () => chamadas };
}

describe('transporte da Fábrica: execução repetida depois de um reinício', () => {
  it('refaz a etapa com chave nova em vez de dizer que o orçamento acabou', async () => {
    const { triar, chamadas } = transporte();
    expect(await triar('art_1:triage:0')).toMatchObject({ ok: true, text: '{"relevant":true}' });
    expect(await triar('art_1:triage:0')).toMatchObject({ ok: true, text: '{"relevant":true}' });
    expect(chamadas()).toBe(2);
  });
  it('tem limite, e ao fim dele barra só a matéria (saída vazia), nunca a rodada', async () => {
    const { triar, chamadas } = transporte();
    for (let i = 0; i <= REFAZER_EXECUCAO; i++) await triar('art_1:triage:0');
    expect(await triar('art_1:triage:0')).toMatchObject({ ok: true, text: '' });
    expect(chamadas()).toBe(REFAZER_EXECUCAO + 1);
  });
});

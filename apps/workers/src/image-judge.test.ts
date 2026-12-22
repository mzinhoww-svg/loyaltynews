// Segunda pergunta sobre a mesma foto (22/12/2026): a chave repetida era recusada pelo ledger, virava "sem veredito" e a foto já RECUSADA
// passava. SDK falso, ledger em memória.
import { fileURLToPath } from 'node:url';
import type Anthropic from '@anthropic-ai/sdk';
import { BudgetGate, gateConfigFromPolicy, loadPolicyFile, MemoryLedgerStore, type AnthropicMessagesApi, type ModelPolicy } from '@ln/modelops';
import { expect, it } from 'vitest';
import { createImageJudge } from './image-judge';

const POLICY = loadPolicyFile(fileURLToPath(new URL('../../../packages/modelops/fixtures/model.policy.producao-fabrica-v1.json', import.meta.url))).policy as ModelPolicy;

it('foto recusada continua recusada quando o juiz é consultado de novo', async () => {
  let chamadas = 0;
  const msg = { id: 'm', model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: '{"veredito":"sem_relacao","motivo":"outro aeroporto"}' }], usage: { input_tokens: 10, output_tokens: 5 } } as unknown as Anthropic.Message;
  const messages: AnthropicMessagesApi = { create: async () => { chamadas++; return msg; }, stream: () => ({ finalMessage: async () => { chamadas++; return msg; } }) };
  const juiz = createImageJudge({ deps: { messages, gate: new BudgetGate(gateConfigFromPolicy(POLICY), new MemoryLedgerStore()) }, now: () => new Date('2026-12-05T15:00:00Z'), log: () => undefined });
  const olhar = () => juiz({ url: 'https://exemplo.com/galeao.jpg', alt: null, credit: 'x' }, { articleId: 'art_1', headline: 'Sala VIP em Brasília', resumo: 'r', editoria: 'travel' });
  expect((await olhar())?.fits).toBe(false);
  expect((await olhar())?.fits).toBe(false);
  expect(chamadas).toBe(2);
});

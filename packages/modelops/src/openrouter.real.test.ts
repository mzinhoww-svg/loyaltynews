// REDE REAL (OpenRouter). Só roda com LN_TEST_OPENROUTER=1 e OPENROUTER_API_KEY (no sandbox, `proxy-injected`: o proxy injeta a chave).
// Custa centavos de centavo: duas chamadas curtas (max_tokens 60) aos modelos qualificados da política de produção.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadPolicyFile } from './policy';
import { reverifyPolicy, verifiedModelIds } from './policy-runtime';
import { RealOpenRouterClient, createOpenRouterCreditsReader } from './openrouter-client';
import { buildRequestBody, checkEvidence } from './openrouter';
import type { ModelPolicy } from './types';

const ON = process.env['LN_TEST_OPENROUTER'] === '1';
const POLICY = loadPolicyFile(fileURLToPath(new URL('../fixtures/model.policy.producao-fabrica-v1.json', import.meta.url))).policy as ModelPolicy;

describe.skipIf(!ON)('OpenRouter REAL (LN_TEST_OPENROUTER=1)', () => {
  it('a listagem pública ainda confirma preço e ZDR dos modelos qualificados', async () => {
    const r = await reverifyPolicy(POLICY, fetch, new Date());
    expect(r.problems).toEqual([]);
    expect(r.zdrVerifiedModelIds).toEqual(verifiedModelIds(POLICY).zdrVerifiedModelIds);
  }, 60_000);

  it.each(verifiedModelIds(POLICY).qualifiedModelIds)('%s responde JSON com evidência completa (data_collection=deny, zdr, max_price)', async (id) => {
    const model = POLICY.models.find((m) => m.id === id)!;
    const client = RealOpenRouterClient.fromEnv(process.env, { prices: POLICY });
    const r = await client.chat(buildRequestBody({
      openrouterId: model.binding!.openrouter_id, maxTokens: 300, zdrRequired: true,
      messages: [{ role: 'system', content: 'Responda SOMENTE com um objeto JSON.' }, { role: 'user', content: 'Devolva {"ok": true}' }],
    }));
    expect(checkEvidence(r)).toEqual([]);
    expect(r.model?.split('/')[0]).toBe(model.provider);
    expect(r.usage?.cost).toBeGreaterThan(0);
    expect(r.choices?.[0]?.message?.content ?? '').toMatch(/"ok"\s*:\s*true/);
  }, 120_000);

  it('o saldo é legível (o portão de saldo depende disto)', async () => {
    const balance = await createOpenRouterCreditsReader(process.env['OPENROUTER_API_KEY'] ?? '', fetch)();
    expect(typeof balance).toBe('number');
    console.log(`[teste real] saldo OpenRouter: US$ ${balance.toFixed(4)}`);
  }, 30_000);
});

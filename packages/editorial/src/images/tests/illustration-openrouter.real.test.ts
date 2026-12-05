import { describe, expect, it } from 'vitest';
import { BudgetGate, MemoryLedgerStore, type GateConfig } from '@ln/modelops';
import { createOpenRouterImageClient, tryGenerateArticleIllustration } from '../index';
import type { IllustrationStorage } from '../index';

/**
 * Rede REAL (OpenRouter), só com LN_TEST_OPENROUTER=1. No sandbox, o proxy injeta a chave: a chave enviada é `proxy-injected`
 * (ou OPENROUTER_API_KEY, se definida) e o Node precisa de NODE_USE_ENV_PROXY=1 para o fetch passar pelo proxy.
 * Custo esperado: ~US$ 0.014 (uma imagem do modelo padrão). Acervo em memória: nada é gravado no Blob.
 *
 * Resultado aceito: imagem real (PNG/JPEG/WebP com dimensões) OU recusa SEM COBRANÇA do provedor (ex.: 402 por falta de crédito),
 * com a reserva liberada. Qualquer outro desfecho (incerto, saída inválida, erro interno) falha o teste.
 */
const live = process.env.LN_TEST_OPENROUTER === '1';

describe.skipIf(!live)('ilustração conceitual pela OpenRouter real (LN_TEST_OPENROUTER=1)', () => {
  it('gera, cobra no ledger e guarda; ou recusa sem cobrança e libera a reserva', async () => {
    const usd = 1_000_000;
    const cfg: GateConfig = {
      capMicro: 50 * usd, providerAllocationMicro: { 'black-forest-labs': 1 * usd }, imageAllocationMicro: 1 * usd, escalationSublimitMicro: 0,
      reserveMicro: 8 * usd, reserveTaskIds: [], qualificationCapMicro: 0,
      ceilingMicro: { premium: 35 * usd, non_essential: 40 * usd, essential: 42 * usd, reserve: 50 * usd },
    };
    const gate = new BudgetGate(cfg, new MemoryLedgerStore());
    const stored: { bytes: number; mime: string }[] = [];
    const storage: IllustrationStorage = { async store(i) { stored.push({ bytes: i.bytes.length, mime: i.mime }); return { url: `https://loyaltynews.example/api/midia/real-${i.sha256.slice(0, 8)}/arquivo`, mediaId: null }; } };
    const images = createOpenRouterImageClient({ post: fetch, apiKey: process.env.OPENROUTER_API_KEY || 'proxy-injected' });

    const o = await tryGenerateArticleIllustration(
      { articleId: `real-${Date.now()}`, headline: 'Programas de fidelidade ampliam resgate de milhas em passagens', editoria: 'pontos', tipoConteudo: 'noticia' },
      { images, budget: gate, storage },
    );
    const snap = await gate.snapshot(new Date());
    console.info('[LN_TEST_OPENROUTER]', JSON.stringify(o.ok ? { ok: true, width: o.illustration.width, height: o.illustration.height, mime: o.illustration.mime, costUsd: o.illustration.costUsd, model: o.illustration.model } : o), 'ledger micro-USD:', snap.totalMicro);

    if (o.ok) {
      expect(o.illustration.width).toBeGreaterThan(0);
      expect(stored).toHaveLength(1);
      expect(snap.totalMicro).toBeGreaterThan(0);
      expect(snap.openReservations + snap.pendingReservations).toBe(0);
    } else {
      expect(o.reason).toBe('generation_failed');
      expect(o.detail).toMatch(/^no_charge: HTTP (400|401|402|403|404|422|429)/);
      expect(snap.totalMicro).toBe(0);
      expect(snap.openReservations + snap.pendingReservations).toBe(0);
      expect(stored).toHaveLength(0);
    }
  }, 120_000);
});

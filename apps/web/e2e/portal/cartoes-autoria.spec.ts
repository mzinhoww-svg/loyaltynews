import { expect, test } from '@playwright/test';

/**
 * A linha de autoria dos cartões nunca corta data nem "min de leitura" em celular estreito (achado no staging a 375 px, 28/11:
 * 6,6 px na editoria e 2,7 px na home). Cada item tem de caber inteiro na área visível do cartão.
 */
const mode = process.env.PORTAL_MODE ?? 'empty';

test.describe('cartões: autoria sem corte', () => {
  test.skip(mode !== 'mock', 'precisa de cartões (fixtures MOCK)');
  for (const largura of [360, 375, 390]) {
    for (const rota of ['/', '/editoria/mercado']) {
      test(`${rota} @${largura}: 0 px de corte`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: 812 });
        await page.goto(rota, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        const r = await page.evaluate(() => {
          const cortes: { texto: string; px: number }[] = [];
          let itens = 0;
          for (const linha of document.querySelectorAll<HTMLElement>('.ln-card__byline')) {
            if (!linha.offsetParent) continue;
            const corpo = linha.parentElement!.getBoundingClientRect();
            const caixa = linha.getBoundingClientRect();
            for (const item of linha.querySelectorAll<HTMLElement>(':scope > :not(.ln-card__author)')) {
              if (!item.offsetWidth) continue;
              itens++;
              // O texto começa depois do preenchimento do item e tem de ficar entre as bordas visíveis (linha e corpo do cartão).
              const alcance = document.createRange();
              alcance.selectNodeContents(item);
              const t = alcance.getBoundingClientRect();
              const px = Math.max(t.right - Math.min(caixa.right, corpo.right), corpo.left - t.left, item.scrollWidth - item.clientWidth);
              if (px > 0.5) cortes.push({ texto: item.textContent ?? '', px: Math.round(px * 10) / 10 });
            }
          }
          return { itens, cortes, rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        expect(r.itens, 'há data/tempo de leitura para medir').toBeGreaterThan(0);
        expect(r.cortes).toEqual([]);
        expect(r.rolagem, 'sem rolagem horizontal').toBeLessThanOrEqual(1);
      });
    }
  }
});

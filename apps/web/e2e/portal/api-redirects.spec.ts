import { expect, test } from '@playwright/test';

/**
 * P53 — redirecionamentos salvos no Studio são aplicados pelo portal.
 * O servidor MOCK (e2e/fake-api.mjs) devolve as regras em /api/publico/site/redirects, como a API pública.
 */
test.skip(process.env.PORTAL_MODE !== 'api' || Boolean(process.env.PORTAL_API_DOWN), 'somente no modo api com a API no ar');

test.describe('redirecionamentos do Studio aplicados pelo portal', () => {
  test('301 leva à página nova (o navegador chega nela)', async ({ page }) => {
    const res = await page.goto('/pagina-antiga');
    expect(res?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe('/noticia/api-ilustracao-corrigida');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('destino externo: o portal envia Location http(s) sem inventar caminho', async ({ request }) => {
    const r = await request.get('/destino-externo', { maxRedirects: 0 });
    expect(r.status()).toBe(302);
    expect(r.headers()['location']).toBe('https://exemplo.example/fora');
  });

  test('laço devolvido pela API é descartado: a página responde 404, não gira', async ({ request }) => {
    const r = await request.get('/laco', { maxRedirects: 0 });
    expect(r.status()).toBe(404);
  });

  test('ciclo entre duas regras válidas também é descartado (não redireciona nem gira)', async ({ request }) => {
    const a = await request.get('/ciclo-a', { maxRedirects: 0 });
    const b = await request.get('/ciclo-b', { maxRedirects: 0 });
    expect([a.status(), b.status()]).toEqual([404, 404]);
  });

  test('rota reservada (Studio) nunca é interceptada por redirecionamento de conteúdo', async ({ request }) => {
    const r = await request.get('/studio/antiga', { maxRedirects: 0 });
    expect(r.status()).not.toBe(301);
    expect(r.headers()['location'] ?? '').not.toBe('/noticia/api-ilustracao-corrigida');
  });
});

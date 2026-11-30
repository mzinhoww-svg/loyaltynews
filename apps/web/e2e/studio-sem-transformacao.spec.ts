import { expect, test } from '@playwright/test';
import { entrar } from './helpers';

// F-CSP-STUDIO: no servidor real (build), os documentos do Studio saem com `no-transform`, para o Cloudflare não inserir o script de
// proteção de e-mail (fora da política de conteúdo). O Cloudflare não existe aqui: o efeito na borda só se confere depois de publicado.
test('documentos do Studio, com e sem sessão, pedem à borda que não os reescreva; a página com sessão mostra o e-mail da conta', async ({ context }) => {
  const aberto = await context.request.get('/studio/entrar');
  expect(aberto.status()).toBe(200);
  expect(aberto.headers()['cache-control']).toBe('no-store, no-transform');

  await entrar(context, 'csp-borda', 'admin');
  for (const rota of ['/studio', '/studio/conta', '/studio/crm']) {
    const r = await context.request.get(rota);
    expect(r.status(), rota).toBe(200);
    expect(r.headers()['content-type'], rota).toContain('text/html');
    expect(r.headers()['cache-control'], rota).toBe('no-store, no-transform');
    // O que dispara a troca na borda: um endereço de e-mail no HTML.
    expect(await r.text(), rota).toMatch(/Sessão: <strong>[^<]*(<!-- -->)?[^<]*@/);
  }
});

test('o portal segue com a política de cache dele, sem no-transform', async ({ context }) => {
  const r = await context.request.get('/');
  expect(r.headers()['cache-control']).not.toContain('no-transform');
});

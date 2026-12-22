import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProPage, { generateMetadata } from '../../app/(portal)/pro/page';
import { resetRuntimeFlagsForTest } from '../runtime-flags';

// next/navigation: notFound lança como no Next.
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));

describe('página /pro (flag lnPro)', () => {
  afterEach(() => { vi.unstubAllEnvs(); resetRuntimeFlagsForTest(); });

  it('sem a flag: não encontrada', async () => {
    vi.stubEnv('APP_ENV', '');
    resetRuntimeFlagsForTest();
    await expect(ProPage()).rejects.toThrow(/NEXT_NOT_FOUND/);
    expect((await generateMetadata()).title).toBe('Página não encontrada');
  });

  it('com a flag (produção, DP-142): vitrine com os produtos, a faixa aberta, #interesse e as perguntas; sem preço', async () => {
    vi.stubEnv('APP_ENV', 'production');
    resetRuntimeFlagsForTest();
    const html = renderToStaticMarkup((await ProPage()) as ReactElement);
    for (const t of ['LoyaltyNews Pro', 'Tudo aberto por enquanto: use à vontade', 'Market Data Pro', 'Campanhas Pro', 'The Loyal Pro', 'Estudos', 'Fornecedores', 'Para empresas', 'Sempre aberto', 'É pago?', 'id="interesse"']) {
      expect(html, t).toContain(t);
    }
    expect(html).toContain('href="/indicadores"');
    expect(html).toContain('href="/campanhas/pro"'); // Campanhas Pro (PR 243)
    expect(html).not.toMatch(/R\$|pre[çc]o/i);
    const meta = await generateMetadata();
    expect(meta.title).toEqual({ absolute: 'LoyaltyNews Pro | Loyalty News' });
    expect(meta.alternates?.canonical).toBe('/pro');
  });
});

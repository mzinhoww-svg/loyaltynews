import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { estudosNoAr } from '@/conteudo';
import { SiteFooter } from '../app/(portal)/_components/SiteFooter';
import ImprensaPage from '../app/(portal)/imprensa/page';
import sitemap from '../app/(portal)/sitemap';

const html = () => renderToStaticMarkup(ImprensaPage() as ReactElement);

describe('página de imprensa', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

  it('traz os cinco estudos de pauta, a regra do link e um só e-mail', () => {
    vi.useFakeTimers({ now: new Date('2026-12-25T15:00:00Z'), toFake: ['Date'] });
    const p = html();
    const ligados = [...p.matchAll(/href="\/estudos\/([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(ligados).toHaveLength(5);
    for (const s of ligados) expect(estudosNoAr().map((e) => e.slug)).toContain(s);
    expect(p).toContain('link para a página do estudo');
    expect([...p.matchAll(/mailto:([^"]+)/g)].map((m) => m[1])).toEqual(['contato@loyaltynews.com.br']);
  });

  it('antes de os estudos saírem, a página não aponta para nenhum', () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T15:00:00Z'), toFake: ['Date'] });
    expect(html()).not.toMatch(/href="\/estudos\//);
  });

  it('todo arquivo de logotipo oferecido existe', () => {
    const arquivos = [...html().matchAll(/href="(\/brand\/[^"]+)"/g)].map((m) => m[1]!);
    expect(arquivos).toHaveLength(4);
    for (const a of arquivos) expect(existsSync(fileURLToPath(new URL(`../public${a}`, import.meta.url))), a).toBe(true);
  });

  it('está no rodapé e no mapa do site', async () => {
    expect(renderToStaticMarkup((await SiteFooter()) as ReactElement)).toContain('href="/imprensa"');
    vi.stubEnv('APP_ENV', 'production');
    expect((await sitemap()).some((e) => e.url.endsWith('/imprensa'))).toBe(true);
  });
});

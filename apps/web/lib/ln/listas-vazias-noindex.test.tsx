import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROBOTS_LISTA_VAZIA, robotsDaLista, temPublicado } from '../../app/(portal)/_lib/lista-vazia';
import { resetRuntimeFlagsForTest } from '../runtime-flags';

// /webinars, /pro/estudos e /pro/fornecedores: vazias = noindex, fora do sitemap e sem atalho na vitrine /pro; 1 item publicado = tudo volta.
const estado = vi.hoisted(() => ({ webinars: 0 as number | null, estudos: 0 as number | null, fornecedores: 0 as number | null }));
const lista = (n: number | null) => (n === null ? null : Array.from({ length: n }, (_, i) => ({ slug: `item-${i + 1}` })));

vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));
vi.mock('../../app/(portal)/webinars/_components/dados', async (orig) => ({
  ...(await orig<object>()),
  webinarsLigados: () => true,
  lerWebinars: async () => (estado.webinars === null ? null : { proximos: lista(estado.webinars), gravados: [] }),
  totalWebinarsPublicos: async () => estado.webinars,
}));
vi.mock('../../app/(portal)/pro/estudos/_lib/dados', async (orig) => ({
  ...(await orig<object>()),
  estudosLigados: () => true,
  lerEstudos: async () => lista(estado.estudos),
}));
vi.mock('../../app/(portal)/pro/fornecedores/_dados', async (orig) => ({
  ...(await orig<object>()),
  fornecedoresLigados: () => true,
  lerFornecedores: async () => lista(estado.fornecedores),
}));

const { generateMetadata: metaWebinars } = await import('../../app/(portal)/webinars/page');
const { generateMetadata: metaEstudos } = await import('../../app/(portal)/pro/estudos/page');
const { generateMetadata: metaFornecedores } = await import('../../app/(portal)/pro/fornecedores/page');
const { default: ProPage } = await import('../../app/(portal)/pro/page');
const { default: sitemap } = await import('../../app/(portal)/sitemap');

const semFiltro = { searchParams: Promise.resolve({}) };
const LISTAS = ['/webinars', '/pro/estudos', '/pro/fornecedores'];

describe('regra: lista pública vazia fica fora do índice', () => {
  it('vazia ou leitura falhou = noindex, follow; 1 item = sem robots próprio (herda o do layout)', () => {
    expect(temPublicado(0)).toBe(false);
    expect(temPublicado(null)).toBe(false);
    expect(temPublicado(undefined)).toBe(false);
    expect(temPublicado(1)).toBe(true);
    expect(robotsDaLista(0)).toEqual({ robots: { index: false, follow: true } });
    expect(robotsDaLista(null)).toEqual({ robots: ROBOTS_LISTA_VAZIA });
    expect(robotsDaLista(1)).toEqual({});
  });
});

describe('/webinars, /pro/estudos e /pro/fornecedores', () => {
  beforeEach(() => { estado.webinars = 0; estado.estudos = 0; estado.fornecedores = 0; });
  afterEach(() => { vi.unstubAllEnvs(); resetRuntimeFlagsForTest(); });

  it('sem item publicado: as três respondem noindex, follow', async () => {
    expect((await metaWebinars()).robots).toEqual(ROBOTS_LISTA_VAZIA);
    expect((await metaEstudos()).robots).toEqual(ROBOTS_LISTA_VAZIA);
    expect((await metaFornecedores(semFiltro)).robots).toEqual(ROBOTS_LISTA_VAZIA);
  });

  it('leitura falhou: também noindex', async () => {
    estado.webinars = null; estado.estudos = null; estado.fornecedores = null;
    expect((await metaWebinars()).robots).toEqual(ROBOTS_LISTA_VAZIA);
    expect((await metaEstudos()).robots).toEqual(ROBOTS_LISTA_VAZIA);
    expect((await metaFornecedores(semFiltro)).robots).toEqual(ROBOTS_LISTA_VAZIA);
  });

  it('com 1 item publicado: indexáveis (sem robots próprio) e com canonical', async () => {
    estado.webinars = 1; estado.estudos = 1; estado.fornecedores = 1;
    const metas = [await metaWebinars(), await metaEstudos(), await metaFornecedores(semFiltro)];
    for (const [i, m] of metas.entries()) {
      expect(m.robots, LISTAS[i]).toBeUndefined();
      expect(m.alternates?.canonical, LISTAS[i]).toBe(LISTAS[i]);
    }
  });

  it('fornecedores filtrados por solução continuam noindex mesmo com itens', async () => {
    estado.fornecedores = 3;
    expect((await metaFornecedores({ searchParams: Promise.resolve({ solucao: 'cashback' }) })).robots).toEqual(ROBOTS_LISTA_VAZIA);
  });

  it('sitemap (produção): vazias ficam fora; com 1 item publicado entram', async () => {
    vi.stubEnv('APP_ENV', 'production');
    resetRuntimeFlagsForTest();
    const urls = async () => (await sitemap()).map((e) => new URL(e.url).pathname);
    const vazio = await urls();
    expect(vazio, 'controle: o sitemap tem a vitrine /pro').toContain('/pro');
    for (const p of LISTAS) expect(vazio, p).not.toContain(p);
    estado.webinars = 1; estado.estudos = 1; estado.fornecedores = 1;
    const cheio = await urls();
    for (const p of LISTAS) expect(cheio, p).toContain(p);
  });

  it('vitrine /pro: sem estudo/fornecedor publicado, os cartões ficam "Em breve" sem link; com 1 item, o link volta', async () => {
    vi.stubEnv('APP_ENV', 'production');
    resetRuntimeFlagsForTest();
    const vazio = renderToStaticMarkup((await ProPage()) as ReactElement);
    expect(vazio).not.toContain('href="/pro/estudos"');
    expect(vazio).not.toContain('href="/pro/fornecedores"');
    expect(vazio).toContain('Estudos');
    expect(vazio).toContain('Fornecedores');
    estado.estudos = 1; estado.fornecedores = 1;
    const cheio = renderToStaticMarkup((await ProPage()) as ReactElement);
    expect(cheio).toContain('href="/pro/estudos"');
    expect(cheio).toContain('href="/pro/fornecedores"');
  });
});

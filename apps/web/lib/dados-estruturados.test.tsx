import type { ReactNode } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { autorLd } from '../app/(portal)/_lib/seo';

vi.mock('next/navigation', async (orig) => ({ ...(await orig<object>()), notFound: () => { throw new Error('NEXT_NOT_FOUND'); }, usePathname: () => '/', useRouter: () => ({ push: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock('../app/(portal)/_lib/source', async () => { const { mockSource } = await import('../app/(portal)/_lib/fixtures/portal.mock'); return { getSource: () => mockSource }; });
const estado = vi.hoisted(() => ({ par: null as unknown, historico: true }));
vi.mock('@/lib/campanhas-publicas', async (orig) => ({ ...(await orig<object>()), campanhasPublicasAtivas: () => true, marketDataAtivo: () => true }));
vi.mock('../app/(portal)/_lib/campanhas', async (orig) => ({ ...(await orig<object>()), lerPar: async () => estado.par, lerCampanhas: async () => null, lerMilheiro: async () => null, lerCartoes: async () => null }));
vi.mock('../app/(portal)/_lib/executivos', async (orig) => ({ ...(await orig<object>()), lerExecutivos: async () => ({ items: [{ id: 'x1', nome: 'Pessoa Exemplo', empresa: 'Empresa Exemplo', cargo: 'Diretora', segmento: 'Bancos', foto: null }], total: 1 }) }));
vi.mock('../app/(portal)/indicadores/_proposta/ativa', async (orig) => ({ ...(await orig<object>()), propostaDe: () => 'c' }));
vi.mock('@/lib/ln/acesso-premium', async (orig) => {
  const real = await orig<typeof import('./ln/acesso-premium')>();
  return { ...real, acessoPremium: (r: Parameters<typeof real.acessoPremium>[0], ...x: []) => ({ ...real.acessoPremium(r, ...x), liberado: estado.historico }) };
});

type Ld = { '@type': string; name: string; url: string; mainEntity?: { itemListElement: { url: string; name: string }[] }; itemListElement: { name: string }[]; isBasedOn?: string[]; temporalCoverage?: string; author?: object };
async function abrir(pagina: (p: never) => unknown, params: object = {}, searchParams: object = {}) {
  const el = await pagina({ params: Promise.resolve(params), searchParams: Promise.resolve(searchParams) } as never);
  const s = await renderToReadableStream(el as ReactNode);
  await s.allReady;
  const html = await new Response(s).text();
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]!) as Ld | Ld[]);
  const visivel = html.replace(/<script[\s\S]*?<\/script>/g, '');
  return { ld, visivel, tipos: ld.map((o) => o['@type']), h1: /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(visivel)?.[1]?.replace(/<[^>]+>/g, '') };
}
const limpar = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

afterEach(() => { estado.historico = true; });

describe('listas: CollectionPage com os itens que a página mostra', () => {
  it.each([
    ['/noticias', () => import('../app/(portal)/noticias/page')],
    ['/analises', () => import('../app/(portal)/analises/page')],
    ['/agenda', () => import('../app/(portal)/agenda/page')],
    ['/em-alta', () => import('../app/(portal)/em-alta/page')],
  ])('%s', async (rota, modulo) => {
    const p = await abrir((await modulo()).default as never);
    expect(p.tipos).toEqual(['CollectionPage', 'BreadcrumbList']);
    expect(p.ld[0]!.name).toBe(limpar(p.h1!));
    expect(new URL(p.ld[0]!.url).pathname).toBe(rota);
    const itens = p.ld[0]!.mainEntity!.itemListElement;
    expect(itens.length).toBeGreaterThan(0);
    const texto = limpar(p.visivel);
    for (const i of itens) { expect(texto).toContain(`href="${new URL(i.url).pathname}"`); expect(texto).toContain(i.name); }
  });

  it('editoria: uma marcação de cada tipo', async () => {
    const p = await abrir((await import('../app/(portal)/editoria/[slug]/page')).default as never, { slug: 'bancos' });
    expect(p.tipos).toEqual(['CollectionPage', 'BreadcrumbList']);
  });

  it('executivos: sem itens, nenhuma pessoa na marcação', async () => {
    const p = await abrir((await import('../app/(portal)/executivos/page')).default as never);
    expect(p.visivel).toContain('Pessoa Exemplo');
    expect(p.tipos).toEqual(['CollectionPage', 'BreadcrumbList']);
    expect(JSON.stringify(p.ld)).not.toContain('Pessoa Exemplo');
  });
});

describe('institucionais e Market Data', () => {
  it.each([['sobre', 'AboutPage'], ['contato', 'ContactPage'], ['correcoes', 'WebPage']])('/%s é %s', async (doc, tipo) => {
    const p = await abrir((await import('../app/(portal)/[doc]/page')).default as never, { doc });
    expect(p.tipos).toEqual([tipo, 'BreadcrumbList']);
    expect(p.ld[0]!.name).toBe(limpar(p.h1!));
  });
  it.each([
    ['transferencias', 'CollectionPage', () => import('../app/(portal)/indicadores/transferencias/page')],
    ['milheiro', 'WebPage', () => import('../app/(portal)/indicadores/milheiro/page')],
    ['cartoes', 'WebPage', () => import('../app/(portal)/indicadores/cartoes/page')],
    ['metodologia', 'WebPage', () => import('../app/(portal)/indicadores/metodologia/page')],
  ])('/indicadores/%s', async (_r, tipo, modulo) => {
    const p = await abrir((await modulo()).default as never);
    expect(p.tipos).toEqual([tipo, 'BreadcrumbList']);
    expect(p.ld[0]!.name).toBe(limpar(p.h1!));
  });
});

describe('par: Dataset só com a série à vista', () => {
  const campanha = (vistaEm: string, link: string) => ({ vistaEm, bonus: 80, ate: null, situacao: 'encerrada', nota: null, todosOsParceiros: false, relampago: false, confirmadaPeloPrograma: false, link });
  const par = (campanhas: object[]) => ({ chave: 'transfer_bonus|livelo|smiles', slug: 'livelo-smiles', rotulo: 'Transferência: Livelo → Smiles', campanhas, resumo: null, proprias: 3 });
  const abrirPar = async () => abrir((await import('../app/(portal)/indicadores/transferencias/[par]/page')).default as never, { par: 'livelo-smiles' });

  it('período e fontes são os da tabela', async () => {
    estado.par = par([campanha('2026-12-01T01:00:00Z', 'https://a.test/1'), campanha('2026-03-05T12:00:00Z', 'https://b.test/2')]);
    const p = await abrirPar();
    const d = p.ld.find((o) => o['@type'] === 'Dataset')!;
    expect(d.temporalCoverage).toBe('2026-03-05/2026-11-30');
    expect(d.isBasedOn).toEqual(['https://a.test/1', 'https://b.test/2']);
    for (const f of d.isBasedOn!) expect(p.visivel).toContain(`href="${f}"`);
  });
  it('sem campanha ou com a tabela fechada: sem Dataset', async () => {
    estado.par = par([]);
    expect((await abrirPar()).tipos).toEqual(['BreadcrumbList']);
    estado.par = par([campanha('2026-12-01T12:00:00Z', 'https://a.test/1')]);
    estado.historico = false;
    expect((await abrirPar()).tipos).toEqual(['BreadcrumbList']);
  });
});

it('autor: a assinatura da redação aponta para a página que a explica; outra assinatura não', () => {
  expect(autorLd('Redação Loyalty News')).toEqual({ '@type': 'Organization', name: 'Redação Loyalty News', url: expect.stringMatching(/\/sobre$/) });
  expect(autorLd('Outra')).toEqual({ '@type': 'Organization', name: 'Outra' });
});

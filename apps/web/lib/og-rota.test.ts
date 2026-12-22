import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DadosOg } from './og-pagina';
import { versaoOg } from './og-pagina';
import { FilaDeOgCheia, MAX_FILA, MAX_GUARDADAS, MAX_SIMULTANEAS, comVaga, umaPorChave } from './og-render';

const getArticle = vi.fn();
const getEvent = vi.fn();
vi.mock('../app/(portal)/_lib/source', async (o) => ({ ...(await o<object>()), getSource: () => ({ getArticle, getEvent, getRelated: async () => [], getSiteConfig: async () => ({ seo: { ogImage: 'https://cdn.example/geral.png' } }) }) }));
const ler = vi.hoisted(() => vi.fn());
const lista = vi.hoisted(() => vi.fn());
vi.mock('../app/(portal)/_lib/campanhas-ln', async (o) => ({ ...(await o<object>()), campanhasLigadas: () => true, lerDetalheCampanha: ler, lerListaCampanhas: lista }));
vi.mock('../app/(portal)/_lib/programas', async (o) => ({ ...(await o<object>()), lerDetalhePrograma: ler }));
vi.mock('../app/(portal)/_lib/campanhas', async (o) => ({ ...(await o<object>()), lerPar: ler, lerCampanhas: async () => ({ pares: [] }) }));
vi.mock('../app/(portal)/_lib/programa-indicador', () => ({ lerProgramaIndicador: ler }));
vi.mock('@/lib/campanhas-publicas', async (o) => ({ ...(await o<object>()), campanhasPublicasAtivas: () => true }));

import { GET } from '../app/og/[tipo]/[slug]/route';
import { GET as daNoticia } from '../app/og/noticia/[slug]/route';
import { ogDoEvento } from '../app/(portal)/_lib/og-dados';
import * as campanha from '../app/(portal)/campanhas/[slug]/page';
import * as evento from '../app/(portal)/agenda/[slug]/page';
import * as par from '../app/(portal)/indicadores/transferencias/[par]/page';
import * as programa from '../app/(portal)/programas/[slug]/page';
import * as indicador from '../app/(portal)/indicadores/programas/[programa]/page';
import Materia from '../app/(portal)/noticia/[slug]/page';

const pedir = (tipo: string, slug = 'a', v = '') => GET(new Request(`https://x.test/og/${tipo}/${slug}${v}`), { params: Promise.resolve({ tipo, slug }) });
const EVENTO = { slug: 'feira', title: 'Feira de Fidelização', startsAt: '2099-03-12', dateOnly: true, city: 'São Paulo', status: 'validado' as const };

beforeEach(() => { ler.mockReset(); lista.mockReset().mockResolvedValue({ campanhas: [] }); getArticle.mockReset(); getEvent.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => undefined); });

describe('/og/[tipo]/[slug]', () => {
  const prog = { id: 'smiles', nome: 'Smiles', slug: 'smiles' };
  it.each<[string, object]>([
    ['campanha', { campanha: { titulo: 'Clube Smiles', tipoRotulo: 'Clube', bonus: 80, inicio: '2026-12-16T12:00:00Z', fim: null, status: 'encerrada', patrocinador: null, slug: 'a' }, historico: [] }],
    ['par', { chave: 'transfer_bonus|livelo|smiles', slug: 'livelo-smiles', rotulo: '', campanhas: [], resumo: null }],
    ['programa', { programa: { slug: 'a', nome: 'Smiles', tipo: 'aerea', empresa: 'Gol', parceiros: [prog] } }],
    ['indicador', { nome: 'Smiles', d: { atualizadoEm: '2026-12-22T12:00:00Z' }, comoOrigem: [], comoDestino: [] }],
  ])('%s: PNG de 1200×630', async (tipo, dado) => {
    ler.mockResolvedValue(dado);
    const r = await pedir(tipo);
    expect([r.status, r.headers.get('content-type')]).toEqual([200, 'image/png']);
    const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    expect([m.format, m.width, m.height]).toEqual(['png', 1200, 630]);
  });

  it('cada página aponta para a própria imagem, na versão que a rota entrega, no Open Graph e no Twitter', async () => {
    const p = Promise.resolve({ slug: 'a', par: 'a', programa: 'smiles' });
    const casos: [string, () => Promise<unknown>, object | null][] = [
      ['campanha', () => campanha.generateMetadata({ params: p }), { campanha: { slug: 'a', titulo: 'Clube Smiles', tipoRotulo: 'Clube', bonus: 80, inicio: '2026-12-16T12:00:00Z', fim: null, status: 'ativa', patrocinador: null }, historico: [] }],
      ['par', () => par.generateMetadata({ params: p }), { chave: 'transfer_bonus|livelo|smiles', slug: 'livelo-smiles', rotulo: '', campanhas: [], resumo: null }],
      ['programa', () => programa.generateMetadata({ params: p }), { programa: { slug: 'a', nome: 'Smiles', tipo: 'aerea', empresa: null, parceiros: [] } }],
      ['indicador', () => indicador.generateMetadata({ params: p }), { nome: 'Smiles', d: { atualizadoEm: '2026-12-22T12:00:00Z' }, comoOrigem: [], comoDestino: [] }],
      ['evento', () => evento.generateMetadata({ params: p }), null],
    ];
    getEvent.mockResolvedValue({ event: EVENTO });
    for (const [tipo, metadados, dado] of casos) {
      ler.mockResolvedValue(dado);
      const m = (await metadados()) as { openGraph: { images: { url: string }[] }; twitter: { images: (string | { url: string })[] } };
      const url = m.openGraph.images[0]!.url;
      expect(url, tipo).toMatch(new RegExp(`^/og/${tipo}/[^?]+\\?v=[0-9a-f]{8}$`));
      const tw = m.twitter.images[0]!;
      expect(typeof tw === 'string' ? tw : tw.url, tipo).toBe(url);
      expect((await pedir(tipo, 'a', url.slice(url.indexOf('?')))).headers.get('cache-control'), tipo).toContain('max-age=86400');
    }
  });

  it('evento: um dia de cache só com a versão atual no endereço', async () => {
    getEvent.mockResolvedValue({ event: EVENTO });
    const v = versaoOg(ogDoEvento(EVENTO) as DadosOg);
    expect((await pedir('evento', 'feira', `?v=${v}`)).headers.get('cache-control')).toBe('public, max-age=86400, s-maxage=86400');
    for (const q of ['', '?v=velha']) expect((await pedir('evento', 'feira', q)).headers.get('cache-control')).toBe('public, max-age=300, s-maxage=300');
  });

  it('tipo fora da lista ou endereço inexistente: 404 sem cache', async () => {
    ler.mockResolvedValue(null);
    getEvent.mockResolvedValue({ event: null });
    for (const [t, s] of [['materia', 'a'], ['__proto__', 'a'], ['campanha', 'nada'], ['evento', 'nada'], ['par', '%E0%A4%A']] as const) {
      const r = await pedir(t, s);
      expect([r.status, r.headers.get('cache-control')], t).toEqual([404, 'no-store']);
    }
  });

  it('falha na leitura ou no desenho leva à imagem padrão', async () => {
    getEvent.mockResolvedValue({ event: null, unavailable: true });
    const falhas = [await pedir('evento')];
    ler.mockRejectedValue(new Error('banco'));
    falhas.push(await pedir('campanha'));
    ler.mockResolvedValue({ programa: { nome: 'palavra '.repeat(200), tipo: 'banco', empresa: null, parceiros: [] } });
    falhas.push(await pedir('programa'));
    for (const r of falhas) expect([r.status, r.headers.get('location'), r.headers.get('cache-control')]).toEqual([302, '/og/padrao.png', 'public, max-age=60']);
  });

  it('banco fora do ar não vira 404: a lista falhou ou ainda traz a campanha', async () => {
    ler.mockResolvedValue(null);
    lista.mockResolvedValueOnce(null).mockResolvedValueOnce({ campanhas: [{ slug: 'a' }] });
    for (let i = 0; i < 2; i++) expect((await pedir('campanha')).headers.get('location')).toBe('/og/padrao.png');
    expect((await pedir('campanha')).status).toBe(404);
  });

  it('fila cheia: imagem padrão, sem guardar', async () => {
    const soltar: (() => void)[] = [];
    const presos = Array.from({ length: MAX_SIMULTANEAS + MAX_FILA }, () => comVaga(() => new Promise<void>((r) => { soltar.push(r); })));
    getEvent.mockResolvedValue({ event: { ...EVENTO, title: 'Outra feira' } });
    getArticle.mockResolvedValue({ article: { slug: 'm', title: 'Matéria', editoriaSlug: 'mercado', authorLabel: 'Redação' } });
    for (const r of [await pedir('evento'), await daNoticia(new Request('https://x.test'), { params: Promise.resolve({ slug: 'm' }) })]) expect([r.status, r.headers.get('cache-control')]).toEqual([302, 'no-store']);
    while (soltar.length) { soltar.shift()!(); await new Promise((r) => setTimeout(r)); }
    await Promise.all(presos);
    expect((await pedir('evento')).status).toBe(200);
  });
});

it('/og/noticia segue com o próprio card', async () => {
  getArticle.mockResolvedValue({ article: { slug: 'm', title: 'Matéria', editoriaSlug: 'mercado', authorLabel: 'Redação', publishedAt: '2026-12-01T12:00:00Z' } });
  const r = await daNoticia(new Request('https://x.test'), { params: Promise.resolve({ slug: 'm' }) });
  expect([r.status, r.headers.get('content-type'), r.headers.get('cache-control')]).toEqual([200, 'image/png', 'public, s-maxage=300, stale-while-revalidate=60']);
  expect((await sharp(Buffer.from(await r.arrayBuffer())).metadata()).width).toBe(1200);
});

it('/og/noticia: letra fora da fonte não vai buscar outra na rede', async () => {
  const rede = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => undefined));
  getArticle.mockResolvedValue({ article: { slug: 'm', title: 'Rota GRU → LIS com CO₂ 🎉', editoriaSlug: 'mercado', authorLabel: 'Redação', publishedAt: '2026-12-01T12:00:00Z' } });
  expect((await daNoticia(new Request('https://x.test'), { params: Promise.resolve({ slug: 'm' }) })).status).toBe(200);
  expect(rede).not.toHaveBeenCalled();
  rede.mockRestore();
});

describe('limite de desenhos', () => {
  it('no máximo 2 ao mesmo tempo; o excesso é recusado e a falha devolve a vaga', async () => {
    let agora = 0; let pico = 0;
    const um = (i: number) => comVaga(async () => { pico = Math.max(pico, ++agora); await new Promise((r) => setTimeout(r, 2)); agora--; if (i % 2) throw new Error('x'); });
    const r = await Promise.allSettled(Array.from({ length: 15 }, (_, i) => um(i)));
    expect(pico).toBe(MAX_SIMULTANEAS);
    expect(r.filter((x) => x.status === 'rejected' && x.reason instanceof FilaDeOgCheia)).toHaveLength(15 - MAX_SIMULTANEAS - MAX_FILA);
    await expect(comVaga(async () => 1)).resolves.toBe(1);
  });
  it('pedido igual desenha uma vez, falha não fica guardada e a mais antiga sai', async () => {
    const png = new ArrayBuffer(1);
    const desenhar = vi.fn(async () => png);
    await Promise.all([umaPorChave('k', desenhar), umaPorChave('k', desenhar)]);
    await umaPorChave('k', desenhar);
    expect(desenhar).toHaveBeenCalledTimes(1);
    await expect(umaPorChave('f', async () => { throw new Error('x'); })).rejects.toThrow('x');
    await expect(umaPorChave('f', desenhar)).resolves.toBe(png);
    for (let i = 0; i < MAX_GUARDADAS; i++) await umaPorChave(`n${i}`, desenhar);
    desenhar.mockClear();
    await umaPorChave('k', desenhar);
    expect(desenhar).toHaveBeenCalledTimes(1);
  });
});

it('matéria: a foto principal carrega com prioridade e já reserva o espaço', async () => {
  const image = { src: 'https://cdn.example/f.jpg', alt: 'Foto', credit: 'x' };
  getArticle.mockResolvedValue({ article: { slug: 'm', title: 'Matéria', summary: '', editoriaSlug: 'mercado', authorLabel: 'Redação', publishedAt: '2026-12-01T12:00:00Z', body: [], tags: [], corrections: [], sources: [], image } });
  const fotos: Record<string, unknown>[] = [];
  const andar = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(andar);
    const e = n as { type?: unknown; props?: Record<string, unknown> } | null;
    if (!e?.props) return;
    if (e.type === 'img') fotos.push(e.props);
    andar(e.props.children);
  };
  andar(await Materia({ params: Promise.resolve({ slug: 'm' }) }));
  expect(fotos).toHaveLength(1);
  expect(fotos[0]).toMatchObject({ src: image.src, fetchPriority: 'high', width: 1200, height: 675 });
  expect(fotos[0]).not.toHaveProperty('loading');
});

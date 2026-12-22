import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Metadata } from 'next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { esquecerCache } from '../cache-leitura';
import { resetRuntimeFlagsForTest } from '../runtime-flags';

// R7: datas do sitemap vindas do dado, executivos fora da parte guardada e nenhum endereço que a própria página tire do índice.
const pessoa = (id: string, o: object = {}) => ({ id, nome: `Pessoa ${id}`, cargo: 'Diretora', empresa: 'Programa X', perfil: `https://www.linkedin.com/in/${id}`, resumo: null, ...o });
const inicial = () => ({
  materias: [
    { slug: 'antiga', title: 'Matéria antiga', summary: 'Resumo.', editoriaSlug: 'mercado', contentType: 'analise', publishedAt: '2026-12-01T12:00:00Z', tags: [], body: [] },
    { slug: 'nova', title: 'Matéria nova', summary: 'Resumo.', editoriaSlug: 'bancos', contentType: 'noticia', publishedAt: '2026-12-20T12:00:00Z', tags: [], body: [] },
  ],
  eventos: [
    { slug: 'feira-2027-aaaa1111', title: 'Feira 2027', startsAt: '2027-03-01', dateOnly: true, status: 'validado', updatedAt: '2026-12-07T10:00:00Z' },
    { slug: 'sem-data-2027-bbbb2222', title: 'Encontro 2027', startsAt: '2027-04-01', dateOnly: true, status: 'validado' },
  ],
  executivos: [pessoa('completa'), pessoa('sem-cargo', { cargo: null })] as object[] | 'erro',
  milheiro: { atualizadoEm: '2026-12-22T01:10:00Z', programas: [{}] as object[] },
  cartoes: { atualizadoEm: '2026-12-22T01:10:00Z', cartoes: [{ conferidoEm: '2026-12-10T00:00:00Z' }] as object[] },
  redirecionamentos: [] as object[],
  rankingFora: false, formatosFora: false, empresasFora: false, leituras: 0,
});
const estado = vi.hoisted(() => ({}) as ReturnType<typeof inicial>);

const par = (o: string, d: string, vistaEm: string | null, proprias = 5) => ({
  slug: `${o}-${d}`, chave: `transfer_bonus|${o}|${d}`, rotulo: `Transferência: ${o} → ${d}`, proprias, resumo: null, campanhas: [],
  origem: { id: o, nome: o }, destino: { id: d, nome: d }, ultima: vistaEm ? { bonus: 80, vistaEm } : null,
});
const PARES = [par('livelo', 'smiles', '2026-12-18T00:00:00Z'), par('esfera', 'smiles', '2026-12-05T00:00:00Z'), par('esfera', 'azul', null), par('caixa', 'azul', '2026-12-01T00:00:00Z', 1)];
const campanha = (slug: string, o: object) => ({ slug, chave: `c-${slug}`, titulo: `Campanha ${slug}`, inicio: '2026-12-10T00:00:00Z', fim: null, bonus: null, tipoRotulo: 'Transferência', patrocinador: null, status: 'ativa', verificadaEm: null, vistaEm: '2026-12-10T00:00:00Z', ...o });
const CAMPANHAS = [campanha('verificada', { verificadaEm: '2026-12-15T00:00:00Z' }), campanha('futura', { status: 'proxima', vistaEm: '2099-01-01T00:00:00Z' })];
const PROGRAMAS = [{ slug: 'smiles', nome: 'Smiles', verificadoEm: '2026-12-12T00:00:00Z', parceiros: [] }];
const FONTE = { name: 'Fonte', url: 'https://fonte.example', retrievedAt: '2026-12-01T00:00:00Z' };
const CARGO = { title: 'Diretora', company: { id: 'e1', name: 'Empresa' }, validFrom: '2026-01-01', validTo: null, validatedAt: '2026-12-02T00:00:00Z', source: FONTE };
const MOVE = { id: 'm1', kind: 'appointment', basis: 'announcement', person: { id: 'p1', name: 'Pessoa' }, effectiveDate: null, observedOn: '2026-12-04', before: null, after: CARGO };

vi.mock('../../app/(portal)/_lib/source', async () => {
  const { emptySource } = await vi.importActual<typeof import('../../app/(portal)/_lib/empty-source')>('../../app/(portal)/_lib/empty-source');
  return {
    isMockSource: () => false,
    getSource: () => ({
      ...emptySource, kind: 'api',
      getLatest: async ({ contentType }: { contentType?: string } = {}) => {
        if (contentType && estado.formatosFora) return { items: [], total: 0, page: 1, pageSize: 1, unavailable: true };
        if (!contentType) estado.leituras++;
        const items = estado.materias.filter((m) => !contentType || m.contentType === contentType);
        return { items, total: items.length, page: 1, pageSize: 100 };
      },
      getTrending: async (_: string, o?: { exigir?: boolean }) => {
        if (estado.rankingFora && o?.exigir) throw new Error('fora');
        return estado.rankingFora ? [] : estado.materias;
      },
      getArticle: async (slug: string) => ({ article: estado.materias.find((m) => m.slug === slug) ?? null }),
      listEvents: async () => ({ items: estado.eventos }),
      getEvent: async (slug: string) => ({ event: estado.eventos.find((e) => e.slug === slug) ?? null }),
      getCompanyDirectory: async () => (estado.empresasFora ? { status: 'unavailable' } : { status: 'ok', total: 1, kinds: [], offset: 0, limit: 100, items: [{ id: 'e1', name: 'Empresa', kind: 'company', validatedAt: '2026-12-03T00:00:00Z' }] }),
      getCompany: async (id: string) => ({ status: 'ok', company: { id, name: 'Empresa', legalName: 'Empresa SA', kind: 'company', source: FONTE, relations: [], peopleAvailable: true } }),
      getPeopleDirectory: async () => ({ status: 'ok', available: true, total: 1, items: [{ id: 'p1', name: 'Pessoa', roles: [CARGO] }] }),
      getPerson: async (id: string) => ({ status: 'ok', person: { id, name: 'Pessoa', profileUrl: null, source: FONTE, currentRoles: [CARGO], history: [], moves: [] } }),
      getMovesFeed: async () => ({ status: 'ok', available: true, total: 1, items: [MOVE] }),
      getMove: async () => ({ status: 'ok', move: MOVE }),
    }),
  };
});
vi.mock('@/lib/intelligence-diretorio', () => ({ diretorioIntelligenceAtivo: () => diretorio.ligado, executivosPublicosAtivos: () => true }));
const diretorio = vi.hoisted(() => ({ ligado: false }));
vi.mock('@/lib/campanhas-publicas', async (o) => ({ ...(await o<object>()), marketDataAtivo: () => true, campanhasPublicasAtivas: () => true }));
vi.mock('@/lib/portal-formularios', () => ({ formulariosAtivos: () => true, theLoyalInscricaoAberta: () => true }));
vi.mock('../../app/(portal)/_lib/campanhas', async (o) => ({
  ...(await o<object>()),
  lerCampanhas: async () => ({ atualizadoEm: '2026-12-22T01:00:00Z', pares: PARES, mapa: { mes: '2026-12', ligacoes: [] }, indice: null }),
  lerPar: async (slug: string) => PARES.find((p) => p.slug === slug) ?? null,
  lerMilheiro: async () => estado.milheiro,
  lerCartoes: async () => estado.cartoes,
}));
vi.mock('../../app/(portal)/_lib/programas', async (o) => ({
  ...(await o<object>()), programasLigados: () => true,
  lerListaProgramas: async () => ({ programas: PROGRAMAS, atualizadoEm: null, mudaram30d: 0 }),
  lerDetalhePrograma: async (slug: string) => ({ programa: PROGRAMAS.find((p) => p.slug === slug) }),
}));
vi.mock('../../app/(portal)/_lib/campanhas-ln', async (o) => ({
  ...(await o<object>()), campanhasLigadas: () => true, campanhasDeExemplo: () => false,
  lerListaCampanhas: async () => ({ campanhas: CAMPANHAS }),
  lerDetalheCampanha: async (slug: string) => ({ campanha: CAMPANHAS.find((c) => c.slug === slug), historico: [] }),
}));
vi.mock('../../app/(portal)/webinars/_components/dados', async (o) => ({ ...(await o<object>()), webinarsLigados: () => true, totalWebinarsPublicos: async () => 1 }));
vi.mock('../../app/(portal)/pro/estudos/_lib/dados', async (o) => ({ ...(await o<object>()), estudosLigados: () => true, lerEstudos: async () => [{ slug: 'e', publicadoEm: '2026-12-09T00:00:00Z' }] }));
vi.mock('../../app/(portal)/pro/fornecedores/_dados', async (o) => ({ ...(await o<object>()), fornecedoresLigados: () => true, lerFornecedores: async () => [{ slug: 'f' }] }));
vi.mock('@/app/api/publico/executivos/route', () => ({
  GET: async () => (estado.executivos === 'erro' ? new Response(null, { status: 500 }) : Response.json({ data: { items: estado.executivos, total: estado.executivos.length } })),
}));
vi.mock('@/app/api/publico/executivos/[id]/route', () => ({
  GET: async (_: Request, c: { params: Promise<{ id: string }> }) => {
    const { id } = await c.params;
    const x = estado.executivos === 'erro' ? undefined : estado.executivos.find((e) => (e as { id: string }).id === id);
    return x ? Response.json({ data: x }) : new Response(null, { status: 404 });
  },
}));
vi.mock('@/app/api/publico/site/redirects/route', () => ({ GET: async () => Response.json({ data: estado.redirecionamentos }) }));

const { default: sitemap } = await import('../../app/(portal)/sitemap');
const mapa = async () => new Map((await sitemap()).map((e) => [new URL(e.url).pathname, e.lastModified]));

beforeEach(() => {
  Object.assign(estado, inicial());
  diretorio.ligado = false;
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T12:00:00Z') });
  vi.stubEnv('APP_ENV', 'production'); vi.stubEnv('LN_CACHE_LEITURA', 'on');
  resetRuntimeFlagsForTest(); esquecerCache();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); resetRuntimeFlagsForTest(); esquecerCache(); });

describe('lastmod', () => {
  it.each([
    ['/', '2026-12-20T12:00:00Z'], ['/noticias', '2026-12-20T12:00:00Z'], ['/analises', '2026-12-01T12:00:00Z'], ['/em-alta', '2026-12-20T12:00:00Z'],
    ['/editoria/mercado', '2026-12-01T12:00:00Z'], ['/editoria/bancos', '2026-12-20T12:00:00Z'], ['/editoria/crm', undefined],
    ['/agenda', '2026-12-07T10:00:00Z'], ['/agenda/feira-2027-aaaa1111', '2026-12-07T10:00:00Z'], ['/agenda/sem-data-2027-bbbb2222', undefined],
    ['/indicadores', '2026-12-18T00:00:00Z'], ['/indicadores/transferencias', '2026-12-18T00:00:00Z'], ['/indicadores/transferencias/livelo-smiles', '2026-12-18T00:00:00Z'],
    ['/indicadores/transferencias/esfera-azul', undefined], ['/indicadores/programas/esfera', '2026-12-05T00:00:00Z'], ['/indicadores/programas/smiles', '2026-12-18T00:00:00Z'],
    ['/indicadores/milheiro', '2026-12-21'], ['/indicadores/cartoes', '2026-12-10T00:00:00Z'], ['/indicadores/metodologia', undefined],
    ['/programas', '2026-12-12T00:00:00Z'], ['/campanhas', '2026-12-15T00:00:00Z'], ['/campanhas/pro', '2026-12-15T00:00:00Z'],
    ['/campanhas/verificada', '2026-12-15T00:00:00Z'], ['/campanhas/futura', undefined], ['/pro/estudos', '2026-12-09T00:00:00Z'],
    ['/sobre', undefined], ['/midia-kit', undefined], ['/executivos', undefined],
  ])('%s: %s', async (caminho, data) => {
    const m = await mapa();
    expect(m.has(caminho)).toBe(true);
    expect(m.get(caminho)).toBe(data);
  });
});

describe('executivos', () => {
  it('só o completo entra; com LN_SEO_EXECUTIVOS=todos, só a lista', async () => {
    const perfis = async () => [...(await mapa()).keys()].filter((c) => c.startsWith('/executivos'));
    expect(await perfis()).toEqual(['/executivos', '/executivos/completa']);
    vi.stubEnv('LN_SEO_EXECUTIVOS', 'todos');
    expect(await perfis()).toEqual(['/executivos']);
  });
  it('perfil removido sai em 60 s, e o resto do mapa continua guardado', async () => {
    expect((await mapa()).has('/executivos/completa')).toBe(true);
    expect(estado.leituras).toBe(1);
    estado.executivos = [];
    vi.setSystemTime(Date.now() + 59_000);
    expect((await mapa()).has('/executivos/completa')).toBe(true);
    vi.setSystemTime(Date.now() + 1_000);
    const pronto = mapa(); // o mapa velho sai na hora; a releitura dele corre em segundo plano
    expect((await pronto).has('/executivos/completa')).toBe(false);
    expect((await mapa()).has('/noticia/nova')).toBe(true);
  });
  it('lista fora do ar: mapa sem pessoas, com o resto ainda guardado', async () => {
    estado.executivos = 'erro';
    const m = await mapa();
    expect([...m.keys()].filter((c) => c.startsWith('/executivos'))).toEqual([]);
    await mapa();
    expect(estado.leituras).toBe(1);
  });
});

describe('leitura que falhou só vale por 60 s', () => {
  it.each(['rankingFora', 'formatosFora', 'empresasFora'] as const)('%s', async (falha) => {
    diretorio.ligado = true;
    estado[falha] = true;
    await mapa();
    estado[falha] = false;
    vi.setSystemTime(Date.now() + 60_000);
    const m = await mapa();
    expect(estado.leituras).toBe(2);
    for (const c of ['/em-alta', '/analises', '/intelligence/empresas/e1']) expect(m.has(c), c).toBe(true);
    expect(m.has('/flash')).toBe(false);
    await mapa();
    expect(estado.leituras).toBe(2);
  });
});

const PORTAL = fileURLToPath(new URL('../../app/(portal)/', import.meta.url));
/** Arquivo da página como o Next resolve: a pasta com o nome do trecho; senão a dinâmica do mesmo nível. */
const DINAMICAS: Record<string, string> = {
  noticia: 'slug', agenda: 'slug', editoria: 'slug', campanhas: 'slug', programas: 'slug', executivos: 'id',
  'indicadores/transferencias': 'par', 'indicadores/programas': 'programa', 'intelligence/empresas': 'id', 'intelligence/pessoas': 'id', moves: 'id', '': 'doc',
};
async function metadados(caminho: string): Promise<Metadata> {
  const partes = caminho.split('/').filter(Boolean);
  const fixa = ['', '(lista)/'].map((g) => `${PORTAL}${partes.map((p) => `${p}/`).join('')}${g}page.tsx`).find((f) => existsSync(f));
  const pai = partes.slice(0, -1).join('/');
  const nome = DINAMICAS[pai];
  const arquivo = fixa ?? `${PORTAL}${pai ? `${pai}/` : ''}[${nome}]/page.tsx`;
  const pagina = (await import(/* @vite-ignore */ pathToFileURL(arquivo).href)) as { metadata?: Metadata; generateMetadata?: (p: object) => Promise<Metadata> | Metadata };
  const params = Promise.resolve(fixa ? {} : { [nome!]: decodeURIComponent(partes.at(-1)!) });
  return pagina.generateMetadata ? pagina.generateMetadata({ params, searchParams: Promise.resolve({}) }) : pagina.metadata ?? {};
}

describe('sitemap contra as páginas', () => {
  it('nenhum endereço responde noindex e a canônica é ele mesmo', async () => {
    diretorio.ligado = true;
    const caminhos = [...(await mapa()).keys()];
    for (const c of ['/noticia/nova', '/agenda/feira-2027-aaaa1111', '/executivos/completa', '/campanhas/verificada', '/programas/smiles', '/indicadores/transferencias/livelo-smiles', '/indicadores/programas/azul', '/intelligence/pessoas/p1', '/moves/m1', '/sobre', '/webinars']) expect(caminhos, c).toContain(c);
    for (const c of caminhos) {
      const m = await metadados(c);
      expect(m.robots ?? {}, c).not.toMatchObject({ index: false });
      expect(m.alternates?.canonical, c).toBe(c);
    }
  });
  it('o que a página tira do índice não está no mapa', async () => {
    estado.milheiro.programas = []; estado.cartoes.cartoes = [];
    const m = await mapa();
    for (const c of ['/flash', '/indicadores/milheiro', '/indicadores/cartoes', '/indicadores/transferencias/caixa-azul', '/executivos/sem-cargo']) {
      expect(m.has(c), c).toBe(false);
      expect((await metadados(c)).robots, c).toMatchObject({ index: false, follow: true });
    }
  });
  it('endereço redirecionado no Studio fica fora', async () => {
    estado.redirecionamentos = [{ origem: '/noticia/antiga', destino: '/noticia/nova', codigo: 301 }];
    const m = await mapa();
    expect(m.has('/noticia/antiga')).toBe(false);
    expect(m.has('/noticia/nova')).toBe(true);
  });
});

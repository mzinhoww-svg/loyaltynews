import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { esquecerCache } from '../cache-leitura';

// R2: o sitemap guardado nunca é uma versão incompleta, e lê todas as páginas de matérias na ordem.
const estado = vi.hoisted(() => ({ total: 250, paginaFora: 0, leituras: 0 }));
vi.mock('../../app/(portal)/_lib/source', async () => {
  const { emptySource } = await vi.importActual<typeof import('../../app/(portal)/_lib/empty-source')>('../../app/(portal)/_lib/empty-source');
  return {
    isMockSource: () => false,
    getSource: () => ({
      ...emptySource, kind: 'api',
      listEvents: async () => ({ items: [], total: 0 }),
      getLatest: async ({ page = 1, pageSize = 20, contentType }: { page?: number; pageSize?: number; contentType?: string }) => {
        if (contentType) return { items: [], total: 0, page, pageSize };
        estado.leituras++;
        if (page === estado.paginaFora) return { items: [], total: 0, page, pageSize, unavailable: true };
        const n = Math.max(0, Math.min(pageSize, estado.total - (page - 1) * pageSize));
        return { items: Array.from({ length: n }, (_, i) => ({ slug: `m-${(page - 1) * pageSize + i}`, publishedAt: '2026-12-01T12:00:00Z' })), total: estado.total, page, pageSize };
      },
    }),
  };
});
// as demais leituras respondem desligadas: aqui não há banco, e leitura que falha deixa o mapa incompleto
vi.mock('../../app/(portal)/_lib/executivos', () => ({ lerExecutivos: async () => null }));
vi.mock('@/lib/campanhas-publicas', async (o) => ({ ...(await o<object>()), marketDataAtivo: () => false }));
vi.mock('../../app/(portal)/_lib/programas', async (o) => ({ ...(await o<object>()), programasLigados: () => false }));
vi.mock('../../app/(portal)/_lib/campanhas-ln', async (o) => ({ ...(await o<object>()), campanhasLigadas: () => false }));
vi.mock('../../app/(portal)/webinars/_components/dados', async (o) => ({ ...(await o<object>()), webinarsLigados: () => false }));
vi.mock('../../app/(portal)/pro/estudos/_lib/dados', async (o) => ({ ...(await o<object>()), estudosLigados: () => false }));
vi.mock('../../app/(portal)/pro/fornecedores/_dados', async (o) => ({ ...(await o<object>()), fornecedoresLigados: () => false }));
const { default: sitemap } = await import('../../app/(portal)/sitemap');
const materias = async () => (await sitemap()).map((e) => e.url).filter((u) => u.includes('/noticia/')).map((u) => u.split('/').pop());

beforeEach(() => { Object.assign(estado, { total: 250, paginaFora: 0, leituras: 0 }); vi.stubEnv('APP_ENV', 'production'); vi.stubEnv('LN_CACHE_LEITURA', 'on'); esquecerCache(); });
afterEach(() => { esquecerCache(); vi.unstubAllEnvs(); vi.useRealTimers(); });

it('lê as três páginas na ordem e a segunda visita não relê', async () => {
  const a = await materias();
  expect(a).toHaveLength(250);
  expect(a[0]).toBe('m-0');
  expect(a[249]).toBe('m-249');
  expect(estado.leituras).toBe(3);
  await materias();
  expect(estado.leituras).toBe(3);
});

it('página que falhou: responde com o que leu, sem remontar a cada pedido, e em 60 s tenta de novo', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  estado.paginaFora = 2;
  expect(await materias()).toHaveLength(150);
  estado.paginaFora = 0;
  expect(await materias()).toHaveLength(150);
  expect(estado.leituras).toBe(3);
  vi.setSystemTime(Date.now() + 60_000);
  expect(await materias()).toHaveLength(250);
  const lidas = estado.leituras;
  await materias();
  expect(estado.leituras).toBe(lidas); // a completa, sim, fica guardada
});

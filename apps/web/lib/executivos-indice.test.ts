import { afterEach, describe, expect, it, vi } from 'vitest';
import { completo, executivoIndexavel, executivoNoSitemap, modoExecutivos } from './executivos-indice';

const inteiro = { nome: 'Ana Souza', cargo: 'Diretora de fidelidade', empresa: 'Programa X', perfil: 'https://www.linkedin.com/in/ana', aConfirmar: false };
const semCargo = { ...inteiro, cargo: null };
const lido = vi.hoisted(() => ({ perfil: null as object | null }));
vi.mock('../app/(portal)/_lib/executivos', async (o) => ({ ...(await o<object>()), lerExecutivo: async () => lido.perfil }));
const { generateMetadata, dynamic } = await import('../app/(portal)/executivos/[id]/page');
const robots = async (perfil: object) => {
  lido.perfil = { id: 'x', resumo: null, ...perfil };
  return (await generateMetadata({ params: Promise.resolve({ id: 'x' }) })).robots;
};

afterEach(() => vi.unstubAllEnvs());

describe('perfil completo', () => {
  it('tem nome, cargo, empresa e fonte pública', () => expect(completo(inteiro)).toBe(true));
  it.each([['nome', ' '], ['cargo', null], ['cargo', ''], ['empresa', null], ['perfil', null], ['perfil', 'planilha interna']])('sem %s (%j) é incompleto', (campo, valor) => {
    expect(completo({ ...inteiro, [campo]: valor })).toBe(false);
  });
});

describe('cargo a confirmar', () => {
  it('perfil com cargo a confirmar é incompleto, mesmo com todos os campos', () => expect(completo({ ...inteiro, aConfirmar: true })).toBe(false));
});

describe('LN_SEO_EXECUTIVOS', () => {
  it('ausente ou desconhecido vale "completos"', () => {
    expect(modoExecutivos({})).toBe('completos');
    expect(modoExecutivos({ LN_SEO_EXECUTIVOS: 'tudo' })).toBe('completos');
    expect(modoExecutivos({ LN_SEO_EXECUTIVOS: 'nenhum' })).toBe('nenhum');
  });
  it.each([
    ['completos', inteiro, true, true], ['completos', semCargo, false, false],
    ['todos', inteiro, true, false], ['todos', semCargo, true, false],
    ['nenhum', inteiro, false, false], ['nenhum', semCargo, false, false],
  ] as const)('%s: índice e sitemap', async (modo, perfil, indice, mapa) => {
    vi.stubEnv('LN_SEO_EXECUTIVOS', modo);
    expect(executivoIndexavel(perfil)).toBe(indice);
    expect(executivoNoSitemap(perfil)).toBe(mapa);
    expect(await robots(perfil)).toEqual(indice ? undefined : { index: false, follow: true });
  });
  it('a página do perfil segue dinâmica', () => expect(dynamic).toBe('force-dynamic'));
});

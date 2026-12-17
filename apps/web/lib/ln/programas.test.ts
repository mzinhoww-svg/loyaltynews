import { describe, expect, it } from 'vitest';
import {
  blocosPreenchidos, blocosSemFonte, casaBusca, desatualizado, diffConteudo, filtrarProgramas, lerComparar, lerFiltros, montarComparacao,
  NAO_INFORMADO, podeTransitar, slugDe, urlFiltros, type ConteudoPrograma, type ProgramaPublico,
} from './programas';

const vazio: ConteudoPrograma = {
  name: 'Programa X', kind: 'aerea', company: null, website: null, summary: null, hasClub: null, clubName: null, tiers: [], transferPartners: [],
  earnRules: null, redeemRules: null, pointsValidity: null, notes: null,
};
const TODAS = { transition: true, publish: true, update: true };
const REDATOR = { transition: true, publish: false, update: true };

describe('fontes por bloco', () => {
  it('nome e tipo não exigem fonte; cada bloco preenchido exige', () => {
    expect(blocosPreenchidos(vazio)).toEqual([]);
    const p = { ...vazio, earnRules: 'Acumula 1 ponto por real.', hasClub: false };
    expect(blocosPreenchidos(p)).toEqual(['clube', 'acumulo']);
    expect(blocosSemFonte(p, { acumulo: [{}] })).toEqual(['clube']);
    expect(blocosSemFonte(p, { acumulo: [{}], clube: [{}] })).toEqual([]);
  });
  it('lista vazia e texto em branco não contam como preenchido', () => {
    expect(blocosPreenchidos({ ...vazio, tiers: [], notes: '   ' })).toEqual([]);
  });
});

describe('fluxo editorial', () => {
  it('redator envia para revisão, mas não publica nem devolve', () => {
    expect(podeTransitar('rascunho', 'em_revisao', REDATOR, { semFonte: [] })).toEqual({ ok: true });
    expect(podeTransitar('em_revisao', 'publicado', REDATOR, { semFonte: [] }).ok).toBe(false);
    expect(podeTransitar('em_revisao', 'rascunho', REDATOR, { semFonte: [], comentario: 'x' }).ok).toBe(false);
  });
  it('enviar para revisão sem fonte é bloqueado com a lista dos blocos', () => {
    const r = podeTransitar('rascunho', 'em_revisao', TODAS, { semFonte: ['acumulo', 'validade'] });
    expect(r).toEqual({ ok: false, motivo: expect.stringContaining('Acúmulo, Validade') });
  });
  it('devolver exige comentário', () => {
    expect(podeTransitar('em_revisao', 'rascunho', TODAS, { semFonte: [] }).ok).toBe(false);
    expect(podeTransitar('em_revisao', 'rascunho', TODAS, { semFonte: [], comentario: 'Falta a fonte do clube' }).ok).toBe(true);
  });
  it('exemplo nunca é publicado; transição inexistente é recusada', () => {
    expect(podeTransitar('em_revisao', 'publicado', TODAS, { semFonte: [], exemplo: true }).ok).toBe(false);
    expect(podeTransitar('despublicado', 'publicado', TODAS, { semFonte: [] }).ok).toBe(false);
  });
  it('diff registra só o que mudou', () => {
    expect(diffConteudo({ name: 'A', tiers: ['x'] }, { name: 'A', tiers: ['x', 'y'] })).toEqual({ tiers: { antes: ['x'], depois: ['x', 'y'] } });
  });
  it('desatualizado depois de 90 dias ou sem verificação', () => {
    const agora = new Date('2026-12-16T12:00:00Z');
    expect(desatualizado(null, agora)).toBe(true);
    expect(desatualizado('2026-09-01T00:00:00Z', agora)).toBe(true);
    expect(desatualizado('2026-11-01T00:00:00Z', agora)).toBe(false);
  });
});

const pub = (over: Partial<ProgramaPublico>): ProgramaPublico => ({
  slug: 'x', nome: 'X', tipo: 'aerea', empresa: null, site: null, resumo: null, temClube: null, nomeClube: null, niveis: [], parceiros: [],
  acumulo: null, resgate: null, validade: null, observacoes: null, marca: null, fontes: {}, verificadoEm: '2026-12-01T00:00:00Z', publicadoEm: '2026-12-01T00:00:00Z', ...over,
});

describe('busca, filtros e URL', () => {
  it('busca sem acento e tolerante a um erro', () => {
    expect(casaBusca('Coalizão Prêmios', 'coalizao')).toBe(true);
    expect(casaBusca('Fidelidade Azul', 'fidelidae')).toBe(true);
    expect(casaBusca('Fidelidade Azul', 'banco')).toBe(false);
  });
  it('URL compartilhada reproduz o filtro (ida e volta)', () => {
    const f = lerFiltros({ tipo: 'banco', clube: '1', q: 'pontos', ordem: 'recentes' });
    expect(f).toEqual({ tipo: 'banco', clube: true, q: 'pontos', ordem: 'recentes' });
    const url = new URL(urlFiltros(f), 'https://x.test');
    expect(lerFiltros(Object.fromEntries(url.searchParams))).toEqual(f);
    expect(lerFiltros({ tipo: 'nave', ordem: '??' })).toEqual({ tipo: null, clube: false, q: '', ordem: 'az' });
    expect(urlFiltros({ ordem: 'az' })).toBe('/programas');
  });
  it('filtra por tipo e clube e ordena', () => {
    const l = [pub({ nome: 'Beta', tipo: 'banco', temClube: true, verificadoEm: '2026-12-10T00:00:00Z' }), pub({ nome: 'Alfa', tipo: 'banco', temClube: null }), pub({ nome: 'Gama', tipo: 'aerea' })];
    expect(filtrarProgramas(l, lerFiltros({ tipo: 'banco' })).map((p) => p.nome)).toEqual(['Alfa', 'Beta']);
    expect(filtrarProgramas(l, lerFiltros({ clube: '1' })).map((p) => p.nome)).toEqual(['Beta']);
    expect(filtrarProgramas(l, lerFiltros({ ordem: 'recentes' }))[0]!.nome).toBe('Beta');
  });
});

describe('comparação', () => {
  it('aceita no máximo 4 slugs válidos, sem repetir', () => {
    expect(lerComparar('a,b,b,c,d,e,../x')).toEqual(['a', 'b', 'c', 'd']);
  });
  it('célula sem dado mostra "Não informado" e marca diferença', () => {
    for (const n of [2, 3, 4]) {
      const ps = Array.from({ length: n }, (_, i) => pub({ slug: `p${i}`, nome: `P${i}`, temClube: i === 0 ? true : null }));
      const linhas = montarComparacao(ps);
      const clube = linhas.find((l) => l.rotulo === 'Tem clube')!;
      expect(clube.valores).toEqual(['Sim', ...Array(n - 1).fill(NAO_INFORMADO)]);
      expect(clube.difere).toBe(true);
      expect(linhas.find((l) => l.rotulo === 'Tipo')!.difere).toBe(false);
    }
  });
  it('slug sem acento', () => expect(slugDe('Azul Fidelidade Ação')).toBe('azul-fidelidade-acao'));
});

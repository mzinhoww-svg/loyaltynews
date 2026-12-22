import { describe, expect, it } from 'vitest';
import { abaDe, barrasDaSemana, contaNoSite, filtrar, gradeDoMes, hrefCampanhas, lerFiltros, ordenar, paraPublica, slugCampanha, statusDe, type CampanhaBase } from './campanhas';

const nomes = (id: string) => ({ nome: { livelo: 'Livelo', smiles: 'Smiles', esfera: 'Esfera' }[id] ?? id, slug: null });
const base = (extra: Partial<CampanhaBase> = {}): CampanhaBase => ({
  id: 'c1', chave: 'transfer_bonus|livelo|smiles', tipo: 'transfer_bonus', origem: 'livelo', destino: 'smiles', bonus: 80, todosOsParceiros: false,
  relampago: false, inicio: '2027-05-10T03:00:00Z', fim: '2027-05-20T02:59:00Z', encerradaNaFonte: false, confirmadaPeloPrograma: true,
  rotulo: 'Livelo → Smiles', link: 'https://exemplo.test/regulamento', vistaEm: '2027-05-10T12:00:00Z', curadoria: null, ...extra,
});

describe('campanhas: status, aba e texto', () => {
  it('muda de aba sozinha com a data (relógio simulado)', () => {
    const c = base();
    expect(abaDe(statusDe(c, '2027-05-09T20:00:00Z'))).toBe('proximas');
    expect(abaDe(statusDe(c, '2027-05-15T20:00:00Z'))).toBe('ativas');
    expect(abaDe(statusDe(c, '2027-05-20T12:00:00Z'))).toBe('historico');
  });
  it('título, prazo e endereço', () => {
    const p = paraPublica(base(), '2027-05-15T15:00:00Z', nomes);
    expect(p.titulo).toBe('Livelo para Smiles com até 80% de bônus');
    expect(p.prazoDias).toBe(4);
    expect(p.slug).toBe('livelo-smiles-transferencia-2027-05-10');
    expect(slugCampanha({ tipo: 'club', origem: null, destino: 'smiles', inicio: '2027-01-01T02:30:00Z' })).toBe('smiles-clube-2026-12-31');
  });
  it('patrocinador só aparece aprovado; descartada não conta', () => {
    const cur = { slug: 'x', estado: 'verificada' as const, verificadaEm: null, condicoes: null, comoParticipar: null, segmentos: [], patrocinio: 'pendente' as const, patrocinador: { nome: 'Marca', slug: 'marca' } };
    expect(paraPublica(base({ curadoria: cur }), '2027-05-15T15:00:00Z', nomes).patrocinador).toBeNull();
    expect(paraPublica(base({ curadoria: { ...cur, patrocinio: 'aprovado' } }), '2027-05-15T15:00:00Z', nomes).patrocinador?.nome).toBe('Marca');
    expect(contaNoSite(base({ curadoria: { ...cur, estado: 'descartada' } }))).toBe(false);
    expect(contaNoSite(base({ tipo: 'other' }))).toBe(false);
  });
});

describe('campanhas: ordem, filtros e URL', () => {
  const agora = '2027-05-15T15:00:00Z';
  const a = paraPublica(base({ id: 'a', fim: '2027-05-30T02:59:00Z' }), agora, nomes);
  const b = paraPublica(base({ id: 'b', origem: 'esfera', chave: 'transfer_bonus|esfera|smiles', fim: '2027-05-18T02:59:00Z' }), agora, nomes);
  const semFim = paraPublica(base({ id: 's', fim: null }), agora, nomes);
  it('ativas pelo fim mais próximo, sem fim por último', () => {
    expect(ordenar('ativas', [semFim, a, b]).map((c) => c.fim)).toEqual([b.fim, a.fim, null]);
  });
  it('filtro por programa casa origem ou destino', () => {
    expect(filtrar([a, b], { programa: 'esfera', tipo: null, segmento: null })).toHaveLength(1);
    expect(filtrar([a, b], { programa: 'smiles', tipo: null, segmento: null })).toHaveLength(2);
  });
  it('a URL reproduz o filtro e valor estranho vira "sem filtro"', () => {
    const f = lerFiltros({ aba: 'historico', programa: 'Livelo', tipo: 'club', vista: 'mes', mes: '2027-05' });
    expect(hrefCampanhas(f)).toBe('/campanhas?aba=historico&programa=livelo&tipo=club&vista=mes&mes=2027-05');
    expect(lerFiltros({ aba: 'x', tipo: '<script>', programa: '../a', mes: '2027-13' })).toEqual({ aba: 'ativas', tipo: null, programa: null, segmento: null, vista: 'lista', mes: null });
    expect(hrefCampanhas(lerFiltros({}))).toBe('/campanhas');
  });
  it('grade do mês começa no domingo e marca os dias da campanha', () => {
    const g = gradeDoMes('2027-05', [a], agora);
    expect(g[0]!.slice(0, 6).every((c) => c.dia === null)).toBe(true); // 1/5/2027 é sábado
    expect(g[0]![6]!.dia).toBe('2027-05-01');
    const dias = g.flat().filter((c) => c.campanhas.length).map((c) => c.dia);
    expect(dias[0]).toBe('2027-05-10');
    expect(dias[dias.length - 1]).toBe('2027-05-29');
  });
});

describe('barrasDaSemana (calendário do mês com barras contínuas)', () => {
  const agora = '2027-05-15T12:00:00Z';
  it('uma campanha de vários dias vira uma barra só por semana, com as bordas de continuação', () => {
    const a = paraPublica(base(), agora, nomes); // 10 a 19/5/2027 (segunda a quarta da semana seguinte)
    const g = gradeDoMes('2027-05', [a], agora);
    const s2 = barrasDaSemana(g[2]!); // semana de 9 a 15
    expect(s2.barras).toHaveLength(1);
    expect(s2.barras[0]).toMatchObject({ de: 1, ate: 6, faixa: 0, continuaAntes: false, continuaDepois: true });
    const s3 = barrasDaSemana(g[3]!); // semana de 16 a 22
    expect(s3.barras[0]).toMatchObject({ de: 0, ate: 3, continuaAntes: true, continuaDepois: false });
  });
  it('campanhas sobrepostas ganham faixas diferentes e o excesso vira contagem por dia', () => {
    const lista = [0, 1, 2].map((i) => paraPublica(base({ id: `c${i}`, chave: `k${i}`, destino: ['smiles', 'livelo', 'esfera'][i]! }), agora, nomes));
    const g = gradeDoMes('2027-05', lista, agora);
    const r = barrasDaSemana(g[2]!, 2);
    expect(r.barras.map((b) => b.faixa).sort()).toEqual([0, 1]);
    expect(r.faixas).toBe(2);
    expect(r.ocultas[1]).toBe(1);
    expect(r.ocultas[0]).toBe(0);
  });
});

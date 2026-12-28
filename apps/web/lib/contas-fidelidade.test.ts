import { describe, expect, it } from 'vitest';
import { contaCampanha, contaEncerramento } from './contas-fidelidade';

const campanha = { pessoas: 10_000, taxaCom: 0.14, taxaSem: 0.12, margem: 45, beneficio: 4, custoFixo: 1_400 };
const encerrar = { receita: 100_000_000, peso: 0.4, margem: 0.3, economia: 1_200_000, custoDeEncerrar: 300_000, queda: 0.03 };

describe('contas das calculadoras de gestão', () => {
  it('reproduz o exemplo do guia de campanha', () => {
    expect(contaCampanha(campanha)).toEqual({ comprasNovas: 200, resultado: 2_000, paraEmpatar: 152, minimo: -1_813, maximo: 5_813, decisao: 'repetir' });
  });
  it('não promete empate quando o benefício consome a margem', () => {
    const r = contaCampanha({ ...campanha, beneficio: 50 });
    expect(r?.paraEmpatar).toBeNull();
    expect(r?.decisao).toBe('encerrar');
    expect(r!.minimo).toBeLessThan(r!.maximo);
  });
  it('só manda ampliar quando até o limite de baixo dá lucro', () => {
    expect(contaCampanha({ ...campanha, taxaCom: 0.18 })?.decisao).toBe('ampliar');
  });
  it('recusa entrada sem sentido', () => {
    expect(contaCampanha({ ...campanha, pessoas: 0 })).toBeNull();
    expect(contaCampanha({ ...campanha, taxaCom: 1.4 })).toBeNull();
    expect(contaEncerramento({ ...encerrar, peso: 4 })).toBeNull();
    expect(contaEncerramento({ ...encerrar, receita: 0 })).toBeNull();
  });
  it('reproduz o exemplo do guia de encerramento', () => {
    const r = contaEncerramento(encerrar)!;
    expect(r.margemEmRisco).toBeCloseTo(12_000_000);
    expect(r.limite).toBeCloseTo(0.075);
    expect(r.resultado).toBeCloseTo(540_000);
    expect(contaEncerramento({ ...encerrar, queda: 0.12 })!.resultado).toBeCloseTo(-540_000);
  });
  it('sem economia no primeiro ano, o limite é zero', () => {
    expect(contaEncerramento({ ...encerrar, custoDeEncerrar: 2_000_000 })!.limite).toBe(0);
  });
});

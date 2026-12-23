import { describe, expect, it } from 'vitest';
import { cicloDe, ordemRetorno, ritmoVale } from './ritmo-par';

const par = (chave: string, intervaloDias: number | null, diasDesdeUltima: number | null) => ({ chave, intervaloDias, diasDesdeUltima });

describe('ritmo do par', () => {
  it('vale até três vezes o intervalo, inclusive, e deixa de valer no dia seguinte', () => {
    expect(ritmoVale(par('a', 10, 30))).toBe(true);
    expect(ritmoVale(par('a', 10, 31))).toBe(false);
    expect(ritmoVale(par('a', 3, 75))).toBe(false);
    expect(ritmoVale(par('a', 10, 0))).toBe(true);
  });
  it('sem um dos dois números não há ritmo nem ciclo', () => {
    for (const x of [par('a', null, 5), par('a', 10, null), par('a', 0, 5), par('a', null, null)]) {
      expect(ritmoVale(x)).toBe(false);
      expect(cicloDe(x)).toBeNull();
    }
  });
  it('o ciclo vai de 0 a 1 e não passa de 1', () => {
    expect(cicloDe(par('a', 10, 5))).toBe(0.5);
    expect(cicloDe(par('a', 10, 25))).toBe(1);
  });
  it('ordena ritmo confirmado primeiro, mais perto do intervalo antes, e desempata pela chave em qualquer ordem de entrada', () => {
    const lista = [par('d', 3, 75), par('c', 10, 5), par('b', 10, 12), par('a', 10, 20), par('e', null, null)];
    const esperado = ['a', 'b', 'c', 'd', 'e'];
    expect([...lista].sort(ordemRetorno).map((x) => x.chave)).toEqual(esperado);
    expect([...lista].reverse().sort(ordemRetorno).map((x) => x.chave)).toEqual(esperado);
  });
});

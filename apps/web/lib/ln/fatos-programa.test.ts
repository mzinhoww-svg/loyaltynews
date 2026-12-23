import { describe, expect, it } from 'vitest';
import { fatosDoPrograma, listaDeFatos, primeiraFrase } from './fatos-programa';

const prog = (x: Partial<Parameters<typeof listaDeFatos>[0]> = {}) => ({ temClube: null, nomeClube: null, parceiros: [], validade: null, empresa: null, ...x });

describe('primeiraFrase', () => {
  // textos publicados em 23/12/2026
  it.each([
    ['Pontos de membros elite (Silver ou acima) não expiram. Na categoria Club, os pontos expiram após 12 meses sem acúmulo ou resgate.', 'Pontos de membros elite (Silver ou acima) não expiram.'],
    ['Para assinantes do Clube Esfera, nenhum ponto expira, nem os acumulados fora do Clube. Fora do Clube, o prazo depende de como o ponto foi gerado.', 'Para assinantes do Clube Esfera, nenhum ponto expira, nem os acumulados fora do Clube.'],
    ['No cartão Sicredi Visa Infinite, os pontos não expiram. Para as demais variantes, a validade segue o regulamento de cada cartão.', 'No cartão Sicredi Visa Infinite, os pontos não expiram.'],
    ['Os pontos expiram quatro anos após o crédito. Antes disso, todo o saldo pode ser cancelado se a conta passar cerca de 18 meses seguidos sem acúmulo, resgate ou transferência.', 'Os pontos expiram quatro anos após o crédito.'],
  ])('corta na primeira frase e avisa que há mais: %s', (texto, frase) => {
    expect(primeiraFrase(texto)).toEqual({ frase, temMais: true });
  });
  it.each([
    'Os pontos expiram após 24 meses sem atividade na conta.',
    'Vale 12 meses para saldo acima de R$ 1.000 no Clube Azul 10.000',
    'Em alguns níveis (ex. Ouro) o prazo é maior.',
    'Vale o regulamento nº 12, assinado pelo Sr. João da Silva.',
    'Hotéis, voos, etc. Parceiros seguem prazo próprio.',
  ])('número e abreviação não terminam a frase: %s', (texto) => {
    expect(primeiraFrase(texto)).toEqual({ frase: texto, temMais: false });
  });
  it('abreviação no meio não impede o corte no fim real', () => {
    expect(primeiraFrase('Vale para o Sr. João e o cartão de R$ 1.000. Os demais seguem o contrato.')).toEqual({ frase: 'Vale para o Sr. João e o cartão de R$ 1.000.', temMais: true });
  });
});

describe('fatos do programa', () => {
  it('identifica cada fato mesmo quando faltam os outros (Itaú, Curtaí e KMV não têm validade)', () => {
    expect(fatosDoPrograma(prog({ parceiros: [1, 2, 3, 4] }))).toEqual({ clube: null, transfere: 'Transfere para 4 parceiros', validade: null, validadeTemMais: false });
    expect(fatosDoPrograma(prog({ temClube: false, validade: ' ' }))).toEqual({ clube: 'Sem clube de assinatura', transfere: null, validade: null, validadeTemMais: false });
    expect(fatosDoPrograma(prog({ validade: 'Não expiram.' }))).toEqual({ clube: null, transfere: null, validade: 'Não expiram.', validadeTemMais: false });
  });
  it('a lista traz o rótulo e só avisa quando há mais texto na ficha', () => {
    expect(listaDeFatos(prog({ temClube: true, nomeClube: 'Clube X', parceiros: [1], validade: 'Não expiram para elite. Os demais perdem em 12 meses.' })))
      .toEqual(['Clube: Clube X', 'Transfere para 1 parceiro', 'Validade: Não expiram para elite. Regra completa na ficha.']);
    expect(listaDeFatos(prog({ validade: 'Não expiram.' }))).toEqual(['Validade: Não expiram.']);
  });
  it('sem nenhum fato mostra a empresa; sem empresa, nada', () => {
    expect(listaDeFatos(prog({ empresa: 'Empresa X' }))).toEqual(['Empresa X']);
    expect(listaDeFatos(prog())).toEqual([]);
  });
});

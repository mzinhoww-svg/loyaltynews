import { describe, expect, it } from 'vitest';
import { colunasDoPrograma, primeiraFrase } from './fatos-programa';

const prog = (x: Partial<Parameters<typeof colunasDoPrograma>[0]> = {}) => ({ temClube: null, nomeClube: null, parceiros: [], validade: null, ...x });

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

describe('colunas do programa', () => {
  it('cada dado fica na sua coluna, e o que falta vira null (Itaú, Curtaí e KMV não têm validade)', () => {
    expect(colunasDoPrograma(prog({ parceiros: [1, 2, 3, 4] })).map((c) => c.valor)).toEqual([null, '4 parceiros', null]);
    expect(colunasDoPrograma(prog({ temClube: false, validade: ' ' })).map((c) => c.valor)).toEqual(['Não tem', null, null]);
    expect(colunasDoPrograma(prog({ temClube: true, parceiros: [1] })).map((c) => c.valor)).toEqual(['Tem clube', '1 parceiro', null]);
  });
  it('só avisa que há mais texto na ficha quando a validade foi cortada', () => {
    expect(colunasDoPrograma(prog({ temClube: true, nomeClube: 'Clube X', validade: 'Não expiram para elite. Os demais perdem em 12 meses.' })))
      .toEqual([{ rotulo: 'Clube', valor: 'Clube X' }, { rotulo: 'Transfere para', valor: null }, { rotulo: 'Validade dos pontos', valor: 'Não expiram para elite.', nota: 'Regra completa na ficha.' }]);
    expect(colunasDoPrograma(prog({ validade: 'Não expiram.' }))[2]).toEqual({ rotulo: 'Validade dos pontos', valor: 'Não expiram.' });
  });
});

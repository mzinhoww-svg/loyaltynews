import { describe, expect, it } from 'vitest';
import { extractMilePrices } from '../mile-price';

const item = (title: string, summary = '') => ({ sourceId: 'blog', url: 'https://x.com/a', title, summary, publishedAt: '2026-12-07T12:00:00.000Z', fetchedAt: '2026-12-07T13:00:00.000Z' });

describe('preço do milheiro citado', () => {
  it('acha os formatos comuns e liga ao programa mais perto', () => {
    const a = extractMilePrices(item('Smiles: compra de milhas com bônus deixa o milheiro a R$ 16,80'));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ program: 'smiles', priceBrl: 16.8, kind: 'custo_campanha', observedAt: '2026-12-07T12:00:00.000Z' });
    const b = extractMilePrices(item('Quanto vale a milha hoje', 'No mercado, a LATAM Pass está saindo por R$ 24 o milheiro e a Azul por R$ 18,50 por mil pontos.'));
    expect(b.map((q) => [q.program, q.priceBrl, q.kind])).toEqual([['latampass', 24, 'citado'], ['azul', 18.5, 'citado']]);
  });

  it('descarta valor fora da faixa, sem programa ou que não é milheiro', () => {
    expect(extractMilePrices(item('Livelo: anuidade de R$ 1.200 no cartão'))).toEqual([]);
    expect(extractMilePrices(item('Milheiro a R$ 15 é bom negócio?'))).toEqual([]);
    expect(extractMilePrices(item('Smiles vende milheiro a R$ 2'))).toEqual([]);
  });
});

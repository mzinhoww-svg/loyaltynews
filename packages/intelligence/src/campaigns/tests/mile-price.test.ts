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

  it('lê a sigla CPM que os blogs de milhas usam (formato dos feeds reais)', () => {
    const a = extractMilePrices(item('Azul oferece até 120% de bônus nas transferências da Premmia – CPM a partir de R$ 15,32', 'A Azul está oferecendo 120% de bônus nas transferências de pontos da Premmia.'));
    expect(a.map((q) => [q.program, q.priceBrl, q.kind])).toEqual([['azul', 15.32, 'custo_campanha']]);
    const b = extractMilePrices(item('Smiles oferece até 350% de bônus na compra de milhas para assinantes do Clube',
      'A Smiles está oferecendo até 350% de bônus na compra de milhas! Com a campanha, o CPM [custo para cada mil milhas] varia conforme o plano do Clube Smiles assinado, podendo chegar a R$ 17,77.'));
    expect(b.map((q) => [q.program, q.priceBrl])).toEqual([['smiles', 17.77]]);
    const c = extractMilePrices(item('Turbo Livelo – milheiro a partir de R$ 30,18', 'o CPM [Custo para cada mil pontos] pode ser obtido a partir de R$ 30,18 no Pix'));
    expect(c.map((q) => [q.program, q.priceBrl])).toEqual([['livelo', 30.18]]);
  });

  it('CPM de publicidade (mil impressões) não vira milheiro', () => {
    expect(extractMilePrices(item('Campanha da LATAM na TV aberta tem CPM de R$ 22', 'Agência negociou mídia programática com CPM médio de R$ 22 por mil impressões.'))).toEqual([]);
  });
});

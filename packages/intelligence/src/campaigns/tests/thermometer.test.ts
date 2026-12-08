import { describe, expect, it } from 'vitest';
import { mileThermometer } from '../thermometer';
import { proEdition } from '../pro-edition';
import { newsletterBlock } from '../newsletter';

const NOW = '2026-12-08T15:00:00.000Z';
const q = (program: string, priceBrl: number, daysAgo: number) => ({ program, priceBrl, kind: 'citado', observedAt: new Date(Date.parse(NOW) - daysAgo * 86_400_000).toISOString() });

describe('termômetro do milheiro e edição Pro', () => {
  const quotes = [q('smiles', 16, 1), q('smiles', 17, 2), q('smiles', 15, 10), q('smiles', 14, 20), q('smiles', 14, 25), q('latampass', 25, 3), q('latampass', 26, 40)];

  it('mediana, faixa, semanas e tendência; público só com 5+ citações em 30 dias', () => {
    const th = mileThermometer(quotes, NOW);
    expect(th.week).toBe('2026-12-07');
    const s = th.rows.find((r) => r.program === 'smiles')!;
    expect(s).toMatchObject({ median7d: 16.5, median30d: 15, min30d: 14, max30d: 17, quotes30d: 5, publicable: true, trend: 'subindo' });
    expect(s.weekly).toEqual([14, 14, 15, 16.5]);
    expect(th.rows.find((r) => r.program === 'latampass')).toMatchObject({ quotes30d: 1, publicable: false });
  });

  it('edição Pro junta o bloco da semana, regulamento, regulação e termômetro (só programas públicos)', () => {
    const th = mileThermometer(quotes, NOW);
    const block = newsletterBlock({ campaigns: [], pairs: [], index: null, now: NOW });
    const e = proEdition({
      block, index: null, pairs: [], thermometer: th,
      rules: [{ sourceId: 'smiles-conteudo', topics: ['validade'], added: 1, removed: 1 }],
      regulatory: [{ title: 'Comissão aprova PL 1234/2025 sobre milhas', kind: 'projeto_de_lei', bill: 'PL 1234/2025' }],
      programOfSource: { 'smiles-conteudo': ['smiles'] }, programName: (id) => (id === 'smiles' ? 'Smiles' : id),
    });
    expect(e.title).toBe('The Loyal Pro, semana de 07/12');
    expect(e.sections.map((s) => s.heading)).toEqual(['Campanhas da semana', 'Mudanças de regulamento', 'Regulação', 'Termômetro do milheiro (preço citado, mediana de 30 dias)']);
    expect(e.text).toContain('Smiles: R$ 15,00 (de R$ 14,00 a R$ 17,00, 5 citações), subindo');
    expect(e.text).not.toContain('LATAM');
  });
});

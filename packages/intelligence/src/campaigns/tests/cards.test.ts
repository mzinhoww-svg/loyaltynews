import { describe, expect, it } from 'vitest';
import { cardBenchmark } from '../cards';

const NOW = '2026-12-08T15:00:00.000Z';
const dias = (n: number) => new Date(Date.parse(NOW) - n * 86_400_000).toISOString();
const c = (id: string, program: string, pointsPerUsd: number, annualFeeBrl: number | null, verifiedDaysAgo: number) => ({
  id, issuer: 'Banco', name: id, program, pointsPerUsd, annualFeeBrl, minIncomeBrl: null, perks: null, sourceUrl: 'https://banco.example/cartao', verifiedAt: dias(verifiedDaysAgo),
});

describe('benchmark de cartões', () => {
  it('ordena por pontos por dólar, desempata pela anuidade e marca linha vencida', () => {
    const b = cardBenchmark([c('a', 'livelo', 2, 1200, 10), c('b', 'livelo', 3, 1500, 5), c('c', 'esfera', 3, 800, 120)], NOW);
    expect(b.rows.map((r) => [r.id, r.rank, r.stale])).toEqual([['c', 1, true], ['b', 2, false], ['a', 3, false]]);
    expect(b.byProgram.map((p) => [p.program, p.cards, p.bestPointsPerUsd])).toEqual([['esfera', 1, 3], ['livelo', 2, 3]]);
  });
});

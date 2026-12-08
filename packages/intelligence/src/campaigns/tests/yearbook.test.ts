import { describe, expect, it } from 'vitest';
import { yearbook, yearbookYears } from '../yearbook';
import type { StoredCampaign } from '../products';

let n = 0;
const sc = (firstSeenAt: string, bonusPct: number | null, extra: Partial<StoredCampaign> = {}): StoredCampaign => ({
  id: `c${n++}`, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', bonusPct,
  allPartners: false, flash: false, firstSeenAt, validTo: null, status: 'encerrada', score: 50, scoreBadge: null, retroactive: false,
  officialConfirmed: false, label: 'Livelo → Smiles', firstUrl: 'https://blog.example/x', ...extra,
});

describe('anuário das campanhas', () => {
  const all = [
    sc('2026-01-01T02:00:00Z', 70), // 31/12/2025 23h em Brasília: fica em 2025
    sc('2026-02-10T12:00:00Z', 80, { retroactive: true }),
    sc('2026-07-10T12:00:00Z', 120, { score: 95, scoreBadge: 'recorde_12m', flash: true }),
    sc('2026-07-20T12:00:00Z', 50, { kind: 'points_purchase', origin: null, pairKey: 'points_purchase|?|smiles', score: 40 }),
    sc('2026-11-03T12:00:00Z', 60, { origin: 'esfera', destination: 'latampass', pairKey: 'transfer_bonus|esfera|latampass', allPartners: true, officialConfirmed: true, score: 82 }),
    sc('2026-11-04T12:00:00Z', null, { kind: 'other', pairKey: 'other|?|?' }),
  ];

  it('soma o ano pelo fuso de Brasília, por tipo, mês e programa; recordes e melhores pela nota', () => {
    const y = yearbook(all, 2026, '2026-12-08T15:00:00Z');
    expect(y.stage).toBe('parcial');
    expect(y.totals).toMatchObject({ campaigns: 4, transfers: 3, purchases: 1, flash: 1, allPartners: 1, officialConfirmed: 1, retroactiveShare: 0.3 });
    expect(y.byMonth).toEqual([0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 1, 0]);
    expect(y.programs[0]).toMatchObject({ program: 'smiles', campaigns: 3, maxBonus: 120, strongOffers: 1 });
    expect(y.records).toEqual([{ label: 'Livelo → Smiles', bonusPct: 120, firstSeenAt: '2026-07-10T12:00:00Z' }]);
    expect(y.top.map((x) => x.score)).toEqual([95, 82, 50, 40]);
    expect(y.partnerships[0]).toMatchObject({ origin: 'Livelo', destination: 'Smiles', campaigns: 2, maxBonus: 120 });
    expect(yearbook(all, 2025, '2026-12-08T15:00:00Z').totals.campaigns).toBe(1);
  });

  it('etapa: rascunho até 15/01, final depois; ano anterior recalculado só em janeiro e fevereiro', () => {
    expect(yearbook(all, 2026, '2027-01-10T15:00:00Z').stage).toBe('rascunho');
    expect(yearbook(all, 2026, '2027-01-15T15:00:00Z').stage).toBe('final');
    expect(yearbookYears('2027-01-20T15:00:00Z')).toEqual([2026, 2027]);
    expect(yearbookYears('2027-03-01T15:00:00Z')).toEqual([2027]);
  });
});

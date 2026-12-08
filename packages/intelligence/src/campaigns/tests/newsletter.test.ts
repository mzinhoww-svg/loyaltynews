import { describe, expect, it } from 'vitest';
import { newsletterBlock } from '../newsletter';
import { aggressivenessIndex, pairSummaries, type StoredCampaign } from '../products';

let n = 0;
const sc = (firstSeenAt: string, bonusPct: number | null, extra: Partial<StoredCampaign> = {}): StoredCampaign => ({
  id: `c${n++}`, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', bonusPct,
  allPartners: false, flash: false, firstSeenAt, validTo: null, status: 'encerrada', score: 50, scoreBadge: null, retroactive: false,
  officialConfirmed: false, label: 'Livelo → Smiles', firstUrl: 'https://blog.example/x', ...extra,
});
const NOW = '2026-12-08T15:00:00.000Z';

describe('bloco da newsletter', () => {
  const all = [
    sc('2026-03-01T12:00:00Z', 60), sc('2026-06-01T12:00:00Z', 80), sc('2026-09-01T12:00:00Z', 100),
    sc('2026-12-07T12:00:00Z', 100, { status: 'vigente', score: 85, validTo: '2026-12-12T23:59:00Z' }),
    sc('2026-12-06T12:00:00Z', 50, { pairKey: 'transfer_bonus|esfera|latampass', origin: 'esfera', destination: 'latampass', score: 30, flash: true }),
    sc('2026-12-05T12:00:00Z', 90, { retroactive: true, score: 99 }),
  ];
  const pairs = pairSummaries(all, NOW);

  it('campanhas da semana pela nota, com prazo e posição diante da média; histórica e veículo de origem ficam de fora', () => {
    const b = newsletterBlock({ campaigns: all, pairs, index: null, now: NOW });
    expect(b.week).toBe('2026-12-07');
    expect(b.sections.map((s) => s.heading)).toEqual(['Campanhas da semana']);
    expect(b.sections[0]!.items).toEqual([
      'Transferência: Livelo → Smiles: 100% de bônus até 12/12, acima da média de 87,5% do par'.replace('87,5', String(pairs[0]!.mean12m)),
      'Transferência: Esfera → LATAM Pass: 50% de bônus (relâmpago)',
    ]);
    expect(b.text).not.toMatch(/blog\.example|intelig|\bIA\b/i);
    expect(b.html).toContain('<h3>Campanhas da semana</h3>');
  });

  it('índice só entra quando passado ao bloco (já liberado para o público)', () => {
    const b = newsletterBlock({ campaigns: all, pairs, index: aggressivenessIndex(all, NOW), now: NOW });
    expect(b.sections[1]!.heading).toBe('Quem mais ofereceu bônus');
    expect(b.sections[1]!.items[0]).toMatch(/^1º Smiles: índice \d+/);
  });

  it('semana sem campanha nova diz isso, sem inventar', () => {
    const b = newsletterBlock({ campaigns: [sc('2026-10-01T12:00:00Z', 80)], pairs: [], index: null, now: NOW });
    expect(b.sections[0]!.items).toEqual(['Nenhuma campanha nova de transferência ou compra de pontos nos últimos 7 dias.']);
  });
});

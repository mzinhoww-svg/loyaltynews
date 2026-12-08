import { describe, expect, it } from 'vitest';
import { brtQuarter, clientBriefing, quarterPanel } from '../briefing';
import { pairSummaries, type StoredCampaign } from '../products';

let n = 0;
const sc = (firstSeenAt: string, bonusPct: number | null, extra: Partial<StoredCampaign> = {}): StoredCampaign => ({
  id: `c${n++}`, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', bonusPct,
  allPartners: false, flash: false, firstSeenAt, validTo: null, status: 'encerrada', score: 50, scoreBadge: null, retroactive: false,
  officialConfirmed: false, label: 'Livelo → Smiles', firstUrl: 'https://blog.example/x', ...extra,
});
const NOW = '2026-12-08T15:00:00.000Z';
const latam = { id: 'cli-1', name: 'Cliente Aérea', ownPrograms: ['latampass'], competitors: ['smiles', 'azul'] };

describe('briefing por cliente', () => {
  const all = [
    sc('2026-03-01T12:00:00Z', 60), sc('2026-06-01T12:00:00Z', 80), sc('2026-09-01T12:00:00Z', 90),
    sc('2026-12-07T12:00:00Z', 100, { score: 85, label: 'Livelo → Smiles 100%' }),
    sc('2026-12-06T12:00:00Z', 40, { destination: 'azul', pairKey: 'transfer_bonus|livelo|azul', score: 30, label: 'Livelo → Azul 40%' }),
    sc('2026-12-05T12:00:00Z', 70, { destination: 'latampass', pairKey: 'transfer_bonus|livelo|latampass', score: 55, label: 'Livelo → LATAM Pass 70%' }),
    sc('2026-12-04T12:00:00Z', 90, { origin: 'esfera', pairKey: 'transfer_bonus|esfera|smiles', retroactive: true, score: 99 }),
    sc('2026-12-05T12:00:00Z', 50, { origin: 'itau', destination: 'all', pairKey: 'transfer_bonus|itau|all', score: 70, label: 'Itaú → ALL' }),
  ];

  it('separa campanhas do cliente e dos concorrentes da semana, pela nota; histórica e fora do conjunto ficam de fora', () => {
    const b = clientBriefing({ client: latam, campaigns: all, pairs: pairSummaries(all, NOW), rules: [], quotes: [], now: NOW });
    expect(b.week).toBe('2026-12-07');
    expect(b.own.map((x) => x.label)).toEqual(['Livelo → LATAM Pass 70%']);
    expect(b.competitors.map((x) => [x.label, x.attention])).toEqual([['Livelo → Smiles 100%', true], ['Livelo → Azul 40%', false]]);
    expect(b.headline).toBe('2 campanha(s) nova(s) dos concorrentes, 1 com nota 60+; a mais forte: Livelo → Smiles 100% (100%, nota 85).');
  });

  it('mudança de regra e milheiro só do conjunto do cliente', () => {
    const rules = [
      { sourceId: 'smiles-conteudo', url: 'https://www.smiles.com.br/x', detectedAt: '2026-12-07T10:00:00Z', topics: ['validade'], added: 1, removed: 1 },
      { sourceId: 'livelo-programa', url: 'https://www.livelo.com.br/x', detectedAt: '2026-12-07T10:00:00Z', topics: [], added: 2, removed: 0 },
    ];
    const quotes = [{ program: 'smiles', priceBrl: 16, observedAt: '2026-12-01T00:00:00Z' }, { program: 'smiles', priceBrl: 18, observedAt: '2026-12-02T00:00:00Z' }, { program: 'livelo', priceBrl: 30, observedAt: '2026-12-02T00:00:00Z' }];
    const b = clientBriefing({ client: latam, campaigns: [], pairs: [], rules, quotes, now: NOW });
    expect(b.rules.map((r) => r.sourceId)).toEqual(['smiles-conteudo']);
    expect(b.milheiro).toEqual([{ program: 'smiles', name: 'Smiles', median30d: 17, quotes: 2 }]);
    expect(b.headline).toMatch(/^Semana sem campanha nova/);
  });

  it('painel trimestral: campanhas e participação nas notas do conjunto do cliente', () => {
    expect(brtQuarter('2026-10-01T02:00:00Z')).toBe('2026-T3');
    const p = quarterPanel({ client: latam, campaigns: all, now: NOW });
    expect(p.quarter).toBe('2026-T4');
    const smiles = p.programs.find((x) => x.program === 'smiles')!;
    expect(smiles).toMatchObject({ campaigns: 2, maxBonus: 100, strongOffers: 2, own: false });
    expect(p.programs.find((x) => x.program === 'latampass')!.own).toBe(true);
    expect(p.shareOfVoice.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 1);
    expect(p.shareOfVoice[0]!.program).toBe('smiles');
  });
});

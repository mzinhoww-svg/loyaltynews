import { describe, expect, it } from 'vitest';
import { bonusConfiavel, clusterSignals, leituraDoBonus } from '../cluster';
import type { CampaignSignal } from '../types';

const sinal = (id: string, observedAt: string, bonusPct: number | null, official = false): CampaignSignal => ({
  id, sourceId: official ? 'smiles' : `blog-${id}`, official, url: `https://fonte.example/${id}`, title: 'Transferência bonificada para a Smiles', observedAt, precision: 'exact',
  kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct, allPartners: false, flash: false, validFrom: null, validTo: null, confidence: 1,
});

describe('bônus quando as leituras divergem (auditoria de 21/12/2026)', () => {
  it('a página oficial mais recente manda, mesmo com número menor', () => {
    const [c] = clusterSignals([sinal('a', '2026-12-17T12:00:00Z', 90), sinal('b', '2026-12-17T13:00:00Z', 80, true), sinal('c', '2026-12-17T14:00:00Z', 90)]);
    expect(c!.bonusPct).toBe(80);
    expect(c!.label).toContain('80%');
    expect(leituraDoBonus(c!).url).toBe('https://fonte.example/b');
  });
  it('sem oficial vale o mais citado e, no empate, o mais recente; nunca o maior', () => {
    expect(bonusConfiavel([{ bonusPct: 90, official: false }, { bonusPct: 80, official: false }, { bonusPct: 80, official: false }])).toBe(80);
    expect(bonusConfiavel([{ bonusPct: 90, official: false }, { bonusPct: 80, official: false }])).toBe(80);
    expect(bonusConfiavel([{ bonusPct: null, official: true }, { bonusPct: 80, official: false }])).toBe(80);
    expect(bonusConfiavel([{ bonusPct: null, official: false }])).toBeNull();
  });
  it('o link publicado é o da primeira leitura com o percentual mostrado', () => {
    const [c] = clusterSignals([sinal('a', '2026-12-17T12:00:00Z', 90), sinal('b', '2026-12-17T13:00:00Z', 80), sinal('d', '2026-12-17T15:00:00Z', 80)]);
    expect(c!.bonusPct).toBe(80);
    expect(leituraDoBonus(c!).url).toBe('https://fonte.example/b');
  });
});

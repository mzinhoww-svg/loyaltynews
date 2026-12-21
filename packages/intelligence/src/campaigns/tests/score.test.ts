import { describe, expect, it } from 'vitest';
import { campaignStatus, isRetroactive, offerScore, pairKey, situacaoAgora } from '../score';
import type { Campaign } from '../types';

let n = 0;
const camp = (firstSeenAt: string, bonusPct: number | null, extra: Partial<Campaign> = {}): Campaign => ({
  id: `c${n++}`, key: '', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct, allPartners: false, flash: false,
  firstSeenAt, firstSeenPrecision: 'day', lastSeenAt: firstSeenAt, validFrom: null, validTo: null, officialConfirmed: false,
  signals: [{ id: 's', sourceId: 'blog', official: false, url: 'https://x', title: 't', observedAt: firstSeenAt, precision: 'day', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct, allPartners: false, flash: false, validFrom: null, validTo: null, confidence: 1 }],
  label: '', ...extra,
});

describe('nota da oferta', () => {
  const hist = [camp('2026-02-01T12:00:00Z', 60), camp('2026-05-01T12:00:00Z', 80), camp('2026-08-01T12:00:00Z', 70), camp('2026-10-01T12:00:00Z', 90)];

  it('recorde em 12 meses: bônus acima do maior do par leva a parte cheia do bônus e o extra de recorde', () => {
    const c = camp('2026-12-07T12:00:00Z', 100, { validTo: '2026-12-14T23:59:00Z' });
    const s = offerScore(c, [...hist, c])!;
    expect(s).toMatchObject({ badge: 'recorde_12m', sample: 4, pairMax: 90, pairMean: 75, version: 'nota-v0' });
    expect(s.score).toBe(60 + 15 + 7);
  });

  it('abaixo da média, todos os cartões e relâmpago somam; compara só com campanhas ANTERIORES do mesmo par', () => {
    const c = camp('2026-12-07T12:00:00Z', 60, { allPartners: true, flash: true });
    const outroPar = camp('2026-11-01T12:00:00Z', 10, { destination: 'latampass' });
    const s = offerScore(c, [...hist, c, outroPar, camp('2026-12-20T12:00:00Z', 200)])!;
    expect(s.badge).toBe('abaixo_da_media');
    expect(s.sample).toBe(4);
    // 60% empata com 1 de 4 anteriores: 60 * 0,5/4 = 7,5; +10 todos os cartões, +3 duração estimada, +5 relâmpago
    expect(s.score).toBe(Math.round(7.5 + 10 + 3 + 5));
  });

  it('par sem histórico usa a escala absoluta e o selo "sem histórico"; sem % não tem nota', () => {
    const c = camp('2026-12-07T12:00:00Z', 50, { origin: 'c6' });
    expect(offerScore(c, [c])).toMatchObject({ badge: 'sem_historico', sample: 0, score: 33 });
    expect(offerScore(camp('2026-12-07T12:00:00Z', null), [])).toBeNull();
  });

  it('campanha de mais de 12 meses atrás não entra na amostra', () => {
    const velho = camp('2025-11-01T12:00:00Z', 300);
    const c = camp('2026-12-07T12:00:00Z', 100);
    expect(offerScore(c, [velho, ...hist, c])!.pairMax).toBe(90);
  });

  it('chave do par e situação: vigente pela data de fim; sem data, estimada por 3 dias (relâmpago 1 dia)', () => {
    expect(pairKey(camp('2026-12-07T12:00:00Z', 1))).toBe('transfer_bonus|livelo|smiles');
    expect(pairKey(camp('2026-12-07T12:00:00Z', 1, { origin: null, allPartners: true }))).toBe('transfer_bonus|*|smiles');
    const now = '2026-12-08T12:00:00Z';
    expect(campaignStatus({ firstSeenAt: '2026-12-01T00:00:00Z', validTo: '2026-12-09T02:59:00Z', flash: false }, now)).toBe('vigente');
    expect(campaignStatus({ firstSeenAt: '2026-12-01T00:00:00Z', validTo: '2026-12-05T00:00:00Z', flash: false }, now)).toBe('encerrada');
    expect(campaignStatus({ firstSeenAt: '2026-12-07T00:00:00Z', validTo: null, flash: false }, now)).toBe('vigente_estimada');
    expect(campaignStatus({ firstSeenAt: '2026-12-07T00:00:00Z', validTo: null, flash: true }, now)).toBe('encerrada');
  });

  it('vence no fim do dia declarado em Brasília, sem dia extra; situação gravada envelhece na leitura', () => {
    const c = { firstSeenAt: '2026-12-17T12:00:00Z', validTo: '2026-12-21T02:59:00.000Z', flash: false }; // até 20/12
    expect(campaignStatus(c, '2026-12-21T02:59:30Z')).toBe('vigente');
    expect(campaignStatus(c, '2026-12-21T03:00:00Z')).toBe('encerrada');
    expect(situacaoAgora({ status: 'vigente', validTo: c.validTo }, '2026-12-21T17:25:00Z')).toBe('encerrada');
    expect(situacaoAgora({ status: 'vigente', validTo: c.validTo }, '2026-12-20T17:25:00Z')).toBe('vigente');
    expect(situacaoAgora({ status: 'vigente_estimada', validTo: null }, '2026-12-21T17:25:00Z')).toBe('vigente_estimada');
  });

  it('retroativa só quando todas as leituras vêm da carga retroativa', () => {
    const c = camp('2026-01-01T00:00:00Z', 50);
    expect(isRetroactive(c)).toBe(false);
    c.signals[0]!.sourceId = 'retro:passageiro-de-primeira';
    expect(isRetroactive(c)).toBe(true);
  });
});

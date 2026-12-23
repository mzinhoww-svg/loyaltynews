import { describe, expect, it } from 'vitest';
import { aggressivenessIndex, isPublicPair, brtWeek, nextBonus, pairSummaries, partnershipMap, qualityGates, type StoredCampaign } from '../products';

let n = 0;
const sc = (firstSeenAt: string, bonusPct: number | null, extra: Partial<StoredCampaign> = {}): StoredCampaign => ({
  id: `c${n++}`, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', bonusPct,
  allPartners: false, flash: false, firstSeenAt, validTo: null, status: 'encerrada', score: 50, scoreBadge: null, retroactive: false,
  officialConfirmed: false, label: 'Livelo → Smiles', firstUrl: 'https://x/1', ...extra,
});
const NOW = '2026-12-08T15:00:00.000Z';

describe('próximo bônus provável', () => {
  it('sem número abaixo de 3 campanhas em 12 meses', () => {
    const r = nextBonus([sc('2026-10-01T12:00:00Z', 80), sc('2026-11-01T12:00:00Z', 100)], NOW);
    expect(r).toMatchObject({ probability: null, band: null, sample: 2, typicalBonus: 90 });
  });

  it('taxa pela frequência do par: 6 campanhas em 365 dias dão cerca de 39% em 30 dias (faixa média)', () => {
    const pair = ['2025-12-20', '2026-02-10', '2026-04-10', '2026-06-10', '2026-08-10', '2026-10-10'].map((d) => sc(`${d}T12:00:00Z`, 80));
    const r = nextBonus(pair, NOW);
    expect(r.sample).toBe(6);
    expect(r.spanDays).toBe(353);
    expect(r.probability).toBeCloseTo(1 - Math.exp((-6 / 353) * 30), 2);
    expect(r.band).toBe('media');
  });

  it('janela mínima de 90 dias evita chance inflada em par recém-visto', () => {
    const pair = ['2026-11-20', '2026-11-28', '2026-12-05'].map((d) => sc(`${d}T12:00:00Z`, 50));
    expect(nextBonus(pair, NOW).spanDays).toBe(90);
  });
});

describe('histórico por par', () => {
  it('resume 12 meses, marca a vigente diante da média e ignora "other"', () => {
    const all = [
      sc('2026-03-01T12:00:00Z', 60), sc('2026-06-01T12:00:00Z', 80),
      sc('2026-12-07T12:00:00Z', 100, { status: 'vigente', score: 80 }),
      sc('2025-06-01T12:00:00Z', 200),
      sc('2026-12-01T12:00:00Z', null, { kind: 'other', pairKey: 'other|?|?' }),
    ];
    const [p, ...resto] = pairSummaries(all, NOW);
    expect(resto).toHaveLength(0);
    expect(p).toMatchObject({ pairKey: 'transfer_bonus|livelo|smiles', count12m: 3, mean12m: 80, max12m: 100, label: 'Transferência: Livelo → Smiles' });
    expect(p!.current).toMatchObject({ bonusPct: 100, vsMean: 'acima', score: 80 });
    expect(p!.last?.bonusPct).toBe(100);
  });
});

describe('índice de agressividade', () => {
  it('soma as notas da semana por programa sobre a semana mais forte das últimas 12', () => {
    const all = [
      sc('2026-11-03T12:00:00Z', 80, { score: 100 }),
      sc('2026-11-04T12:00:00Z', 80, { score: 100 }),
      sc('2026-12-07T12:00:00Z', 100, { score: 70, allPartners: true }),
      sc('2026-12-08T10:00:00Z', 50, { destination: 'latampass', pairKey: 'transfer_bonus|livelo|latampass', score: 40, flash: true }),
    ];
    // Conta a última semana COMPLETA: na segunda-feira seguinte o ranking mostra a semana que acabou, não uma semana vazia.
    const r = aggressivenessIndex([...all, sc('2026-12-14T09:00:00Z', 90, { score: 90 })], '2026-12-14T12:00:00.000Z');
    expect(r.week).toBe('2026-12-07');
    expect(r.base).toBe(200);
    expect(r.weeksObserved).toBe(3);
    expect(r.rows.map((x) => [x.program, x.index, x.rank])).toEqual([['smiles', 35, 1], ['latampass', 20, 2]]);
    expect(r.rows[0]).toMatchObject({ allPartners: 1, campaigns: 1, meanBonus: 100 });
    expect(r.rows[1]!.flash).toBe(1);
  });

  it('semana de São Paulo: domingo 23h em Brasília ainda é a semana anterior', () => {
    expect(brtWeek('2026-12-07T01:30:00Z')).toBe('2026-11-30');
    expect(brtWeek('2026-12-07T03:30:00Z')).toBe('2026-12-07');
  });

  it('portão: índice só vai a público com 4 semanas; pares sem amostra viram nota', () => {
    const all = [sc('2026-12-07T12:00:00Z', 100)];
    const g = qualityGates({ index: aggressivenessIndex(all, NOW), pairs: pairSummaries(all, NOW) });
    expect(g.indexPublic).toBe(false);
    expect(g.notes).toHaveLength(2);
    const many = ['2026-11-10', '2026-11-17', '2026-11-24', '2026-12-01', '2026-12-07'].map((d) => sc(`${d}T12:00:00Z`, 80));
    expect(qualityGates({ index: aggressivenessIndex(many, NOW), pairs: pairSummaries(many, NOW) })).toEqual({ indexPublic: true, notes: [] });
  });
});

describe('mapa de parcerias', () => {
  it('liga origem e destino de transferências, marca par novo no mês e par silencioso; paridade fica vazia', () => {
    const all = [
      sc('2026-01-10T12:00:00Z', 70), sc('2026-11-10T12:00:00Z', 90),
      sc('2026-12-02T12:00:00Z', 30, { origin: 'esfera', pairKey: 'transfer_bonus|esfera|smiles' }),
      sc('2026-03-02T12:00:00Z', 50, { origin: 'itau', destination: 'latampass', pairKey: 'transfer_bonus|itau|latampass' }),
      sc('2026-12-01T12:00:00Z', 100, { kind: 'points_purchase', origin: null, pairKey: 'points_purchase|?|smiles' }),
    ];
    const m = partnershipMap(all, NOW);
    expect(m.month).toBe('2026-12');
    expect(m.edges).toHaveLength(3);
    const ls = m.edges.find((e) => e.origin === 'livelo')!;
    expect(ls).toMatchObject({ count12m: 2, lastBonus: 90, newThisMonth: false, silent: false, parity: null });
    expect(m.edges.find((e) => e.origin === 'esfera')!.newThisMonth).toBe(true);
    expect(m.edges.find((e) => e.origin === 'itau')!.silent).toBe(true);
  });

  it('paridade só da tabela curada: liga ao par existente e cria par sem bônus registrado', () => {
    const p = (origin: string, destination: string) => ({ origin, destination, pointsFrom: 1, milesTo: 1, sourceUrl: 'https://regulamento.example/x', verifiedAt: '2026-12-01T00:00:00Z' });
    const m = partnershipMap([sc('2026-11-10T12:00:00Z', 90)], NOW, [p('livelo', 'smiles'), p('bb', 'azul')]);
    expect(m.edges.find((e) => e.origin === 'livelo')!.parity).toMatchObject({ pointsFrom: 1, milesTo: 1 });
    expect(m.edges.find((e) => e.origin === 'bb')).toMatchObject({ count12m: 0, lastAt: null, firstAt: null, silent: false, newThisMonth: false });
  });
});

describe('par sem duplicata (defeito da página pública, 08/12/2026)', () => {
  it('compra de pontos anunciada por bancos diferentes e chave gravada antiga caem no mesmo par; rótulos não se repetem', () => {
    const all = [
      sc('2026-11-01T12:00:00Z', 50, { kind: 'points_purchase', origin: 'livelo', destination: 'smiles', pairKey: 'points_purchase|livelo|smiles' }),
      sc('2026-11-10T12:00:00Z', 60, { kind: 'points_purchase', origin: null, destination: 'smiles', pairKey: 'points_purchase|?|smiles' }),
      sc('2026-11-20T12:00:00Z', 80, { kind: 'transfer_bonus', origin: null, allPartners: true, destination: 'smiles', pairKey: 'transfer_bonus|*|smiles' }),
      sc('2026-11-25T12:00:00Z', 70, { kind: 'transfer_bonus', origin: null, allPartners: false, destination: 'smiles', pairKey: 'transfer_bonus|?|smiles' }),
    ];
    const ps = pairSummaries(all, NOW);
    const compra = ps.find((p) => p.kind === 'points_purchase')!;
    expect(compra).toMatchObject({ pairKey: 'points_purchase|*|smiles', count12m: 2, label: 'Compra de pontos: Smiles' });
    const labels = ps.map((p) => p.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toContain('Transferência: origem não informada → Smiles');
  });
});

describe('origem do par com campanha "todos os parceiros" (auditoria de 21/12/2026)', () => {
  it('o par mantém a origem e o rótulo dele quando a campanha mais recente é de todos os parceiros', () => {
    const all = [
      sc('2026-06-01T12:00:00Z', 70),
      sc('2026-12-05T12:00:00Z', 80, { origin: null, allPartners: true, pairKey: 'transfer_bonus|*|smiles', status: 'vigente', validTo: '2026-12-11T02:59:00Z' }),
    ];
    const p = pairSummaries(all, NOW).find((x) => x.pairKey === 'transfer_bonus|livelo|smiles')!;
    expect(p).toMatchObject({ origin: 'livelo', destination: 'smiles', label: 'Transferência: Livelo → Smiles', current: { bonusPct: 80, allPartners: true } });
  });
});

describe('par público (auditoria de 08/12/2026)', () => {
  it('só transferência com origem e destino conhecidos e campanha em 12 meses', () => {
    expect(isPublicPair({ kind: 'transfer_bonus', pairKey: 'transfer_bonus|livelo|azul', count12m: 3 })).toBe(true);
    expect(isPublicPair({ kind: 'transfer_bonus', pairKey: 'transfer_bonus|*|smiles', count12m: 3 })).toBe(true);
    expect(isPublicPair({ kind: 'transfer_bonus', pairKey: 'transfer_bonus|?|smiles', count12m: 9 })).toBe(false);
    expect(isPublicPair({ kind: 'transfer_bonus', pairKey: 'transfer_bonus|esfera|?', count12m: 9 })).toBe(false);
    expect(isPublicPair({ kind: 'transfer_bonus', pairKey: 'transfer_bonus|brb|livelo', count12m: 0 })).toBe(false);
    expect(isPublicPair({ kind: 'accrual', pairKey: 'accrual|*|esfera', count12m: 8 })).toBe(false);
  });
  it('destino não identificado não vira "todos os parceiros" no rótulo', () => {
    const ps = pairSummaries([sc('2026-11-20T12:00:00Z', 50, { kind: 'transfer_bonus', origin: 'esfera', destination: null, pairKey: 'transfer_bonus|esfera|?' })], NOW);
    expect(ps[0]!.label).toBe('Transferência: Esfera → destino não informado');
  });
});

describe('intervalo e dias desde a última saem do cálculo único (o mesmo de /campanhas)', () => {
  const par = { kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', pairKey: 'transfer_bonus|livelo|smiles', status: 'encerrada' } as const;
  const de = (dia: string, extra = {}) => sc(`${dia}T12:00:00Z`, 80, { ...par, ...extra });
  it('usa os 24 meses da previsão, não só os últimos 12', () => {
    // 24 meses: intervalos 10, 10, 10 e depois 300, 20, 20 (mediana 15); só 12 meses daria 20
    const cs = [de('2025-06-01'), de('2025-06-11'), de('2025-06-21'), de('2025-07-01'), de('2026-04-27'), de('2026-05-17'), de('2026-06-06')];
    const p = pairSummaries(cs, NOW).find((x) => x.pairKey === par.pairKey)!;
    expect(p.previsao!.mediana).toBe(15);
    expect(p.typicalGapDays).toBe(p.previsao!.mediana);
    expect(p.daysSinceLast).toBe(p.previsao!.diasDesdeUltima);
  });
  it('conta dias de calendário em São Paulo, não blocos de 24 h', () => {
    // 23h de 30/11 em São Paulo até 1h de 02/12: 26 horas corridas, dois dias de calendário
    const [p] = pairSummaries([sc('2026-12-01T02:00:00Z', 80, par)], '2026-12-02T04:00:00Z');
    expect(p!.daysSinceLast).toBe(2);
  });
  it('com campanha no ar mantém o mesmo intervalo; a que começou hoje conta como 0 dias', () => {
    const antes = [de('2026-10-01'), de('2026-10-21'), de('2026-11-10')];
    const hoje = NOW.slice(0, 10);
    const cs = [...antes, sc(`${hoje}T04:00:00Z`, 80, { ...par, status: 'vigente' })];
    const p = pairSummaries(cs, NOW).find((x) => x.pairKey === par.pairKey)!;
    expect(p.typicalGapDays).toBe(20);
    expect(p.daysSinceLast).toBe(0);
  });
});

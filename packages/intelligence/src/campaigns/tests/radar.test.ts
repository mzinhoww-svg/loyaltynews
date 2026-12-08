import { describe, it, expect } from 'vitest';
import {
  RuleExtractor, buildRadar, clusterSignals, detectCounterMoves, extractSignals, fitModel, itemsFromArticles, monthCalendar, transferCoverage, vigenciaOn,
  type CollectedItem, type TacticalFeedback,
} from '../index';

// Hora de Brasília → ISO (BRT = UTC−3)
const brt = (d: string, hm = '09:00'): string => new Date(`${d}T${hm}:00-03:00`).toISOString();
let n = 0;
const item = (title: string, at: string | null, sourceId = 'passageiro-de-primeira', tier: 'primary' | 'secondary' = 'secondary'): CollectedItem => ({
  sourceId, sourceTier: tier, url: `https://exemplo.test/${sourceId}/${++n}`, title, publishedAt: at, fetchedAt: at ?? brt('2026-12-07', '12:00'),
});

describe('extração por regras (títulos reais do Passageiro de Primeira, 07/12/2026)', () => {
  const x = new RuleExtractor();
  it('Itaú → Azul 100%', () => {
    const s = x.extract(item('Azul Fidelidade oferece até 100% de bônus nas transferências de pontos do Itaú', brt('2026-12-07', '08:40')))!;
    expect(s).toMatchObject({ kind: 'transfer_bonus', origin: 'itau', destination: 'azul', beneficiary: 'azul', bonusPct: 100, precision: 'exact' });
  });
  it('Sicredi → Smiles 70%', () => {
    expect(x.extract(item('Transfira pontos Sicredi para Smiles com até 70% bônus', brt('2026-12-07')))).toMatchObject({ kind: 'transfer_bonus', origin: 'sicredi', destination: 'smiles', beneficiary: 'gol', bonusPct: 70 });
  });
  it('Inter Loop → Azul 120%', () => {
    expect(x.extract(item('Azul Fidelidade oferece até 120% de bônus nas transferências de pontos do Inter Loop', brt('2026-12-07')))).toMatchObject({ origin: 'inter', destination: 'azul', bonusPct: 120 });
  });
  it('ALL Accor fica fora dos grupos aéreos', () => {
    const s = x.extract(item('ALL Accor lança promoção com 5.000 pontos bônus e sem estadia mínima', brt('2026-12-07')))!;
    expect(s.beneficiary).toBeNull();
    expect(s.origin).toBe('all');
  });
  it('"todos os cartões", relâmpago e "até hoje"', () => {
    const s = x.extract(item('LATAM Pass: bônus de 90% na transferência de todos os cartões, só hoje', brt('2026-12-07', '13:00')))!;
    expect(s).toMatchObject({ beneficiary: 'latam', allPartners: true, flash: true, origin: null, bonusPct: 90 });
    expect(s.validTo).toBe(brt('2026-12-07', '23:59'));
  });
  it('data "até 15/01" vira o ano seguinte em dezembro', () => {
    expect(x.extract(item('Livelo oferece 80% de bônus para LATAM Pass até 15/01', brt('2026-12-20')))!.validTo).toBe(brt('2027-01-15', '23:59'));
  });
  it('sem hora na fonte = precisão de dia; sem data = hora da coleta', () => {
    expect(x.extract(item('Smiles com 60% de bônus na compra de milhas', '2026-12-07T00:00:00Z'))!.precision).toBe('day');
    expect(x.extract(item('Smiles com 60% de bônus na compra de milhas', null))!.precision).toBe('fetched');
  });
  it('notícia sem campanha não vira sinal', () => {
    expect(x.extract(item('Gol anuncia nova rota para Lisboa', brt('2026-12-07')))).toBeNull();
  });
});

describe('consolidação', () => {
  it('blogs e página oficial do mesmo movimento viram uma campanha; o relógio é a primeira publicação', () => {
    const cs = clusterSignals(extractSignals([
      item('Livelo dá até 100% de bônus para Smiles', brt('2026-12-07', '09:00')),
      item('Transferência Livelo Smiles com 100% de bônus', brt('2026-12-07', '09:25'), 'melhores-destinos'),
      item('Livelo e Smiles: 100% de bônus até 10/12', brt('2026-12-07', '10:10'), 'smiles-conteudo', 'primary'),
    ]));
    expect(cs).toHaveLength(1);
    expect(cs[0]).toMatchObject({ firstSeenAt: brt('2026-12-07', '09:00'), officialConfirmed: true, validTo: brt('2026-12-10', '23:59') });
  });
});

/** Histórico sintético: a LATAM costuma responder a campanhas agressivas da Smiles em poucas horas, com bônus para todos os cartões. */
function history(): CollectedItem[] {
  const out: CollectedItem[] = [];
  for (let w = 0; w < 8; w++) {
    const d = new Date(Date.UTC(2026, 9, 1 + w * 7)).toISOString().slice(0, 10);
    out.push(item(`Livelo oferece até 100% de bônus para Smiles até ${d.slice(8, 10)}/${d.slice(5, 7)}`, brt(d, '09:00')));
    if (w % 4 !== 3) out.push(item('LATAM Pass: 90% de bônus na transferência de todos os cartões, só hoje', brt(d, `1${w % 3 + 2}:00`), 'pontos-pra-voar'));
    out.push(item('Azul: compra de pontos com 40% de desconto', brt(d.replace(/-0?1$/, '-04'), '11:00'), 'mestre-das-milhas'));
  }
  return out;
}

describe('contra-ataque tático', () => {
  it('Livelo→Smiles às 9h e LATAM "todos os cartões" às 13h: alta probabilidade de ser resposta', () => {
    const items = [item('Livelo oferece até 100% de bônus para Smiles', brt('2026-12-07', '09:00')), item('LATAM Pass: 90% de bônus na transferência de todos os cartões, só hoje', brt('2026-12-07', '13:00'), 'pontos-pra-voar')];
    const cs = clusterSignals(extractSignals(items));
    const m = fitModel(cs, [], brt('2026-12-07', '18:00'));
    const cm = detectCounterMoves(cs, m);
    expect(cm).toHaveLength(1);
    expect(cm[0]!.trigger.beneficiary).toBe('gol');
    expect(cm[0]!.response.beneficiary).toBe('latam');
    expect(cm[0]!.lagH).toBe(4);
    expect(cm[0]!.probability).toBeGreaterThan(0.6);
    expect(cm[0]!.why[0]!.feature).toBeDefined();
  });

  it('campanha de rotina do rival dias depois não é contra-ataque', () => {
    const cs = clusterSignals(extractSignals([item('Livelo oferece até 100% de bônus para Smiles', brt('2026-12-01')), item('Azul: compra de pontos com 30% de desconto', brt('2026-12-04'))]));
    expect(detectCounterMoves(cs, fitModel(cs, [], brt('2026-12-07')))).toHaveLength(0);
  });

  it('o rótulo do editor muda o modelo (aprende, não é regra fixa)', () => {
    const items = [item('Livelo oferece até 100% de bônus para Smiles', brt('2026-12-07', '09:00')), item('Azul: compra de pontos com 40% de desconto', brt('2026-12-07', '20:00'))];
    const cs = clusterSignals(extractSignals(items));
    const now = brt('2026-12-08');
    const before = detectCounterMoves(cs, fitModel(cs, [], now), [], 0)[0]!.probability;
    const fb: TacticalFeedback[] = [{ triggerId: cs[0]!.id, responseId: cs[1]!.id, tactical: false, by: 'editor', at: now }];
    const after = detectCounterMoves(cs, fitModel(cs, fb, now), fb, 0)[0]!.probability;
    expect(after).toBeLessThan(before);
  });
});

describe('aprendizado com o histórico e previsão', () => {
  it('estima a propensão da LATAM responder à Smiles e prevê a resposta enquanto a janela está aberta', () => {
    const items = [...history(), item('Livelo oferece até 100% de bônus para Smiles', brt('2026-12-07', '09:00'))];
    const r = buildRadar({ items, now: brt('2026-12-07', '11:00'), perspective: 'latam' });
    const pair = r.model.pairs.find((p) => p.trigger === 'gol' && p.responder === 'latam')!;
    expect(pair.alpha).toBeGreaterThan(pair.beta);
    expect(pair.lagsH.length).toBeGreaterThanOrEqual(5);
    const f = r.forecasts.find((x) => x.kind === 'response' && x.responder === 'latam');
    expect(f).toBeDefined();
    expect(f!.probability).toBeGreaterThan(0.4);
    expect(r.forecasts.filter((x) => x.kind === 'next_move')).toHaveLength(3);
  });
});

describe('agenda do mês, vigência e cobertura', () => {
  const items = [
    item('Livelo oferece até 100% de bônus para Smiles até 10/12', brt('2026-12-07', '09:00')),
    item('LATAM Pass: 90% de bônus na transferência de todos os cartões, só hoje', brt('2026-12-07', '13:00')),
    item('Azul Fidelidade oferece até 120% de bônus nas transferências de pontos do Inter Loop', brt('2026-12-07')),
    item('Esfera: compre pontos com 50% de desconto até 03/12', brt('2026-11-28')),
  ];
  const r = buildRadar({ items, now: brt('2026-12-07', '18:00'), perspective: 'latam' });

  it('plota cada campanha na faixa do programa, com início, fim e fim estimado quando a fonte não diz', () => {
    expect(r.calendar.days).toHaveLength(31);
    const smiles = r.calendar.lanes.find((l) => l.lane === 'SMILES')!.bars[0]!;
    expect(smiles).toMatchObject({ startDay: '2026-12-07', endDay: '2026-12-10', endEstimated: false, firstSeenTime: '09:00' });
    const latam = r.calendar.lanes.find((l) => l.lane === 'LATAM')!.bars[0]!;
    expect(latam.tactical?.probability).toBeGreaterThan(0.5);
    expect(r.calendar.lanes.find((l) => l.lane === 'AZUL')!.bars[0]!.endEstimated).toBe(true);
    expect(r.calendar.lanes.find((l) => l.lane === 'ESFERA')!.bars[0]).toMatchObject({ startDay: '2026-12-01', endDay: '2026-12-03' });
  });

  it('vigência: vencida sai de "hoje"; sem término é (n/c); a própria LATAM não é ameaça', () => {
    const esfera = r.campaigns.find((c) => c.origin === 'esfera')!;
    expect(vigenciaOn(esfera, '2026-12-07')).toBe('vencida');
    expect(r.today.find((t) => t.campaign.id === esfera.id)).toBeUndefined();
    expect(r.today.find((t) => t.campaign.destination === 'azul')!.vigencia).toBe('nc');
    expect(r.today.find((t) => t.campaign.beneficiary === 'latam')!.ameaca).toBe('propria');
    expect(r.today.find((t) => t.campaign.destination === 'smiles')!.ameaca).not.toBe('baixa');
  });

  it('cobertura 12 × 3: "todos os cartões" cobre todas as origens; o resto é lacuna explícita, nunca "sem oferta"', () => {
    const cov = transferCoverage(r.campaigns, '2026-12-07');
    expect(cov).toHaveLength(36);
    expect(cov.filter((c) => c.program === 'latampass').every((c) => c.state === 'ativa')).toBe(true);
    expect(cov.find((c) => c.program === 'smiles' && c.origin === 'livelo')!.state).toBe('ativa');
    expect(cov.find((c) => c.program === 'azul' && c.origin === 'inter')!.state).toBe('nc');
    expect(cov.find((c) => c.program === 'azul' && c.origin === 'livelo')!.state).toBe('nao_vista');
  });

  it('monthCalendar recorta campanhas que atravessam o mês', () => {
    const cal = monthCalendar(r.campaigns, '2026-11', r.model);
    expect(cal.lanes.find((l) => l.lane === 'ESFERA')!.bars[0]).toMatchObject({ startDay: '2026-11-28', endDay: '2026-11-30' });
  });
});

describe('ponte com o coletor', () => {
  it('lê as evidências da caixa de pautas, sem repetir endereço, e marca oficial só a página do programa', () => {
    const ev = (sourceId: string, url: string, title: string) => ({ sourceId, url, title, publishedAt: brt('2026-12-07'), fetchedAt: brt('2026-12-07', '10:00'), text: 'x'.repeat(1000) });
    const items = itemsFromArticles([
      { evidences: [ev('passageiro-de-primeira', 'https://a.test/1', 'A'), ev('smiles-conteudo', 'https://b.test/1', 'B')] },
      { evidences: [ev('passageiro-de-primeira', 'https://a.test/1', 'A')] },
    ]);
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.sourceTier)).toEqual(['secondary', 'primary']);
    expect(items[0]!.summary).toHaveLength(400);
  });
});

describe('métricas de desempenho', () => {
  it('backtest sem olhar o futuro: a LATAM responde à Smiles em 6 de 8 semanas, e o modelo acerta melhor que moeda', () => {
    const r = buildRadar({ items: history(), now: brt('2026-12-07') });
    expect(r.metrics.coleta.campanhas).toBe(r.campaigns.length);
    expect(r.metrics.previsao.avaliadas).toBeGreaterThan(0);
    expect(r.metrics.previsao.brier!).toBeLessThan(0.25);
  });
  it('precisão do contra-ataque vem do rótulo do editor', () => {
    const items = [item('Livelo oferece até 100% de bônus para Smiles', brt('2026-12-07', '09:00')), item('LATAM Pass: 90% de bônus na transferência de todos os cartões, só hoje', brt('2026-12-07', '13:00'))];
    const base = buildRadar({ items, now: brt('2026-12-08') });
    const cm = base.counterMoves[0]!;
    const fb: TacticalFeedback[] = [{ triggerId: cm.trigger.id, responseId: cm.response.id, tactical: true, by: 'u1', at: brt('2026-12-08') }];
    const r = buildRadar({ items, now: brt('2026-12-08'), feedback: fb });
    expect(r.metrics.contraAtaque).toMatchObject({ rotulados: 1, confirmados: 1, precisao: 1, revocacao: 1 });
  });
});

describe('auditoria de 08/12/2026: lembretes, resumos e transferência sem bônus', () => {
  it('"acaba hoje" com o mesmo bônus 4 dias depois é a mesma campanha (Itaú → LATAM Pass 25%, 11/11 e 15/11)', () => {
    const cs = clusterSignals(extractSignals([
      item('LATAM Pass: 25% de bônus na transferência de pontos do Itaú e Credicard', brt('2026-11-11', '10:03')),
      item('Acaba hoje: LATAM Pass 25% de bônus na transferência de pontos Itaú', brt('2026-11-15', '10:00'), 'pontos-pra-voar'),
    ]));
    expect(cs).toHaveLength(1);
    expect(cs[0]!.signals).toHaveLength(2);
  });
  it('bônus diferente dias depois é campanha nova; mesmo bônus uma semana depois também', () => {
    const cs = clusterSignals(extractSignals([
      item('Azul Fidelidade oferece até 120% de bônus nas transferências da Livelo', brt('2026-11-16')),
      item('Azul Fidelidade oferece até 130% de bônus nas transferências da Livelo', brt('2026-11-19')),
      item('Azul Fidelidade oferece até 130% de bônus nas transferências da Livelo', brt('2026-11-27')),
    ]));
    expect(cs).toHaveLength(3);
  });
  it('resumo do dia, pontos + dinheiro e anúncio de parceria não viram campanha', () => {
    const x = new RuleExtractor();
    expect(x.extract(item('Radar PPV: resumo das promoções de acúmulo e transferência de pontos do dia 11 de novembro', brt('2026-11-11')))).toBeNull();
    expect(x.extract(item('Pontos + dinheiro: transferência Livelo para Azul Fidelidade com milheiro a partir de R$ 11,83', brt('2026-09-08')))).toBeNull();
    expect(x.extract(item('Livelo e Nubank anunciam parceria para ampliar acesso a pontos e transferência', brt('2026-10-13')))).toBeNull();
  });
  it('transferência sem percentual fica fora, inclusive leitura gravada antes da regra', () => {
    const cs = clusterSignals([{ id: 'a', sourceId: 's', official: false, url: 'https://x.test/a', title: 'Livelo e Nubank: transferência de pontos', observedAt: brt('2026-10-13'), precision: 'exact', kind: 'transfer_bonus', origin: 'livelo', destination: 'nubank', beneficiary: null, bonusPct: null, allPartners: false, flash: false, validFrom: null, validTo: null, confidence: 0.5 }]);
    expect(cs).toHaveLength(0);
  });
});

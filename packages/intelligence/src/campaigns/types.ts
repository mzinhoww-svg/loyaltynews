import type { AirlineGroup } from './programs';

export type CampaignKind =
  | 'transfer_bonus'   // transferência bonificada (hub/banco → aérea)
  | 'points_purchase'  // compra de pontos/milhas com desconto ou bônus
  | 'club'             // clube de assinatura (Clube Smiles, Clube LATAM Pass, Clube Azul...)
  | 'award_sale'       // promoção de resgate (passagens com menos milhas)
  | 'accrual'          // acúmulo turbinado (pontos por real/dólar, parceiros de varejo)
  | 'other';

/** Precisão do horário: `exact` = a fonte deu hora; `day` = só a data; `fetched` = só sabemos quando coletamos. */
export type TimePrecision = 'exact' | 'day' | 'fetched';

/** Item coletado, na forma mínima que o radar precisa (vem da evidência do coletor: título + resumo curto + link + datas). */
export interface CollectedItem {
  sourceId: string;
  /** 'primary' = fonte oficial do programa; 'secondary' = blog/imprensa. */
  sourceTier?: 'primary' | 'secondary';
  url: string;
  title: string;
  summary?: string;
  publishedAt: string | null;
  fetchedAt: string;
}

/** Uma leitura de campanha extraída de um item. Guarda só fatos curtos, nunca o texto da página. */
export interface CampaignSignal {
  id: string;
  sourceId: string;
  official: boolean;
  url: string;
  title: string;
  observedAt: string;
  precision: TimePrecision;
  kind: CampaignKind;
  /** Programa que paga o bônus / de onde saem os pontos (null = vários ou não identificado). */
  origin: string | null;
  /** Programa que recebe (em transferência) ou que faz a campanha. */
  destination: string | null;
  /** Grupo aéreo favorecido. null = campanha sem grupo aéreo (ex.: hub ↔ varejo). */
  beneficiary: AirlineGroup | null;
  bonusPct: number | null;
  /** "para todos os cartões / todos os bancos": sinal típico de resposta tática ampla. */
  allPartners: boolean;
  /** relâmpago, só hoje, por poucas horas. */
  flash: boolean;
  validFrom: string | null;
  validTo: string | null;
  /** 0..1: quanto o extrator confia que isto é mesmo uma campanha. */
  confidence: number;
}

/** Campanha consolidada: várias leituras (blogs + oficial) do mesmo movimento. */
export interface Campaign {
  id: string;
  key: string;
  kind: CampaignKind;
  origin: string | null;
  destination: string | null;
  beneficiary: AirlineGroup | null;
  bonusPct: number | null;
  allPartners: boolean;
  flash: boolean;
  /** Primeira vez que alguém publicou: é o relógio do radar. */
  firstSeenAt: string;
  firstSeenPrecision: TimePrecision;
  lastSeenAt: string;
  validFrom: string | null;
  validTo: string | null;
  officialConfirmed: boolean;
  signals: CampaignSignal[];
  label: string;
}

/** Rótulo do editor sobre um par (gatilho → resposta): é o que ensina o motor. */
export interface TacticalFeedback {
  triggerId: string;
  responseId: string;
  tactical: boolean;
  by: string;
  at: string;
}

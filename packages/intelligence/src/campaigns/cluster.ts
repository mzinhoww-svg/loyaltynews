// Consolidação: várias leituras (blog às 9h, outro blog às 9h20, página oficial às 10h) do mesmo movimento viram UMA campanha,
// cujo relógio é a PRIMEIRA publicação. O id é estável entre reconstruções (o rótulo do editor aponta para ele).
import { createHash } from 'node:crypto';
import { brtDay } from './extract';
import { GROUP_LABEL, programById } from './programs';
import type { Campaign, CampaignSignal } from './types';

/** Leituras do mesmo movimento caem dentro desta janela a partir da primeira (blogs repercutem em horas, às vezes no dia seguinte). */
export const SAME_CAMPAIGN_WINDOW_MS = 48 * 3_600_000;

const keyOf = (s: CampaignSignal): string => [s.kind, s.origin ?? (s.allPartners ? '*' : '?'), s.destination ?? '?'].join('|');

const KIND_LABEL: Record<Campaign['kind'], string> = {
  transfer_bonus: 'Transferência bonificada', points_purchase: 'Compra de pontos', club: 'Clube', award_sale: 'Promoção de resgate', accrual: 'Acúmulo turbinado', other: 'Campanha',
};

export function campaignLabel(c: Pick<Campaign, 'kind' | 'origin' | 'destination' | 'bonusPct' | 'allPartners' | 'beneficiary'>): string {
  const name = (id: string | null): string => (id ? programById(id)?.name ?? id : '?');
  const pct = c.bonusPct !== null ? ` ${c.bonusPct}%` : '';
  if (c.kind === 'transfer_bonus') {
    const from = c.allPartners ? 'todos os parceiros' : name(c.origin);
    return `${KIND_LABEL[c.kind]}${pct}: ${from} → ${name(c.destination)}`;
  }
  const who = c.destination ? name(c.destination) : c.beneficiary ? GROUP_LABEL[c.beneficiary] : name(c.origin);
  return `${KIND_LABEL[c.kind]}${pct}: ${who}${c.allPartners ? ' (todos os cartões)' : ''}`;
}

const PRECISION_RANK = { exact: 0, day: 1, fetched: 2 } as const;

export function clusterSignals(signals: CampaignSignal[]): Campaign[] {
  const sorted = [...signals].sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  const open = new Map<string, Campaign>();
  const all: Campaign[] = [];
  for (const s of sorted) {
    const key = keyOf(s);
    const cur = open.get(key);
    const t = Date.parse(s.observedAt);
    if (cur && t - Date.parse(cur.firstSeenAt) <= SAME_CAMPAIGN_WINDOW_MS) {
      cur.signals.push(s);
      cur.lastSeenAt = s.observedAt;
      if (s.bonusPct !== null && (cur.bonusPct === null || s.bonusPct > cur.bonusPct)) cur.bonusPct = s.bonusPct;
      cur.allPartners ||= s.allPartners;
      cur.flash ||= s.flash;
      cur.officialConfirmed ||= s.official;
      if (s.validTo && (!cur.validTo || s.official)) cur.validTo = s.validTo;
      // um "só sabemos o dia" não pode roubar o relógio de uma leitura com hora exata do mesmo dia
      // (a leitura "só o dia" fica à meia-noite e por isso ordena antes; a primeira com hora exata no mesmo dia assume o relógio)
      if (PRECISION_RANK[s.precision] < PRECISION_RANK[cur.firstSeenPrecision] && brtDay(s.observedAt) === brtDay(cur.firstSeenAt)) {
        cur.firstSeenPrecision = s.precision;
        cur.firstSeenAt = s.observedAt;
      }
      cur.label = campaignLabel(cur);
      continue;
    }
    const c: Campaign = {
      id: createHash('sha256').update(`${key}\n${s.id}`).digest('hex').slice(0, 16),
      key, kind: s.kind, origin: s.origin, destination: s.destination, beneficiary: s.beneficiary,
      bonusPct: s.bonusPct, allPartners: s.allPartners, flash: s.flash,
      firstSeenAt: s.observedAt, firstSeenPrecision: s.precision, lastSeenAt: s.observedAt,
      validFrom: s.validFrom, validTo: s.validTo, officialConfirmed: s.official, signals: [s], label: '',
    };
    c.label = campaignLabel(c);
    open.set(key, c);
    all.push(c);
  }
  return all;
}

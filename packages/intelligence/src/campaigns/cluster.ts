// Consolidação: várias leituras (blog às 9h, outro blog às 9h20, página oficial às 10h) do mesmo movimento viram UMA campanha,
// cujo relógio é a PRIMEIRA publicação. O id é estável entre reconstruções (o rótulo do editor aponta para ele).
import { createHash } from 'node:crypto';
import { bonusDaLeitura, brtDay, isCampaignSignal } from './extract';
import { GROUP_LABEL, fold, programById } from './programs';
import { pairKey } from './score';
import type { Campaign, CampaignSignal } from './types';

/** Leituras do mesmo movimento caem dentro desta janela a partir da última leitura (blogs repercutem em horas, às vezes no dia seguinte). */
export const SAME_CAMPAIGN_WINDOW_MS = 48 * 3_600_000;
/**
 * Lembretes ("acaba hoje", "últimas horas", "segue valendo") saem 3 a 5 dias depois do anúncio com o MESMO bônus. Até este prazo a partir
 * da primeira leitura, mesmo bônus declarado (ou lembrete explícito) = mesma campanha. Antes contavam como campanha nova e inflavam o histórico
 * (ex.: Itaú → LATAM Pass 25% em 11/11 e "acaba hoje" em 15/11/2026 viravam duas).
 */
export const REMINDER_WINDOW_MS = 6 * 86_400_000;

/** A leitura `s` repete a campanha aberta `cur`? Janela curta desde a última leitura, vigência declarada, ou lembrete com o mesmo bônus. */
const REMINDER_RE = /\b(acaba|termina|encerra) (hoje|amanha)\b|\bultimas horas\b|\bultimo dia\b|\bsegue valendo\b|\bainda (da|vale)\b|\bprorroga/;

export function sameMovement(cur: Pick<Campaign, 'firstSeenAt' | 'lastSeenAt' | 'validTo' | 'bonusPct'>, s: Pick<CampaignSignal, 'observedAt' | 'bonusPct' | 'title'>): boolean {
  const t = Date.parse(s.observedAt);
  if (t - Date.parse(cur.lastSeenAt) <= SAME_CAMPAIGN_WINDOW_MS) return true;
  if (cur.validTo && t <= Date.parse(cur.validTo) && t - Date.parse(cur.firstSeenAt) <= 31 * 86_400_000) return true;
  const sameBonus = s.bonusPct !== null && s.bonusPct === cur.bonusPct;
  const reminder = REMINDER_RE.test(fold(s.title)) && (s.bonusPct === null || cur.bonusPct === null || s.bonusPct === cur.bonusPct);
  return (sameBonus || reminder) && t - Date.parse(cur.firstSeenAt) <= REMINDER_WINDOW_MS;
}

// mesma chave do histórico por par (score.ts): compra de pontos, clube, resgate e acúmulo agrupam pelo programa, não pelo banco que anunciou
const keyOf = (s: CampaignSignal): string => pairKey(s);

const KIND_LABEL: Record<Campaign['kind'], string> = {
  transfer_bonus: 'Transferência bonificada', points_purchase: 'Compra de pontos', club: 'Clube', award_sale: 'Promoção de resgate', accrual: 'Acúmulo turbinado', other: 'Campanha',
};

export function campaignLabel(c: Pick<Campaign, 'kind' | 'origin' | 'destination' | 'bonusPct' | 'allPartners' | 'beneficiary'>): string {
  const name = (id: string | null): string => (id ? programById(id)?.name ?? id : '?');
  const pct = c.bonusPct !== null ? ` ${c.bonusPct}%` : '';
  if (c.kind === 'transfer_bonus') {
    const from = c.allPartners ? 'todos os parceiros' : c.origin ? name(c.origin) : 'origem não informada';
    const to = c.destination ? name(c.destination) : 'destino não informado';
    return `${KIND_LABEL[c.kind]}${pct}: ${from} → ${to}`;
  }
  const who = c.destination ? name(c.destination) : c.beneficiary ? GROUP_LABEL[c.beneficiary] : name(c.origin);
  return `${KIND_LABEL[c.kind]}${pct}: ${who}${c.allPartners ? ' (todos os cartões)' : ''}`;
}

const PRECISION_RANK = { exact: 0, day: 1, fetched: 2 } as const;

/**
 * Bônus da campanha quando as leituras divergem: a página oficial mais recente manda; sem oficial, o percentual citado por mais leituras e,
 * no empate, o mais recente. Nunca o maior número lido (publicava 90% quando a fonte dizia "até 80%"). `signals` em ordem de observação.
 */
export function bonusConfiavel(signals: readonly Pick<CampaignSignal, 'bonusPct' | 'official'>[]): number | null {
  const lidos = signals.filter((s) => s.bonusPct !== null);
  const oficial = lidos.filter((s) => s.official).at(-1);
  if (oficial) return oficial.bonusPct;
  const votos = new Map<number, number>();
  for (const s of lidos) votos.set(s.bonusPct!, (votos.get(s.bonusPct!) ?? 0) + 1);
  const maximo = Math.max(0, ...votos.values());
  return lidos.filter((s) => votos.get(s.bonusPct!) === maximo).at(-1)?.bonusPct ?? null;
}

/** Leitura que sustenta o percentual publicado: a primeira com o mesmo bônus (o link da página leva ao número mostrado). */
export function leituraDoBonus(c: Pick<Campaign, 'signals' | 'bonusPct'>): CampaignSignal {
  const ordem = [...c.signals].sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  return ordem.find((s) => s.bonusPct === c.bonusPct && s.official) ?? ordem.find((s) => s.bonusPct === c.bonusPct) ?? ordem[0]!;
}

export function clusterSignals(signals: CampaignSignal[]): Campaign[] {
  // leituras gravadas antes da regra guardam desconto como bônus: o percentual é revisto pelo título antes de agrupar
  const revistas = signals.map((s) => { const b = bonusDaLeitura(s.title, s.kind, s.bonusPct); return b === s.bonusPct ? s : { ...s, bonusPct: b }; });
  const sorted = revistas.filter(isCampaignSignal).sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  const open = new Map<string, Campaign>();
  const all: Campaign[] = [];
  for (const s of sorted) {
    const key = keyOf(s);
    const cur = open.get(key);
    if (cur && sameMovement(cur, s)) {
      cur.signals.push(s);
      cur.lastSeenAt = s.observedAt;
      cur.bonusPct = bonusConfiavel(cur.signals);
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

// Anuário das campanhas (Motor do Intelligence, Fase 2, M2-4): o ano inteiro de campanhas de fidelidade em números, a partir das
// campanhas consolidadas. O motor recalcula o ano corrente (parcial) e, em janeiro e fevereiro, o ano anterior; a partir de 15/01 o
// ano anterior vira rascunho final para a redação (publicação em fevereiro, decisão do dono; patrocínio desligado).
import { PRODUCTS_VERSION, programName, type StoredCampaign } from './products';

const BRT = -3 * 3_600_000;
const yearOf = (iso: string) => new Date(Date.parse(iso) + BRT).getUTCFullYear();
const monthOf = (iso: string) => new Date(Date.parse(iso) + BRT).getUTCMonth();
const round1 = (x: number) => Math.round(x * 10) / 10;
const mean = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export interface Yearbook {
  year: number;
  version: string;
  /** parcial: ano em curso; rascunho: ano fechado antes de 15/01; final: ano fechado a partir de 15/01 (pronto para a redação). */
  stage: 'parcial' | 'rascunho' | 'final';
  totals: { campaigns: number; transfers: number; purchases: number; clubs: number; flash: number; allPartners: number; officialConfirmed: number; retroactiveShare: number };
  byMonth: number[];
  programs: Array<{ program: string; name: string; campaigns: number; meanBonus: number | null; maxBonus: number | null; strongOffers: number }>;
  records: Array<{ label: string; bonusPct: number; firstSeenAt: string }>;
  top: Array<{ label: string; bonusPct: number | null; score: number; firstSeenAt: string; url: string }>;
  partnerships: Array<{ origin: string; destination: string; campaigns: number; maxBonus: number | null }>;
}

export function yearbook(all: readonly StoredCampaign[], year: number, now: string): Yearbook {
  const cs = all.filter((c) => c.kind !== 'other' && yearOf(c.firstSeenAt) === year);
  const nowYear = yearOf(now);
  const nowDate = new Date(Date.parse(now) + BRT);
  const stage: Yearbook['stage'] = year >= nowYear ? 'parcial' : year === nowYear - 1 && nowDate.getUTCMonth() === 0 && nowDate.getUTCDate() < 15 ? 'rascunho' : 'final';
  const byMonth = Array.from({ length: 12 }, () => 0);
  for (const c of cs) byMonth[monthOf(c.firstSeenAt)]! += 1;
  const owners = new Map<string, StoredCampaign[]>();
  for (const c of cs) {
    const o = c.destination ?? c.origin;
    if (o) owners.set(o, [...(owners.get(o) ?? []), c]);
  }
  const programs = [...owners].map(([program, xs]) => {
    const b = xs.map((x) => x.bonusPct).filter((x): x is number => x !== null);
    return { program, name: programName(program), campaigns: xs.length, meanBonus: mean(b), maxBonus: b.length ? Math.max(...b) : null, strongOffers: xs.filter((x) => (x.score ?? 0) >= 80).length };
  }).sort((a, b) => b.campaigns - a.campaigns || a.name.localeCompare(b.name));
  const records = cs.filter((c) => c.scoreBadge === 'recorde_12m' && c.bonusPct !== null)
    .sort((a, b) => b.bonusPct! - a.bonusPct!).slice(0, 10).map((c) => ({ label: c.label, bonusPct: c.bonusPct!, firstSeenAt: c.firstSeenAt }));
  const top = cs.filter((c) => c.score !== null).sort((a, b) => b.score! - a.score! || (b.bonusPct ?? 0) - (a.bonusPct ?? 0)).slice(0, 10)
    .map((c) => ({ label: c.label, bonusPct: c.bonusPct, score: c.score!, firstSeenAt: c.firstSeenAt, url: c.firstUrl }));
  const pm = new Map<string, { origin: string; destination: string; campaigns: number; maxBonus: number | null }>();
  for (const c of cs) {
    if (c.kind !== 'transfer_bonus' || !c.origin || !c.destination) continue;
    const k = `${c.origin}>${c.destination}`;
    const e = pm.get(k) ?? { origin: programName(c.origin), destination: programName(c.destination), campaigns: 0, maxBonus: null };
    e.campaigns++;
    if (c.bonusPct !== null) e.maxBonus = Math.max(e.maxBonus ?? 0, c.bonusPct);
    pm.set(k, e);
  }
  return {
    year, version: PRODUCTS_VERSION, stage,
    totals: {
      campaigns: cs.length, transfers: cs.filter((c) => c.kind === 'transfer_bonus').length, purchases: cs.filter((c) => c.kind === 'points_purchase').length,
      clubs: cs.filter((c) => c.kind === 'club').length, flash: cs.filter((c) => c.flash).length, allPartners: cs.filter((c) => c.allPartners).length,
      officialConfirmed: cs.filter((c) => c.officialConfirmed).length, retroactiveShare: cs.length ? round1(cs.filter((c) => c.retroactive).length / cs.length) : 0,
    },
    byMonth, programs, records, top,
    partnerships: [...pm.values()].sort((a, b) => b.campaigns - a.campaigns || a.origin.localeCompare(b.origin)).slice(0, 20),
  };
}

/** Anos que o motor recalcula: o corrente e, em janeiro e fevereiro, o anterior. */
export function yearbookYears(now: string): number[] {
  const d = new Date(Date.parse(now) + BRT);
  return d.getUTCMonth() <= 1 ? [d.getUTCFullYear() - 1, d.getUTCFullYear()] : [d.getUTCFullYear()];
}

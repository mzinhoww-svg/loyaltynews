// Termômetro do milheiro (Motor do Intelligence, Fase 4): preço do milheiro citado nas fontes, por programa, na semana e nas 4 semanas
// anteriores (mediana, mínimo, máximo, número de citações e tendência). É preço CITADO em blogs e páginas de campanha, não cotação de
// mercado nem preço de venda: a página pública diz isso e só mostra programa com 5+ citações em 30 dias.
import { PRODUCTS_VERSION, brtWeek, programName } from './products';

const DAY = 86_400_000;
export const THERMOMETER_MIN_QUOTES = 5;

export interface QuoteLite { program: string; priceBrl: number; kind: 'custo_campanha' | 'citado' | string; observedAt: string }

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m]! : Math.round(((s[m - 1]! + s[m]!) / 2) * 100) / 100; };

export interface Thermometer {
  week: string; version: string;
  rows: Array<{
    program: string; name: string; median7d: number | null; median30d: number | null; min30d: number | null; max30d: number | null; quotes30d: number;
    /** Mediana de cada uma das 4 semanas anteriores, da mais antiga para a mais recente. */
    weekly: Array<number | null>;
    trend: 'subindo' | 'estavel' | 'caindo' | null;
    publicable: boolean;
  }>;
}

export function mileThermometer(quotes: readonly QuoteLite[], now: string): Thermometer {
  const t = Date.parse(now);
  const progs = [...new Set(quotes.map((q) => q.program))];
  const rows = progs.map((program) => {
    const qs = quotes.filter((q) => q.program === program && Date.parse(q.observedAt) <= t);
    const in30 = qs.filter((q) => t - Date.parse(q.observedAt) <= 30 * DAY).map((q) => q.priceBrl);
    const in7 = qs.filter((q) => t - Date.parse(q.observedAt) <= 7 * DAY).map((q) => q.priceBrl);
    const weekly = [4, 3, 2, 1].map((w) => median(qs.filter((q) => { const age = t - Date.parse(q.observedAt); return age > (w - 1) * 7 * DAY && age <= w * 7 * DAY; }).map((q) => q.priceBrl)));
    const known = weekly.filter((x): x is number => x !== null);
    const trend = known.length >= 2 ? (known.at(-1)! > known[0]! * 1.05 ? 'subindo' : known.at(-1)! < known[0]! * 0.95 ? 'caindo' : 'estavel') : null;
    return {
      program, name: programName(program), median7d: median(in7), median30d: median(in30), min30d: in30.length ? Math.min(...in30) : null, max30d: in30.length ? Math.max(...in30) : null,
      quotes30d: in30.length, weekly, trend: trend as Thermometer['rows'][number]['trend'], publicable: in30.length >= THERMOMETER_MIN_QUOTES,
    };
  }).filter((r) => r.quotes30d > 0).sort((a, b) => b.quotes30d - a.quotes30d || a.name.localeCompare(b.name));
  return { week: brtWeek(now), version: PRODUCTS_VERSION, rows };
}

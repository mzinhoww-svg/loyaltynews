// Briefing por cliente (Motor do Intelligence, Fase 3, M3-1) e painel trimestral (M3-3). Cada cliente do piloto B2B declara os próprios
// programas e o conjunto de concorrentes; o briefing da semana e o painel do trimestre são calculados SÓ com dados públicos do radar,
// filtrados por esse conjunto, e guardados por cliente (um cliente nunca vê o de outro). Sem modelo: texto montado a partir dos números.
// O envio fica desligado até o dono decidir preço e contrato; o Studio mostra o briefing pronto.
import { PRODUCTS_VERSION, brtWeek, programName, type PairSummary, type StoredCampaign } from './products';

const DAY = 86_400_000;
const BRT = -3 * 3_600_000;

export interface ClientSpec { id: string; name: string; ownPrograms: string[]; competitors: string[] }
export interface RuleChangeLite { sourceId: string; url: string; detectedAt: string; topics: string[]; added: number; removed: number }
export interface MileQuoteLite { program: string; priceBrl: number; observedAt: string }

/** Programas que uma fonte oficial cobre (para ligar mudança de regra ao programa). */
export const SOURCE_PROGRAMS: Readonly<Record<string, readonly string[]>> = {
  'smiles-conteudo': ['smiles'], 'latampass-novidades': ['latampass'], 'latampass-regulamentos': ['latampass'], 'livelo-programa': ['livelo'], 'esfera-campanhas': ['esfera'],
};

const touches = (c: StoredCampaign, set: ReadonlySet<string>) => (c.origin !== null && set.has(c.origin)) || (c.destination !== null && set.has(c.destination));
const pct = (v: number | null) => (v === null ? 'bônus n/c' : `${v}%`);
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m]! : Math.round(((s[m - 1]! + s[m]!) / 2) * 100) / 100; };

export interface ClientBriefing {
  clientId: string; week: string; version: string;
  headline: string;
  own: Array<{ label: string; bonusPct: number | null; score: number | null; firstSeenAt: string; url: string }>;
  competitors: Array<{ label: string; bonusPct: number | null; score: number | null; firstSeenAt: string; url: string; attention: boolean }>;
  watch: Array<{ label: string; band: 'media' | 'alta'; typicalBonus: number | null }>;
  rules: RuleChangeLite[];
  milheiro: Array<{ program: string; name: string; median30d: number | null; quotes: number }>;
  /** Publicações oficiais sobre fidelidade da semana (valem para todos os clientes). */
  regulatory: Array<{ title: string; url: string; kind: string; bill: string | null; publishedAt: string | null }>;
}

export function clientBriefing(p: { client: ClientSpec; campaigns: readonly StoredCampaign[]; pairs: readonly PairSummary[]; rules: readonly RuleChangeLite[]; quotes: readonly MileQuoteLite[]; regulatory?: ReadonlyArray<{ title: string; url: string; kind: string; bill: string | null; publishedAt: string | null; detectedAt: string }>; now: string }): ClientBriefing {
  const t = Date.parse(p.now);
  const own = new Set(p.client.ownPrograms);
  const comp = new Set(p.client.competitors.filter((x) => !own.has(x)));
  const week = p.campaigns.filter((c) => !c.retroactive && c.kind !== 'other' && t - Date.parse(c.firstSeenAt) <= 7 * DAY && Date.parse(c.firstSeenAt) <= t)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const row = (c: StoredCampaign) => ({ label: c.label, bonusPct: c.bonusPct, score: c.score, firstSeenAt: c.firstSeenAt, url: c.firstUrl });
  const ownRows = week.filter((c) => touches(c, own)).map(row);
  const compRows = week.filter((c) => !touches(c, own) && touches(c, comp)).map((c) => ({ ...row(c), attention: (c.score ?? 0) >= 60 }));
  const watch = p.pairs.filter((x) => (x.next30d.band === 'alta' || x.next30d.band === 'media') && !x.current && ((x.origin && comp.has(x.origin)) || (x.destination && comp.has(x.destination))))
    .sort((a, b) => (b.next30d.probability ?? 0) - (a.next30d.probability ?? 0)).slice(0, 5)
    .map((x) => ({ label: x.label, band: x.next30d.band as 'media' | 'alta', typicalBonus: x.next30d.typicalBonus }));
  const all = new Set([...own, ...comp]);
  const rules = p.rules.filter((r) => t - Date.parse(r.detectedAt) <= 7 * DAY && (SOURCE_PROGRAMS[r.sourceId] ?? []).some((x) => all.has(x)));
  const milheiro = [...all].map((program) => {
    const qs = p.quotes.filter((q) => q.program === program && t - Date.parse(q.observedAt) <= 30 * DAY && Date.parse(q.observedAt) <= t);
    return { program, name: programName(program), median30d: median(qs.map((q) => q.priceBrl)), quotes: qs.length };
  }).filter((m) => m.quotes > 0);
  const strong = compRows.filter((c) => c.attention).length;
  const headline = compRows.length === 0
    ? `Semana sem campanha nova dos concorrentes acompanhados${ownRows.length ? `; ${ownRows.length} campanha(s) envolvendo ${p.client.name}` : ''}.`
    : `${compRows.length} campanha(s) nova(s) dos concorrentes, ${strong} com nota 60+; a mais forte: ${compRows[0]!.label} (${pct(compRows[0]!.bonusPct)}${compRows[0]!.score !== null ? `, nota ${compRows[0]!.score}` : ''}).`;
  const regulatory = (p.regulatory ?? []).filter((r) => t - Date.parse(r.detectedAt) <= 7 * DAY).slice(0, 10).map(({ title, url, kind, bill, publishedAt }) => ({ title, url, kind, bill, publishedAt }));
  return { clientId: p.client.id, week: brtWeek(p.now), version: PRODUCTS_VERSION, headline, own: ownRows, competitors: compRows, watch, rules, milheiro, regulatory };
}

/** Trimestre de Brasília de um instante: AAAA-Tn. */
export function brtQuarter(iso: string): string {
  const d = new Date(Date.parse(iso) + BRT);
  return `${d.getUTCFullYear()}-T${Math.floor(d.getUTCMonth() / 3) + 1}`;
}

export interface QuarterPanel {
  clientId: string; quarter: string; version: string;
  programs: Array<{ program: string; name: string; own: boolean; campaigns: number; meanBonus: number | null; maxBonus: number | null; meanScore: number | null; strongOffers: number }>;
  /** Participação de cada programa na soma das notas do trimestre (só o conjunto do cliente). */
  shareOfVoice: Array<{ program: string; name: string; share: number }>;
}

export function quarterPanel(p: { client: ClientSpec; campaigns: readonly StoredCampaign[]; now: string; quarter?: string }): QuarterPanel {
  const quarter = p.quarter ?? brtQuarter(p.now);
  const set = [...new Set([...p.client.ownPrograms, ...p.client.competitors])];
  const cs = p.campaigns.filter((c) => c.kind !== 'other' && brtQuarter(c.firstSeenAt) === quarter && Date.parse(c.firstSeenAt) <= Date.parse(p.now));
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const programs = set.map((program) => {
    const xs = cs.filter((c) => (c.destination ?? c.origin) === program);
    const b = xs.map((x) => x.bonusPct).filter((x): x is number => x !== null);
    const s = xs.map((x) => x.score).filter((x): x is number => x !== null);
    return {
      program, name: programName(program), own: p.client.ownPrograms.includes(program), campaigns: xs.length,
      meanBonus: b.length ? r1(b.reduce((a, c) => a + c, 0) / b.length) : null, maxBonus: b.length ? Math.max(...b) : null,
      meanScore: s.length ? r1(s.reduce((a, c) => a + c, 0) / s.length) : null, strongOffers: xs.filter((x) => (x.score ?? 0) >= 80).length,
    };
  });
  const sums = programs.map((x) => ({ program: x.program, name: x.name, sum: cs.filter((c) => (c.destination ?? c.origin) === x.program).reduce((a, c) => a + (c.score ?? 0), 0) }));
  const total = sums.reduce((a, x) => a + x.sum, 0);
  return {
    clientId: p.client.id, quarter, version: PRODUCTS_VERSION,
    programs: programs.sort((a, b) => b.campaigns - a.campaigns || a.name.localeCompare(b.name)),
    shareOfVoice: sums.map((x) => ({ program: x.program, name: x.name, share: total ? r1((100 * x.sum) / total) / 100 : 0 })).sort((a, b) => b.share - a.share),
  };
}

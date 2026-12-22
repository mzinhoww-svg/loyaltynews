// Extração de campanha a partir do título + resumo curto de um item coletado. Por regras, sem modelo (custo zero no teto de US$ 50).
// O extrator é uma porta: um extrator por modelo barato (Haiku) pode substituí-lo ou completá-lo depois, com a mesma saída.
import { createHash } from 'node:crypto';
import { fold, programsMentioned, type LoyaltyProgram } from './programs';
import type { CampaignKind, CampaignSignal, CollectedItem, TimePrecision } from './types';

export interface CampaignExtractor {
  extract(item: CollectedItem): CampaignSignal | null;
}

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

/** BRT fixo (UTC−3, sem horário de verão desde 2019): o radar raciocina em hora de Brasília. */
export const BRT_OFFSET_MS = -3 * 3_600_000;
export const toBrt = (iso: string): Date => new Date(Date.parse(iso) + BRT_OFFSET_MS);
/** Data BRT 'YYYY-MM-DD'. */
export const brtDay = (iso: string): string => toBrt(iso).toISOString().slice(0, 10);
/** Hora BRT 'HH:MM'. */
export const brtTime = (iso: string): string => toBrt(iso).toISOString().slice(11, 16);

const BONUS_RE = /(?:ate\s+)?(\d{2,3})\s?%\s*(?:de\s+)?(?:bonus|bonificad|a mais|extra)|bonus\s+(?:de\s+)?(?:ate\s+)?(\d{2,3})\s?%/g;
/** Percentual solto, para "bônus" sem a frase completa. Desconto, cashback e fração de meta ("25% do padrão") não são bônus. */
const ANY_PCT_RE = /(?<![\d,.])(\d{2,3})\s?%(?!\s*(?:de\s+)?(?:desconto|off|cashback|pointsback|menos))(?!\s*d[oa]s?\s)/g;
/** Teto de leitura: compra de pontos passa de 300% (Azul 320%, Smiles 375%); acima de 500% é erro de leitura. */
const MAX_BONUS = 500;

function kindOf(t: string): CampaignKind | null {
  if (/\bclube\b/.test(t)) return 'club';
  if (/transf(er|ir)|\bconver(sao|ta|ter)\b/.test(t)) return 'transfer_bonus';
  if (/\b(compra|comprar|compre|venda) (de |com )?(pontos|milhas)|milhas (com|em) desconto|pontos (com|em) desconto/.test(t)) return 'points_purchase';
  if (/\bresgate|passagens? (a partir|por|com) |trechos? (a partir|por) |\bmilhas? (pela metade|com desconto no resgate)/.test(t)) return 'award_sale';
  if (/pontos por (real|dolar|r\$)|acumul|turbinad|\bpontos em dobro\b|\bmilhas em dobro\b/.test(t)) return 'accrual';
  if (/\bbonus\b|\bpromo(cao)?\b|\bcampanha\b/.test(t)) return 'other';
  return null;
}

function bonusOf(t: string): number | null {
  let best: number | null = null;
  for (const m of t.matchAll(BONUS_RE)) {
    const v = Number(m[1] ?? m[2]);
    if (v >= 10 && v <= MAX_BONUS && (best === null || v > best)) best = v;
  }
  if (best === null && /\bbonus\b|\bbonificad[ao]s?\b/.test(t)) {
    for (const m of t.matchAll(ANY_PCT_RE)) {
      const v = Number(m[1]);
      if (v >= 10 && v <= MAX_BONUS && (best === null || v > best)) best = v;
    }
  }
  return best;
}

function dayIso(year: number, month: number, day: number, endOfDay: boolean): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  // fim do dia em BRT = 23:59 BRT = 02:59Z do dia seguinte
  const ms = Date.UTC(year, month - 1, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0) - BRT_OFFSET_MS;
  return new Date(ms).toISOString();
}

/** "até 10/12", "até 10 de dezembro", "até amanhã", "só hoje". Ano: o da observação (vira o ano quando o mês já passou). */
function validToOf(t: string, observedAt: string): string | null {
  const obs = toBrt(observedAt);
  const y = obs.getUTCFullYear();
  const yearFor = (month: number): number => (month < obs.getUTCMonth() + 1 - 6 ? y + 1 : y);
  let m = /\bate (?:o dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(t);
  if (m) {
    const mo = Number(m[2]);
    const yy = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : yearFor(mo);
    return dayIso(yy, mo, Number(m[1]), true);
  }
  m = /\bate (?:o dia )?(\d{1,2}) de ([a-z]+)/.exec(t);
  if (m && MONTHS[m[2]!]) return dayIso(yearFor(MONTHS[m[2]!]!), MONTHS[m[2]!]!, Number(m[1]), true);
  const d = obs.getUTCDate(), mo = obs.getUTCMonth() + 1;
  if (/\b(so|apenas|somente) hoje\b|\bate hoje\b|\bate a meia-noite\b/.test(t)) return dayIso(y, mo, d, true);
  if (/\bate amanha\b/.test(t)) return new Date(Date.parse(dayIso(y, mo, d, true)!) + 86_400_000).toISOString();
  return null;
}

function precisionOf(item: CollectedItem): { at: string; precision: TimePrecision } {
  if (item.publishedAt && !Number.isNaN(Date.parse(item.publishedAt))) {
    const at = new Date(item.publishedAt).toISOString();
    // data sem hora (meia-noite exata em UTC ou em BRT) = só o dia
    const midnight = at.endsWith('T00:00:00.000Z') || at.endsWith('T03:00:00.000Z');
    return { at, precision: midnight ? 'day' : 'exact' };
  }
  return { at: new Date(item.fetchedAt).toISOString(), precision: 'fetched' };
}

/** Origem e destino: em transferência, o 1º hub/banco é a origem e a 1ª aérea o destino; fora disso, a aérea citada é quem faz a campanha. */
function roles(progs: LoyaltyProgram[], kind: CampaignKind): { origin: LoyaltyProgram | null; destination: LoyaltyProgram | null } {
  const airline = progs.find((p) => p.role === 'airline') ?? null;
  const source = progs.find((p) => p.role !== 'airline') ?? null;
  if (kind === 'transfer_bonus') return { origin: source, destination: airline ?? progs[1] ?? null };
  return { origin: source, destination: airline ?? source };
}

const ALL_PARTNERS_RE = /\btodos os (cartoes|bancos|parceiros|programas)\b|\bqualquer (cartao|banco|parceiro)\b|\bdiversos (bancos|parceiros)\b/;
const FLASH_RE = /\brelampago\b|\b(so|apenas|somente) hoje\b|\bate (hoje|amanha|a meia-noite)\b|\bpor (poucas|\d{1,2}) horas\b|\b24 ?h(oras)?\b|\bultimas horas\b/;

/**
 * Resumos diários e listas de ofertas ("Radar PPV: resumo das promoções do dia", "confira duas ofertas que acabam hoje") citam várias
 * campanhas num título só: não são uma campanha e abriam par falso. Preço de pontos + dinheiro e anúncio de parceria também não são bônus.
 */
const NOT_A_CAMPAIGN_RE = /\bresumo\b|\bradar ppv\b|\bconfira (as |duas |tres |\d )?(ofertas|promocoes)\b|\bpontos ?\+ ?dinheiro\b|\bpontos mais dinheiro\b|\banunciam parceria\b|\bnova parceria\b/;

/** Matéria sobre o programa, guia, cartão novo ou aviso de crédito: cita pontos e bônus, mas não anuncia oferta. */
const NOTICIA_RE = /\bcomo (funciona|usar|aproveitar|acumular|juntar)\b|\bqual cartao\b|\bvale a pena\b|\bdiz ceo\b|\b(anuncia|lanca|estreia)\b.*\b(visa|mastercard|cartao|lider|fim)\b|\b(visa|mastercard|cartao)\b.*\bestreia\b|\bnovas regras\b|\bma noticia\b|\b(credita|creditar) o bonus\b|\bloterias?\b/;
const PCT = '\\d{1,3}(?:,\\d)?\\s?(?:%|por ?cento\\b)';
const DESCONTO_RE = new RegExp(`${PCT}\\s*(?:de )?(?:desconto|off)\\b|\\bdescontos? (?:de )?(?:ate )?${PCT}|\\bpela metade\\b|\\bpointsback\\b`);
const GANHO_RE = /\b\d+([.,]\d+)?( mil)? (pontos|milhas) (bonus|extras?|por|com|comprando|azul|esfera|livelo|smiles|latam)\b|\b(pontos|milhas) em dobro\b|\bo dobro de (pontos|milhas)\b|\bem ate \d+x\b|\b\d+x (mais )?(pontos|milhas)\b|\bacumulo turbinado\b/;

/**
 * O TÍTULO anuncia a oferta do tipo lido? O resumo cita outras campanhas e outros números: "loterias acumuladas", a troca de um executivo e
 * o custo do combustível da LATAM apareciam em /campanhas como "Acúmulo turbinado" (conferência com as fontes de 22/12/2026).
 */
export function tituloAnunciaOferta(title: string, kind: CampaignKind): boolean {
  const t = fold(title);
  const bonus = bonusOf(t) !== null;
  switch (kind) {
    // o verbo da transferência ou o percentual de bônus no título; crédito do bônus de campanha passada é notícia
    case 'transfer_bonus': return !/\bcredita(r)? o bonus\b/.test(t) && (bonus || /\btransf(er|ir)|\benvi(e|o|ar|ando)\b|\bconver(sao|ta|ter)\b/.test(t));
    case 'points_purchase': return !NOTICIA_RE.test(t) && (bonus || DESCONTO_RE.test(t));
    case 'club': return !NOTICIA_RE.test(t) && /\bclube\b|\bassin|\bsignature\b/.test(t) && (bonus || DESCONTO_RE.test(t) || GANHO_RE.test(t));
    // "a partir de 5.300 pontos" é preço de passagem, não desconto
    case 'award_sale': return !NOTICIA_RE.test(t) && DESCONTO_RE.test(t);
    case 'accrual': return !NOTICIA_RE.test(t) && (bonus || GANHO_RE.test(t));
    default: return true;
  }
}

/** Vale como leitura de campanha? Usado na extração e de novo ao reagrupar, para limpar leituras gravadas antes desta regra. */
export function isCampaignSignal(s: Pick<CampaignSignal, 'title' | 'kind' | 'bonusPct'>): boolean {
  if (NOT_A_CAMPAIGN_RE.test(fold(s.title))) return false;
  if (s.kind === 'transfer_bonus' && s.bonusPct === null) return false;
  return tituloAnunciaOferta(s.title, s.kind);
}

/**
 * Bônus que o título sustenta. Título com percentual manda (e desconto não é bônus); sem percentual no título, só a transferência aceita o
 * número do resumo ("Gere o milheiro Smiles transferindo pontos Livelo"), porque nos outros tipos ele costuma ser de outra campanha.
 */
export function bonusDaLeitura(title: string, kind: CampaignKind, doResumo: number | null): number | null {
  const t = fold(title);
  if (/\d\s?%/.test(t)) return bonusOf(t);
  return kind === 'transfer_bonus' || kind === 'other' ? doResumo : null;
}

export const signalId = (url: string, title: string): string => createHash('sha256').update(`${url}\n${title}`).digest('hex').slice(0, 16);

export class RuleExtractor implements CampaignExtractor {
  extract(item: CollectedItem): CampaignSignal | null {
    // o título manda; o resumo só completa o que o título não diz (o corpo de blog cita outras campanhas e outros números)
    const tt = fold(item.title), ts = fold(item.summary ?? ''), t = `${tt} ${ts}`;
    if (NOT_A_CAMPAIGN_RE.test(tt)) return null;
    let kind = kindOf(tt) ?? kindOf(ts);
    if (!kind) return null;
    const fromTitle = programsMentioned(item.title);
    const progs = fromTitle.length ? fromTitle : programsMentioned(item.summary ?? '');
    if (!progs.length) return null;
    const bonusPct = bonusDaLeitura(item.title, kind, bonusOf(ts));
    // "Livelo dá 100% de bônus para Smiles": hub/banco + aérea + bônus percentual, sem outro mecanismo = transferência
    if (kind === 'other' && bonusPct !== null && progs.some((p) => p.role === 'airline') && progs.some((p) => p.role === 'hub' || p.role === 'bank')) kind = 'transfer_bonus';
    // transferência bonificada sem percentual não é medível (costuma ser matéria sobre a parceria ou o preço do milheiro): fica fora
    if (kind === 'transfer_bonus' && bonusPct === null) return null;
    if (!tituloAnunciaOferta(item.title, kind)) return null;
    const { origin, destination } = roles(progs, kind);
    const allPartners = ALL_PARTNERS_RE.test(t);
    const flash = FLASH_RE.test(t);
    const { at, precision } = precisionOf(item);
    let confidence = 0.35;
    if (bonusPct !== null) confidence += 0.25;
    if (kind !== 'other') confidence += 0.2;
    if (destination?.role === 'airline') confidence += 0.1;
    if (item.sourceTier === 'primary') confidence += 0.1;
    return {
      id: signalId(item.url, item.title),
      sourceId: item.sourceId,
      official: item.sourceTier === 'primary',
      url: item.url,
      title: item.title.slice(0, 200),
      observedAt: at,
      precision,
      kind,
      origin: allPartners && kind === 'transfer_bonus' ? null : origin?.id ?? null,
      destination: destination?.id ?? null,
      beneficiary: destination?.group ?? null,
      bonusPct,
      allPartners,
      flash,
      validFrom: null,
      validTo: validToOf(tt, at) ?? validToOf(ts, at),
      confidence: Math.min(1, Number(confidence.toFixed(2))),
    };
  }
}

export function extractSignals(items: CollectedItem[], extractor: CampaignExtractor = new RuleExtractor()): CampaignSignal[] {
  const out = new Map<string, CampaignSignal>();
  for (const it of items) {
    const s = extractor.extract(it);
    if (s && !out.has(s.id)) out.set(s.id, s);
  }
  return [...out.values()].sort((a, b) => a.observedAt.localeCompare(b.observedAt));
}

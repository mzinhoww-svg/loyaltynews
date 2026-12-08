// Detector de mudança de regra (Motor do Intelligence, Fase 1, M1-6): compara as frases de uma página de regulamento com a leitura
// anterior pela impressão de cada frase (hash curto), sem guardar o texto. Frases curtas (menus, datas, botões) ficam de fora para
// não acusar mudança a cada leitura. Os trechos guardados na mudança são curtos (até 5 × 200 caracteres) e servem para a redação
// achar o ponto na fonte.
import { createHash } from 'node:crypto';

export const RULES_VERSION = 'regras-v0';
const MIN_SENTENCE = 40;
const MAX_HASHES = 4000;

const TOPICS: ReadonlyArray<[string, RegExp]> = [
  ['paridade', /paridade|\b\d+\s*(?:ponto|pontos)\s*(?:=|equivale|por)\s*\d+\s*milh/i],
  ['validade', /validade|expira|vencimento|prazo de/i],
  ['bonus', /b[oô]nus|bonifica/i],
  ['transferencia', /transfer[eê]ncia|transferir/i],
  ['taxa', /taxa|tarifa|cobran[cç]a/i],
  ['clube', /clube|assinatura|mensalidade/i],
  ['resgate', /resgate|emiss[aã]o|passagem/i],
  ['categoria', /categoria|elite|diamante|ouro|prata|status/i],
];

export function sentences(text: string): string[] {
  return text.split(/(?<=[.;!?:])\s+|\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length >= MIN_SENTENCE);
}

export const sentenceHash = (s: string): string => createHash('sha256').update(s.toLowerCase()).digest('hex').slice(0, 12);

export interface RuleDiff {
  hashes: string[];
  contentHash: string;
  added: number;
  removed: number;
  /** Até 5 frases novas, cortadas em 200 caracteres. */
  excerpts: string[];
  topics: string[];
  /** Mudança que vale registrar: há leitura anterior e pelo menos 2 frases entraram ou saíram. */
  significant: boolean;
}

export function diffRules(previous: readonly string[] | null, text: string): RuleDiff {
  const ss = sentences(text);
  const byHash = new Map<string, string>();
  for (const s of ss) if (!byHash.has(sentenceHash(s))) byHash.set(sentenceHash(s), s);
  const hashes = [...byHash.keys()].slice(0, MAX_HASHES);
  const contentHash = createHash('sha256').update(hashes.join(',')).digest('hex').slice(0, 24);
  if (!previous) return { hashes, contentHash, added: 0, removed: 0, excerpts: [], topics: [], significant: false };
  const prev = new Set(previous);
  const now = new Set(hashes);
  const addedHashes = hashes.filter((h) => !prev.has(h));
  const removed = previous.filter((h) => !now.has(h)).length;
  const addedText = addedHashes.map((h) => byHash.get(h)!);
  const topics = TOPICS.filter(([, re]) => addedText.some((s) => re.test(s))).map(([t]) => t);
  return {
    hashes, contentHash, added: addedHashes.length, removed,
    excerpts: addedText.slice(0, 5).map((s) => (s.length > 200 ? `${s.slice(0, 197)}...` : s)),
    topics, significant: addedHashes.length + removed >= 2,
  };
}

/** Páginas de regulamento de uma fonte oficial: endereço de termos e de listagem que são de regra e estão no host da fonte. */
export function rulePageUrls(source: { host: string; pathPrefix?: string | null; termsUrl?: string | null; listingUrl?: string | null }): string[] {
  const out: string[] = [];
  for (const u of [source.termsUrl, source.listingUrl]) {
    if (!u) continue;
    let url: URL;
    try { url = new URL(u); } catch { continue; }
    if (url.protocol !== 'https:' || url.host !== source.host) continue;
    if (source.pathPrefix && !url.pathname.startsWith(source.pathPrefix)) continue;
    if (!/regulament|termos|condic/i.test(url.pathname)) continue;
    if (!out.includes(url.toString())) out.push(url.toString());
  }
  return out;
}

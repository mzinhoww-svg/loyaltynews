// Preço do milheiro citado nas fontes (Motor do Intelligence, M0-5; base do Termômetro do milheiro, produto 7 do roadmap).
// Regras em português, sem modelo: acha "milheiro a R$ 16,80", "R$ 17 o milheiro", "custo de R$ 14 por mil milhas/pontos" e a sigla dos
// blogs de milhas, "CPM a partir de R$ 15,32" / "o CPM [custo para cada mil milhas] ... podendo chegar a R$ 17,77", no título e no
// começo do texto, e liga o valor ao programa citado mais perto. Guarda só o fato (programa, valor, tipo, fonte, link, data). Nunca é
// estimativa: é o preço que a fonte publicou. Faixa plausível de R$ 5 a R$ 80 por mil; fora disso, descarta.
import { createHash } from 'node:crypto';
import { programsMentioned } from './programs';
import type { CollectedItem } from './types';

export type MilePriceKind = 'custo_campanha' | 'citado';

export interface MilePriceQuote {
  id: string;
  program: string;
  priceBrl: number;
  kind: MilePriceKind;
  sourceId: string;
  url: string;
  title: string;
  observedAt: string;
}

export const MILE_PRICE_MIN = 5;
export const MILE_PRICE_MAX = 80;

const MONEY = String.raw`r\$\s?(\d{1,3}(?:[.,]\d{1,2})?)`;
const PATTERNS: RegExp[] = [
  new RegExp(String.raw`milheiro[^.;\n]{0,40}?${MONEY}`, 'gi'),
  new RegExp(String.raw`${MONEY}[^.;\n]{0,25}?(?:o|por|cada)\s+milheiro`, 'gi'),
  new RegExp(String.raw`${MONEY}[^.;\n]{0,20}?(?:por|a cada|cada)\s+(?:1\.?000|mil)\s+(?:milhas|pontos)`, 'gi'),
  // "CPM" (custo por milheiro) é como os blogs de milhas escrevem o preço; o valor pode vir depois de uma explicação entre colchetes
  new RegExp(String.raw`\bcpm\b[^.;\n]{0,120}?${MONEY}`, 'gi'),
];
/** "CPM" também é custo por mil impressões em publicidade: só vale como milheiro se o texto fala de milhas ou pontos. */
const CPM_CONTEXT = /\b(milhas?|pontos|milheiro)\b/i;
const CAMPAIGN_HINT = /\b(compra|comprar|compre|bonus|bônus|desconto|promoc|transfer|clube)/i;

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Programa aéreo/hub cuja menção mais próxima (de preferência antes) do valor define a quem o preço se refere. */
function nearestProgram(text: string, at: number): string | null {
  let best: { id: string; d: number } | null = null;
  for (const p of programsMentioned(text)) {
    if (p.role !== 'airline' && p.role !== 'hub') continue;
    const t = fold(text).toLowerCase();
    for (const re of p.aliases) {
      const r = new RegExp(re.source, 'g');
      let m: RegExpExecArray | null;
      while ((m = r.exec(t))) {
        // o programa citado ANTES do valor é o sujeito mais comum ("a Smiles está a R$ 16"); depois do valor pesa o dobro
        const d = m.index <= at ? at - m.index : (m.index - at) * 2;
        if (d <= 160 && (!best || d < best.d)) best = { id: p.id, d };
      }
    }
  }
  return best?.id ?? null;
}

export function extractMilePrices(item: CollectedItem): MilePriceQuote[] {
  const text = [item.title, item.summary ?? ''].join('. ');
  const plain = fold(text);
  const out = new Map<string, MilePriceQuote & { at: number }>();
  for (const re of PATTERNS) {
    if (re.source.startsWith(String.raw`\bcpm`) && !CPM_CONTEXT.test(plain)) continue;
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(plain))) {
      const raw = m[1]!.replace(/\.(\d{3})/, '$1').replace(',', '.');
      const price = Number(raw);
      if (!Number.isFinite(price) || price < MILE_PRICE_MIN || price > MILE_PRICE_MAX) continue;
      const program = nearestProgram(text, m.index);
      if (!program) continue;
      const kind: MilePriceKind = CAMPAIGN_HINT.test(plain) ? 'custo_campanha' : 'citado';
      const id = createHash('sha256').update(`${item.url}\n${program}\n${price.toFixed(2)}`).digest('hex').slice(0, 16);
      if (!out.has(id)) {
        out.set(id, { at: m.index, id, program, priceBrl: Math.round(price * 100) / 100, kind, sourceId: item.sourceId, url: item.url, title: item.title.slice(0, 200), observedAt: item.publishedAt ?? item.fetchedAt });
      }
    }
  }
  return [...out.values()].sort((a, b) => a.at - b.at).map(({ at: _at, ...q }) => q);
}

// Ponte com o que o coletor do Editorial já guarda: cada registro da caixa de pautas traz evidências com fonte, título, link,
// data de publicação (RSS/página) e hora da coleta. Tipo estrutural para não acoplar este pacote ao @ln/editorial.
import type { CollectedItem } from './types';

export interface EvidenceLike {
  sourceId: string;
  url: string;
  canonicalUrl?: string;
  title: string;
  text?: string;
  publishedAt: string | null;
  fetchedAt: string;
  sourceTier?: 'primary' | 'secondary';
}
export interface ArticleRecordLike { evidences: EvidenceLike[] }

/** Fontes que são o próprio programa (página oficial de campanhas): só elas "confirmam oficialmente" uma campanha. */
export const OFFICIAL_PROGRAM_SOURCES: readonly string[] = [
  'smiles-conteudo', 'latampass-novidades', 'latampass-regulamentos', 'livelo-programa', 'esfera-campanhas', 'dotz-site', 'km-de-vantagens', 'petrobras-premmia',
];

/** O texto bruto some depois do prazo de retenção; o radar usa só o começo (resumo) enquanto existir, e o título sempre. */
const SUMMARY_CHARS = 400;

export function itemsFromArticles(records: ArticleRecordLike[], officialSources: readonly string[] = OFFICIAL_PROGRAM_SOURCES): CollectedItem[] {
  const seen = new Set<string>();
  const out: CollectedItem[] = [];
  for (const r of records) for (const e of r.evidences ?? []) {
    const url = e.canonicalUrl || e.url;
    if (!url || !e.title || seen.has(url)) continue;
    seen.add(url);
    out.push({
      sourceId: e.sourceId,
      sourceTier: officialSources.includes(e.sourceId) ? 'primary' : 'secondary',
      url,
      title: e.title,
      ...(e.text ? { summary: e.text.slice(0, SUMMARY_CHARS) } : {}),
      publishedAt: e.publishedAt,
      fetchedAt: e.fetchedAt,
    });
  }
  return out;
}

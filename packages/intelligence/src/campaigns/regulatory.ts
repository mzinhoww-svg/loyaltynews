// Monitor regulatório (Motor do Intelligence, Fase 3, M3-2): o que reguladores, Congresso, órgãos de defesa do consumidor e tribunais
// publicaram sobre fidelidade (milhas, pontos, cashback, programas de relacionamento), a partir dos itens que a coleta já trouxe das
// fontes oficiais cadastradas. Classifica em projeto de lei, decisão, norma ou notícia, e tira o número do projeto quando houver.
// Só título, link e data; nunca o texto da página.
import { createHash } from 'node:crypto';
import { fold } from './programs';
import type { CollectedItem } from './types';

/** Fontes oficiais de regulação e fiscalização acompanhadas (ids do cadastro de fontes). */
export const REGULATORY_SOURCES: readonly string[] = ['cvm', 'bcb', 'senacon', 'anac', 'anpd', 'cade', 'senado-noticias', 'camara-noticias', 'procon-sp'];

const LOYALTY = /\bmilhas?\b|\bprogramas? de (fidelidade|fidelizacao|pontos|relacionamento|milhas)\b|\bpontos (de|do) (cartao|programa)\b|\bcashback\b|\bfidelidade\b|\bfidelizacao\b|\b(smiles|latam pass|livelo|esfera|azul fidelidade|tudoazul|123 ?milhas|hotmilhas|maxmilhas)\b/;
const BILL = /\b(?:pl|projeto de lei)\s*(?:n[ºo°.]*\s*)?(\d{1,5})\s*\/\s*(\d{2,4})\b/;

export type RegulatoryKind = 'projeto_de_lei' | 'decisao' | 'norma' | 'noticia';

export interface RegulatoryItem {
  id: string; sourceId: string; url: string; title: string; publishedAt: string | null;
  kind: RegulatoryKind; bill: string | null; topics: string[];
}

const TOPICS: ReadonlyArray<[string, RegExp]> = [
  ['venda_de_milhas', /venda de milhas|comercializa\w* (de )?milhas|123 ?milhas|hotmilhas|maxmilhas/],
  ['validade', /validade|expira|vencimento/],
  ['consumidor', /consumidor|procon|senacon|reclama/],
  ['dados', /dados pessoais|lgpd|anpd|privacidade/],
  ['concorrencia', /cade|concorr|fusao|aquisicao/],
  ['cartao', /cartao|cartoes|bandeira|interc[aâ]mbio|banco central/],
  ['aviacao', /anac|companhia aerea|passagem|bagagem/],
];

export function classifyRegulatory(title: string, summary = ''): { relevant: boolean; kind: RegulatoryKind; bill: string | null; topics: string[] } {
  const t = fold(`${title} ${summary}`);
  const relevant = LOYALTY.test(t);
  const m = BILL.exec(t);
  const bill = m ? `PL ${m[1]}/${m[2]!.length === 2 ? `20${m[2]}` : m[2]}` : null;
  const kind: RegulatoryKind = bill || /projeto de lei|\bpl\b/.test(t) ? 'projeto_de_lei'
    : /decis|julg|tribunal|\bstj\b|\bstf\b|condena|multa|sancao|processo administrativo/.test(t) ? 'decisao'
      : /resolucao|portaria|instrucao normativa|\bnorma\b|regulament|circular/.test(t) ? 'norma' : 'noticia';
  return { relevant, kind, bill, topics: TOPICS.filter(([, re]) => re.test(t)).map(([k]) => k) };
}

export function regulatoryItems(items: readonly CollectedItem[], sources: readonly string[] = REGULATORY_SOURCES): RegulatoryItem[] {
  const out = new Map<string, RegulatoryItem>();
  for (const it of items) {
    if (!sources.includes(it.sourceId) || !it.title) continue;
    const c = classifyRegulatory(it.title, it.summary ?? '');
    if (!c.relevant) continue;
    const id = createHash('sha256').update(it.url).digest('hex').slice(0, 24);
    if (!out.has(id)) out.set(id, { id, sourceId: it.sourceId, url: it.url, title: it.title.slice(0, 200), publishedAt: it.publishedAt, kind: c.kind, bill: c.bill, topics: c.topics });
  }
  return [...out.values()];
}

// The Loyal Pro (Motor do Intelligence, Fase 4): edição semanal para profissionais do mercado, montada só com as fotos do motor. Reúne o
// bloco da newsletter, as campanhas fortes da semana, o índice (quando público), os pares com chance alta, mudanças de regra, regulação
// e o termômetro do milheiro. Fica pronta no Studio a cada semana; preço, assinatura e envio dependem de decisão do dono (desligados).
// Texto para o leitor: cita programas, nunca o veículo de origem nem como é feito.
import type { NewsletterBlock } from './newsletter';
import { isPublicPair, type AggressivenessIndex, type PairSummary } from './products';
import type { Thermometer } from './thermometer';

export interface ProEdition {
  week: string;
  title: string;
  sections: Array<{ heading: string; items: string[] }>;
  text: string;
}

const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;

export function proEdition(p: {
  block: NewsletterBlock; index: AggressivenessIndex | null; pairs: readonly PairSummary[]; thermometer: Thermometer;
  rules: ReadonlyArray<{ sourceId: string; topics: string[]; added: number; removed: number }>;
  regulatory: ReadonlyArray<{ title: string; kind: string; bill: string | null }>;
  programOfSource: Readonly<Record<string, readonly string[]>>; programName: (id: string) => string;
}): ProEdition {
  const sections: ProEdition['sections'] = [...p.block.sections];
  const likely = p.pairs.filter((x) => isPublicPair(x) && (x.next30d.band === 'alta' || x.next30d.band === 'media')).sort((a, b) => (b.next30d.probability ?? 0) - (a.next30d.probability ?? 0)).slice(0, 8)
    .map((x) => `${x.label}: chance ${x.next30d.band === 'alta' ? 'alta' : 'média'} em 30 dias, bônus típico ${x.next30d.typicalBonus ?? '?'}%, ${x.count12m} campanhas em 12 meses${x.current ? ' (há campanha vigente)' : ''}`);
  if (likely.length) sections.push({ heading: 'Próximos bônus prováveis', items: likely });
  if (p.rules.length) {
    sections.push({ heading: 'Mudanças de regulamento', items: p.rules.map((r) => `${(p.programOfSource[r.sourceId] ?? [r.sourceId]).map(p.programName).join(', ')}: regulamento alterado (${r.added} trecho(s) novo(s), ${r.removed} retirado(s))${r.topics.length ? `; assuntos: ${r.topics.join(', ')}` : ''}`) });
  }
  if (p.regulatory.length) sections.push({ heading: 'Regulação', items: p.regulatory.slice(0, 8).map((r) => `${r.title}${r.bill ? ` (${r.bill})` : ''}`) });
  const th = p.thermometer.rows.filter((r) => r.publicable && r.median30d !== null);
  if (th.length) {
    sections.push({ heading: 'Termômetro do milheiro (preço citado, mediana de 30 dias)', items: th.map((r) => `${r.name}: ${brl(r.median30d!)} (de ${brl(r.min30d!)} a ${brl(r.max30d!)}, ${r.quotes30d} citações)${r.trend ? `, ${r.trend}` : ''}`) });
  }
  const title = `The Loyal Pro, semana de ${p.block.week.slice(8, 10)}/${p.block.week.slice(5, 7)}`;
  const text = [title, ...sections.flatMap((s) => ['', s.heading, ...s.items.map((i) => `- ${i}`)])].join('\n');
  return { week: p.block.week, title, sections, text };
}

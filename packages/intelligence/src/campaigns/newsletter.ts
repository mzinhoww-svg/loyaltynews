// Bloco "Radar de campanhas" para a newsletter The Loyal (Motor do Intelligence, Fase 2, M2-2). Texto para o leitor, montado só com as
// fotos do motor: campanhas da semana pela nota, quem mais ofereceu bônus (só quando o índice já pode ir a público) e pares para
// ficar de olho (chance alta de novo bônus e nada vigente). Cita só programas, nunca o veículo onde a campanha apareceu, e nada sobre
// como o texto é feito. A newsletter segue desligada; o bloco fica pronto no Studio a cada semana.
import { brtWeek, isPublicPair, type AggressivenessIndex, type PairSummary, type StoredCampaign } from './products';

const DAY = 86_400_000;

export interface NewsletterBlock {
  week: string;
  title: string;
  sections: Array<{ heading: string; items: string[] }>;
  text: string;
  html: string;
}

const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const pct = (v: number | null) => (v === null ? 'bônus não informado' : `${num(v)}% de bônus`);
const day = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function newsletterBlock(p: { campaigns: readonly StoredCampaign[]; pairs: readonly PairSummary[]; index: AggressivenessIndex | null; now: string }): NewsletterBlock {
  const t = Date.parse(p.now);
  const byPair = new Map(p.pairs.map((x) => [x.pairKey, x]));
  const week = p.campaigns
    .filter((c) => !c.retroactive && c.kind !== 'other' && t - Date.parse(c.firstSeenAt) <= 7 * DAY && Date.parse(c.firstSeenAt) <= t)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.firstSeenAt.localeCompare(a.firstSeenAt))
    .slice(0, 5)
    .map((c) => {
      const s = byPair.get(c.pairKey);
      const vs = s && isPublicPair(s) && s.mean12m != null && c.bonusPct !== null && s.count12m >= 3
        ? c.bonusPct > s.mean12m * 1.05 ? `, acima da média de ${num(s.mean12m)}% do par` : c.bonusPct < s.mean12m * 0.95 ? `, abaixo da média de ${num(s.mean12m)}% do par` : ', na média do par'
        : '';
      const ate = c.validTo ? ` até ${day(c.validTo)}` : '';
      return `${s?.label ?? c.label}: ${pct(c.bonusPct)}${ate}${vs}${c.flash ? ' (relâmpago)' : ''}`;
    });
  const sections: NewsletterBlock['sections'] = [];
  sections.push({ heading: 'Campanhas da semana', items: week.length ? week : ['Nenhuma campanha nova de transferência ou compra de pontos nos últimos 7 dias.'] });
  if (p.index && p.index.rows.length) {
    sections.push({ heading: 'Quem mais ofereceu bônus', items: p.index.rows.slice(0, 3).map((r) => `${r.rank}º ${r.name}: índice ${r.index} (${r.campaigns} campanha${r.campaigns > 1 ? 's' : ''})`) });
  }
  const watch = p.pairs.filter((x) => isPublicPair(x) && x.next30d.band === 'alta' && !x.current).slice(0, 3)
    .map((x) => `${x.label}: ${x.count12m} campanhas em 12 meses, bônus típico de ${x.next30d.typicalBonus ?? x.mean12m ?? '?'}%`);
  if (watch.length) sections.push({ heading: 'Fique de olho', items: watch });
  const title = 'Radar de campanhas';
  const text = [title, ...sections.flatMap((s) => ['', s.heading, ...s.items.map((i) => `- ${i}`)])].join('\n');
  const html = `<section><h2>${title}</h2>${sections.map((s) => `<h3>${esc(s.heading)}</h3><ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}</section>`;
  return { week: brtWeek(p.now), title, sections, text, html };
}

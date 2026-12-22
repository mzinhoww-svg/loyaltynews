// Links internos automáticos da matéria (spec seo_playbook): a primeira menção de cada programa da base leva à página dele.
// Só parágrafos; as regras publicadas no Studio vencem (mesmo termo ou mesmo destino). O texto publicado não muda.
import type { RegraLink } from './site-config';

export const MAX_LINKS_AUTOMATICOS = 4;
/** Forma curta usada nas matérias, quando o nome da base é longo ou traz parênteses. */
const OUTROS_TERMOS: Readonly<Record<string, readonly string[]>> = { 'km-de-vantagens': ['Km de Vantagens'], 'pontos-itau': ['Pontos Itaú'], 'premmia': ['Premmia'] };
const semSufixo = (nome: string) => nome.replace(/\s*\([^)]*\)\s*$/, '').trim();

export function regrasDeLink(paragrafos: readonly string[], programas: readonly { slug: string; nome: string }[], doStudio: readonly RegraLink[]): RegraLink[] {
  const termosStudio = new Set(doStudio.map((r) => r.term.toLowerCase()));
  const destinosStudio = new Set(doStudio.map((r) => r.href));
  const texto = paragrafos.join('\n');
  const achados: { regra: RegraLink; pos: number }[] = [];
  for (const p of programas) {
    const href = `/programas/${p.slug}`;
    if (destinosStudio.has(href)) continue;
    let melhor: { regra: RegraLink; pos: number } | null = null;
    for (const term of [semSufixo(p.nome), ...(OUTROS_TERMOS[p.slug] ?? [])]) {
      if (term.length < 3 || termosStudio.has(term.toLowerCase())) continue;
      // maiúsculas contam: "Esfera" é o programa, "na esfera federal" não
      const m = new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').exec(texto);
      if (m && (!melhor || m.index < melhor.pos)) melhor = { regra: { term, href, exato: true }, pos: m.index };
    }
    if (melhor) achados.push(melhor);
  }
  return [...doStudio, ...achados.sort((a, b) => a.pos - b.pos).slice(0, MAX_LINKS_AUTOMATICOS).map((x) => x.regra)];
}

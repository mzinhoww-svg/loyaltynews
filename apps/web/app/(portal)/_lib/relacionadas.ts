// Matérias relacionadas (SEO completo, R3). Tudo puro: recebe o acervo em campos leves e devolve as escolhas.
import { comparar, seguintesNoAnel, type Ordem } from './anel';
import { expressaoDe, termosDoPrograma } from './links-materia';
import type { ArticleRef } from './types';

export interface ItemAcervo extends ArticleRef {
  /** `publishedAt` em milissegundos: a ordem é comparada muitas vezes. */
  em: number;
  /** Endereços dos programas citados no título ou no resumo. */
  programas: readonly string[];
  /** Nomes próprios do título que outras matérias também trazem. A base não tem tags: fazem o papel delas. */
  assuntos: readonly string[];
}

/** Links do anel por matéria: é o mínimo que toda matéria recebe. */
export const LINKS_DO_ANEL = 3;
export const MAX_CARTOES = 3;
/** A distribuição compara todas com todas: além disto, só as mais recentes entram (as antigas já têm os links do anel). */
const MAX_DISTRIBUIDAS = 1500;

/** Editoria, depois da mais recente para a mais antiga. */
export const ordemDasMaterias: Ordem<ItemAcervo> = (a, b) =>
  comparar(a.editoriaSlug, b.editoriaSlug) || b.em - a.em || comparar(a.slug, b.slug);

const PALAVRA = /[\p{L}\p{N}][\p{L}\p{N}'’&-]*/gu;
const normal = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Palavras com inicial maiúscula; `inicio` = abre a frase (aí a maiúscula não prova que é nome próprio). */
function maiusculas(texto: string): { palavra: string; inicio: boolean }[] {
  return [...texto.matchAll(PALAVRA)]
    .filter((m) => m[0].length >= 3 && /^\p{Lu}/u.test(m[0]))
    .map((m) => ({ palavra: normal(m[0]), inicio: m.index === 0 || /[.:;!?"“]\s*$/.test(texto.slice(0, m.index)) }));
}

/** Acervo pronto para as escolhas, na ordem do anel. */
export function prepararAcervo(refs: readonly ArticleRef[], programas: readonly { slug: string; nome: string }[]): ItemAcervo[] {
  const regras = programas.map((p) => ({ slug: p.slug, termos: termosDoPrograma(p) })).filter((r) => r.termos.length).map((r) => {
    // nome composto não se confunde com palavra comum: aceita "Latam Pass" e "LATAM Pass"
    const re = expressaoDe(r.termos);
    return { slug: r.slug, re: r.termos.every((t) => t.includes(' ')) ? new RegExp(re.source, 'iu') : re };
  });
  const doTitulo = refs.map((r) => maiusculas(r.title));
  const proprios = new Set(refs.flatMap((r, i) => [...doTitulo[i]!, ...maiusculas(r.summary)].filter((x) => !x.inicio).map((x) => x.palavra)));
  const vezes = new Map<string, number>();
  const nomes = doTitulo.map((ps) => [...new Set(ps.map((p) => p.palavra).filter((p) => proprios.has(p)))]);
  for (const ns of nomes) for (const n of ns) vezes.set(n, (vezes.get(n) ?? 0) + 1);
  // nome em matérias demais ("Brasil") não aproxima duas matérias
  const teto = Math.max(4, Math.ceil(refs.length * 0.04));
  return refs
    .map((r, i) => {
      const texto = `${r.title}\n${r.summary}`;
      return { ...r, em: Date.parse(r.publishedAt), programas: regras.filter((x) => x.re.test(texto)).map((x) => x.slug), assuntos: nomes[i]!.filter((n) => vezes.get(n)! > 1 && vezes.get(n)! <= teto) };
    })
    .sort(ordemDasMaterias);
}

const emComum = (a: readonly string[], b: readonly string[]) => a.some((x) => b.includes(x));
const pontos = (a: ItemAcervo, b: ItemAcervo) =>
  (emComum(a.programas, b.programas) ? 4 : 0) + (emComum(a.assuntos, b.assuntos) ? 2 : 0) + (a.editoriaSlug === b.editoriaSlug ? 1 : 0);

/**
 * As mais próximas de `atual`: mesmo programa, depois mesmo assunto, depois mesma editoria. No empate, a que recebeu menos links e a mais
 * recente. Matéria patrocinada fica de fora (o cartão não traz o rótulo).
 */
export function escolherRelacionadas(atual: ItemAcervo, candidatas: readonly ItemAcervo[], recebidos: ReadonlyMap<string, number>, limite = 6): ItemAcervo[] {
  const melhores: { item: ItemAcervo; pontos: number; recebidos: number }[] = [];
  for (const item of candidatas) {
    if (item.slug === atual.slug || item.sponsored) continue;
    const p = pontos(atual, item);
    if (!p) continue;
    const novo = { item, pontos: p, recebidos: recebidos.get(item.slug) ?? 0 };
    const lugar = melhores.findIndex((m) => (novo.pontos - m.pontos || m.recebidos - novo.recebidos || item.em - m.item.em || comparar(m.item.slug, novo.item.slug)) > 0);
    if (lugar >= 0) melhores.splice(lugar, 0, novo);
    else if (melhores.length < limite) melhores.push(novo);
    if (melhores.length > limite) melhores.pop();
  }
  return melhores.map((m) => m.item);
}

/** A matéria anterior (mais antiga) e a próxima (mais recente) da mesma editoria. `acervo` na ordem do anel. */
export function vizinhas(atual: ItemAcervo, acervo: readonly ItemAcervo[]): { anterior: ItemAcervo | null; proxima: ItemAcervo | null } {
  const daEditoria = acervo.filter((x) => x.editoriaSlug === atual.editoriaSlug && x.slug !== atual.slug);
  const depois = daEditoria.findIndex((x) => ordemDasMaterias(x, atual) > 0);
  const lugar = depois < 0 ? daEditoria.length : depois;
  return { anterior: daEditoria[lugar] ?? null, proxima: daEditoria[lugar - 1] ?? null };
}

export interface LinksDaMateria { relacionadas: ItemAcervo[]; mais: ItemAcervo[]; anterior: ItemAcervo | null; proxima: ItemAcervo | null }

/** Todos os links da matéria, sem repetir. O anel e as vizinhas são fixos; a relevância (já distribuída, quando houver) completa. */
export function linksDaMateria(atual: ItemAcervo, acervo: readonly ItemAcervo[], d: Distribuicao): LinksDaMateria {
  const { anterior, proxima } = vizinhas(atual, acervo);
  const mais = seguintesNoAnel(acervo, atual, ordemDasMaterias, LINKS_DO_ANEL).filter((x) => x.slug !== anterior?.slug && x.slug !== proxima?.slug);
  const fixos = new Set([anterior, proxima, ...mais].map((x) => x?.slug));
  const livres = acervo.filter((x) => !fixos.has(x.slug));
  // a distribuição é guardada por mais tempo que o acervo: só vale a escolha que ainda está no ar
  const guardadas = (d.escolhas.get(atual.slug) ?? []).flatMap((s) => livres.find((x) => x.slug === s) ?? []);
  const relacionadas = guardadas.length === MAX_CARTOES ? guardadas : escolherRelacionadas(atual, livres, d.recebidos, MAX_CARTOES);
  return { relacionadas, mais, anterior, proxima };
}

export interface Distribuicao { escolhas: ReadonlyMap<string, readonly string[]>; recebidos: ReadonlyMap<string, number> }

/** Escolhas do acervo inteiro, da matéria mais antiga para a mais nova, contando os links já dados: o empate vai para quem recebeu menos. */
export function distribuir(acervo: readonly ItemAcervo[]): Distribuicao {
  const recentes = [...acervo].sort((a, b) => b.em - a.em || comparar(a.slug, b.slug)).slice(0, MAX_DISTRIBUIDAS);
  const recebidos = new Map<string, number>();
  const escolhas = new Map<string, readonly string[]>();
  const lugar = new Map(acervo.map((x, i) => [x.slug, i]));
  for (const atual of recentes.reverse()) {
    // os links fixos da página: as LINKS_DO_ANEL seguintes e a anterior no anel
    const i = lugar.get(atual.slug)!;
    const fixos = new Set(Array.from({ length: LINKS_DO_ANEL + 2 }, (_, k) => acervo[(i - 1 + k + acervo.length) % acervo.length]!.slug));
    const slugs = escolherRelacionadas(atual, recentes.filter((x) => !fixos.has(x.slug)), recebidos, MAX_CARTOES).map((x) => x.slug);
    for (const s of slugs) recebidos.set(s, (recebidos.get(s) ?? 0) + 1);
    escolhas.set(atual.slug, slugs);
  }
  return { escolhas, recebidos };
}

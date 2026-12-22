// Leitura do acervo para os links internos (SEO completo, R3): matérias em campos leves, nunca o corpo. Falhou = null, e a página
// segue com a regra anterior.
import { comCache, TTL_MS } from '@/lib/cache-leitura';
import { expressaoDe } from './links-materia';
import { lerListaProgramas, programasLigados } from './programas';
import { regraPara } from './redirects';
import { lerRedirecionamentos } from './redirects-lidos';
import { distribuir, linksDaMateria, prepararAcervo, type Distribuicao, type ItemAcervo, type LinksDaMateria } from './relacionadas';
import { getSource } from './source';
import type { Article, ArticleRef, EventItem } from './types';

/** Sem dado velho (`velhoMs` = `ttlMs`): matéria despublicada deixa de receber links em até 60 s. */
async function lerAcervo(): Promise<ItemAcervo[] | null> {
  try {
    return await comCache('materias:acervo', async () => {
      const [refs, programas, regras] = await Promise.all([getSource().listAcervo(), lerListaProgramas(), getSource().kind === 'api' ? lerRedirecionamentos() : []]);
      if (!refs) throw new Error('acervo indisponível'); // exceção não é guardada
      if (!programas && programasLigados()) throw new Error('programas indisponíveis');
      // endereço que o Studio redireciona não recebe link, como no sitemap
      return prepararAcervo(refs.filter((r) => !regraPara({ pathname: `/noticia/${r.slug}`, search: '' }, regras)), programas?.programas ?? []);
    }, { velhoMs: TTL_MS });
  } catch {
    return null;
  }
}

/** Só decide desempates e a escolha dos cartões; quem está no ar é sempre conferido no acervo. */
const lerDistribuicao = async (acervo: ItemAcervo[]): Promise<Distribuicao> =>
  (await comCache('materias:distribuicao', async () => distribuir(acervo), { ttlMs: 10 * 60_000, velhoMs: 20 * 60_000 }))!;

export interface LeituraDaMateria extends Omit<LinksDaMateria, 'relacionadas'> { relacionadas: Article[] }

/** Links da página de uma matéria. Sem o acervo, só as relacionadas pela regra anterior (as mais recentes da editoria). */
export async function lerLinksDaMateria(a: Article): Promise<LeituraDaMateria> {
  const src = getSource();
  const acervo = await lerAcervo();
  if (!acervo?.length) return { relacionadas: await src.getRelated(a, 3), mais: [], anterior: null, proxima: null };
  const atual = acervo.find((x) => x.slug === a.slug) ?? prepararAcervo([a], (await lerListaProgramas())?.programas ?? [])[0]!;
  const l = linksDaMateria(atual, acervo, await lerDistribuicao(acervo));
  const cartoes = await src.getCards(l.relacionadas.map((x) => x.slug));
  if (cartoes) return { ...l, relacionadas: cartoes };
  const jaNaPagina = new Set([l.anterior, l.proxima, ...l.mais].map((x) => x?.slug));
  return { ...l, relacionadas: (await src.getRelated(a, 3)).filter((x) => !jaNaPagina.has(x.slug)) };
}

const maisRecentes = (itens: ItemAcervo[], limite: number): ItemAcervo[] => itens.sort((a, b) => b.em - a.em).slice(0, limite);

/** Matérias que citam o programa no título ou no resumo, da mais recente. Patrocinada não entra: a lista da página não tem rótulo. */
export async function materiasDoPrograma(slug: string, limite = 6): Promise<ItemAcervo[]> {
  return maisRecentes(((await lerAcervo()) ?? []).filter((x) => !x.sponsored && x.programas.includes(slug)), limite);
}

/** Matérias por endereço, sem ler uma a uma no banco. `null` = acervo indisponível. */
export async function materiasPorSlug(slugs: readonly string[]): Promise<ItemAcervo[] | null> {
  const quais = new Set(slugs);
  return (await lerAcervo())?.filter((x) => quais.has(x.slug)) ?? null;
}

/**
 * Nome do evento sem o ano nem o complemento ("Fitur 2027" vira "Fitur"). `null` quando não identifica o evento: palavra curta ("Move") ou
 * sigla que o próprio título precisa explicar ("STM - Saudi Travel Market").
 */
export function nomeDoEvento(titulo: string): string | null {
  const [parte = ''] = titulo.split(/\s[-–]\s|[:(|]/);
  const nome = parte.replace(/\b(?:19|20)\d{2}\b/g, '').replace(/\s+/g, ' ').trim();
  if (nome.length >= 5) return nome;
  return /^\p{Lu}{3,}$/u.test(nome) && !/\s[-–]\s/.test(titulo) ? nome : null;
}

/** Matérias que citam o evento pelo nome, da mais recente. */
export async function materiasDoEvento(ev: Pick<EventItem, 'title'>, limite = 3): Promise<ArticleRef[]> {
  const nome = nomeDoEvento(ev.title);
  if (!nome) return [];
  const re = expressaoDe([nome]);
  return maisRecentes(((await lerAcervo()) ?? []).filter((x) => re.test(`${x.title}\n${x.summary}`)), limite);
}

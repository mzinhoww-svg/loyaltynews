import type { ArticleRecord } from '../api/store';
import { nomesDoTitulo, palavrasDoTitulo } from './agrupar';

/**
 * Notícia repetida (21/12/2026): compara a matéria pronta com as publicadas nos últimos dias. Limiares medidos contra as 247 matérias no
 * ar: pega TIM/GOL/LATAM, Gol Confins–Maceió e ALL Accor, e deixa passar as parecidas que são outra notícia (Azul com Inter e Azul com
 * Itaú; pesquisa do MTur no Sudeste e no Centro-Oeste). Determinístico, sem modelo.
 */
export const JANELA_REPETIDA_MS = 5 * 86_400_000;
export const MIN_SEMELHANCA_TEXTO = 0.3;
export const MIN_SEMELHANCA_TITULO = 0.55;

const jaccard = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => {
  let c = 0;
  for (const w of a) if (b.has(w)) c++;
  return a.size + b.size - c === 0 ? 0 : c / (a.size + b.size - c);
};
const numeros = (w: ReadonlySet<string>): string[] => [...w].filter((x) => /^\d+$/.test(x));

export interface TextoCurto { titulo: string; resumo: string }

export function mesmaNoticia(a: TextoCurto, b: TextoCurto): boolean {
  const ta = palavrasDoTitulo(a.titulo); const tb = palavrasDoTitulo(b.titulo);
  const xa = palavrasDoTitulo(`${a.titulo} . ${a.resumo}`); const xb = palavrasDoTitulo(`${b.titulo} . ${b.resumo}`);
  const na = nomesDoTitulo(a.titulo); const nb = nomesDoTitulo(b.titulo);
  if (![...na].some((n) => nb.has(n))) return false;
  // cada manchete tem um nome (ou um número) que a outra matéria não cita em lugar nenhum: são duas notícias
  const soDeA = [...na].some((n) => !xb.has(n)); const soDeB = [...nb].some((n) => !xa.has(n));
  if (soDeA && soDeB) return false;
  if (numeros(ta).some((n) => !xb.has(n)) && numeros(tb).some((n) => !xa.has(n))) return false;
  return jaccard(xa, xb) >= MIN_SEMELHANCA_TEXTO || jaccard(ta, tb) >= MIN_SEMELHANCA_TITULO;
}

const dataDe = (r: ArticleRecord): number => Date.parse(r.retroativa?.dataOriginal ?? r.publication?.publishedAt ?? r.updatedAt);
const textoDe = (r: ArticleRecord): TextoCurto => ({ titulo: r.draft?.headline ?? '', resumo: r.draft?.resumo ?? '' });

export function materiaRepetida(nova: ArticleRecord, publicada: ArticleRecord): boolean {
  if (!nova.draft || !publicada.draft) return false;
  const d = Math.abs(dataDe(nova) - dataDe(publicada));
  return !(d > JANELA_REPETIDA_MS) && mesmaNoticia(textoDe(nova), textoDe(publicada));
}

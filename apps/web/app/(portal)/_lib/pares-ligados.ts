// Ligações entre matérias, páginas de transferência e programas do Market Data. Tudo puro: recebe os pares públicos e devolve as escolhas.
import type { ParPublico } from '@/app/api/_lib/campanhas-publicas';
import { comparar, seguintesNoAnel } from './anel';
import type { ParDetalhe } from './campanhas';
import { expressaoDe } from './links-materia';
import { nomeCurto, paresNoIndice } from './seo-textos';

export const MAX_PARES_NA_MATERIA = 3;
export const MAX_VIZINHOS = 4;

/**
 * Como cada programa aparece nas matérias, quando o nome do cadastro não serve. "Azul" e "LATAM" sozinhos são a companhia aérea, e
 * "Caixa" e "Inter" têm outros sentidos: só valem as formas que identificam o programa ou o banco.
 */
const FORMAS: Readonly<Record<string, readonly string[]>> = {
  azul: ['Azul Fidelidade', 'Clube Azul', 'TudoAzul'], latampass: ['LATAM Pass', 'Latam Pass'], all: ['ALL Accor'],
  itau: ['Itaú', 'Iupp'], c6: ['C6 Bank', 'C6', 'Átomos'], inter: ['Inter Loop', 'Banco Inter'], nubank: ['Nubank', 'NuPay'],
  caixa: ['Caixa Econômica', 'UAU Caixa', 'Cartões Caixa', 'cartões Caixa'], btg: ['BTG'], xp: ['XP Investimentos', 'cartão XP', 'cartões XP'],
};
const cita = (texto: string, p: { id: string; nome: string }): boolean => expressaoDe(FORMAS[p.id] ?? [p.nome]).test(texto);

/** A matéria trata de transferir pontos com bônus (as duas ideias na mesma frase). */
export const falaDeTransferencia = (paragrafos: readonly string[]): boolean =>
  /transfer(?:ênci|ir|e\b|em\b|id)[^.\n]{0,120}(?:bônus|bonifica)|(?:bônus|bonifica)[^.\n]{0,120}transfer(?:ênci|ir|e\b|em\b|id)/iu.test(paragrafos.join('\n'));

/**
 * Pares da matéria: origem e destino precisam estar no título ou no resumo. O corpo não conta, porque também cita quem ficou de fora da
 * oferta ("pontos da Esfera não participam"). Sem origem na chamada, vale a página "todos os parceiros" do destino. Só páginas do índice.
 */
export function paresDaMateria(m: { titulo: string; resumo: string }, pares: readonly ParPublico[]): ParPublico[] {
  const chamada = `${m.titulo}\n${m.resumo}`;
  const doDestino = paresNoIndice(pares).filter((p) => p.destino && cita(chamada, p.destino));
  const comOrigem = doDestino.filter((p) => p.origem && cita(chamada, p.origem));
  return (comOrigem.length ? comOrigem : doDestino.filter((p) => !p.origem))
    .sort((a, b) => b.campanhas12m - a.campanhas12m || comparar(a.slug, b.slug))
    .slice(0, MAX_PARES_NA_MATERIA);
}

/** Índice do bloco que fecha o `n`-ésimo parágrafo (ou o último, se houver menos); -1 sem parágrafo. */
export function lugarDepoisDoParagrafo(corpo: readonly { type: string }[], n: number): number {
  const lugares = corpo.flatMap((b, i) => (b.type === 'heading' || b.type === 'quote' ? [] : [i]));
  return lugares[Math.min(n, lugares.length) - 1] ?? -1;
}

export interface VizinhosDoPar { pares: ParPublico[]; programas: { id: string; nome: string }[] }

/** Saídas da página do par: outras origens do mesmo destino (em anel, para todas receberem links) e as páginas dos dois programas. */
export function vizinhosDoPar(d: Pick<ParDetalhe, 'chave' | 'slug'>, pares: readonly ParPublico[]): VizinhosDoPar {
  const [, o, t] = d.chave.split('|');
  if (!d.slug || !t) return { pares: [], programas: [] };
  const ordem = (a: { slug: string }, b: { slug: string }) => comparar(a.slug, b.slug);
  const mesmoDestino = paresNoIndice(pares).filter((p) => p.destino?.id === t).sort(ordem);
  const programas = [o, t].flatMap((id) => {
    const achado = pares.flatMap((p) => [p.origem, p.destino]).find((x) => x?.id === id);
    return achado ? [{ id: achado.id, nome: nomeCurto(achado) ?? achado.nome }] : [];
  });
  return { pares: seguintesNoAnel<ParPublico>(mesmoDestino, { slug: d.slug } as ParPublico, ordem, MAX_VIZINHOS), programas };
}

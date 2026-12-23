// Fatos curtos do cartão de programa (/programas). Módulo puro: cada fato sai identificado, nunca reconhecido pela posição na lista.
import type { ProgramaPublico } from './programas';

/** Abreviações cujo ponto não termina a frase, mesmo seguidas de maiúscula ("Sr. João", "ex. Smiles"). */
const ABREVIACAO = /(?:^|[\s(])(?:sr|sra|srs|sras|dr|dra|prof|profa|ex|p\. ?ex|etc|obs|art|arts|inc|nº|n|no|núm|núms|tel|av|aprox|máx|mín|cia|ltda|vs|\p{Lu})\.$/iu;

/** Primeira frase completa, nunca cortada no meio, e se sobrou texto depois dela. Na dúvida, mantém mais texto em vez de cortar. */
export function primeiraFrase(texto: string): { frase: string; temMais: boolean } {
  const t = texto.trim();
  for (const m of t.matchAll(/[.!?](?=\s+["“(]?\p{Lu})/gu)) {
    const frase = t.slice(0, m.index + 1);
    if (!ABREVIACAO.test(frase)) return { frase, temMais: true };
  }
  return { frase: t, temMais: false };
}

export const AVISO_VALIDADE = 'Regra completa na ficha.';

type Dados = Pick<ProgramaPublico, 'temClube' | 'nomeClube' | 'validade'> & { parceiros: readonly unknown[] };

/** O que a lista de /programas mostra de cada um, em colunas fixas: cada dado sempre no mesmo lugar, e o que falta (null) é dito. */
export function colunasDoPrograma(p: Dados): { rotulo: string; valor: string | null; nota?: string }[] {
  const v = p.validade?.trim() ? primeiraFrase(p.validade) : null;
  const n = p.parceiros.length;
  return [
    { rotulo: 'Clube', valor: p.temClube === null ? null : p.temClube ? (p.nomeClube ?? 'Tem clube') : 'Não tem' },
    { rotulo: 'Transfere para', valor: n ? `${n} ${n === 1 ? 'parceiro' : 'parceiros'}` : null },
    { rotulo: 'Validade dos pontos', valor: v?.frase ?? null, ...(v?.temMais ? { nota: AVISO_VALIDADE } : {}) },
  ];
}

// Ritmo de um par de transferência: diz se "costuma voltar a cada N dias" ainda é verdade. Módulo puro, comum a todas as telas do portal.

/** Só o que a conta precisa (serve para o par da lista e para o resumo da página do par). */
export interface RitmoDoPar { intervaloDias: number | null; diasDesdeUltima: number | null }

/** Quanto do intervalo típico já passou desde a última campanha (0 a 1). Só com os dois números do próprio par. */
export const cicloDe = (x: RitmoDoPar): number | null => (x.intervaloDias && x.diasDesdeUltima !== null ? Math.min(1, x.diasDesdeUltima / x.intervaloDias) : null);

/**
 * O intervalo típico só descreve o par enquanto o histórico recente o confirma. Quando já passou mais de três vezes o intervalo sem bônus
 * (ex.: "a cada 3 dias", última há 75), o ritmo mudou e a frase "costuma voltar" seria falsa.
 */
export const ritmoVale = <T extends RitmoDoPar>(x: T): x is T & { intervaloDias: number; diasDesdeUltima: number } =>
  Boolean(x.intervaloDias && x.diasDesdeUltima !== null && x.diasDesdeUltima <= 3 * x.intervaloDias);

/** Primeiro os pares com ritmo confirmado, do mais perto do intervalo típico para o mais longe; por fim os que perderam o ritmo. Empate: pela chave. */
export const ordemRetorno = (a: RitmoDoPar & { chave: string }, b: RitmoDoPar & { chave: string }): number =>
  Number(ritmoVale(b)) - Number(ritmoVale(a)) || (cicloDe(b) ?? 0) - (cicloDe(a) ?? 0) || (a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : 0);

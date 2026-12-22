// Links internos com mínimo garantido (SEO completo, R3). A coleção ordenada é um anel: cada página aponta para as `n` seguintes e a
// última volta à primeira. Assim todo item recebe `n` links, seja qual for o tamanho da coleção, e um item novo só mexe nos vizinhos dele.

export type Ordem<T> = (a: T, b: T) => number;

/** Comparação por código (não por idioma): a ordem do anel é a mesma em qualquer servidor. */
export const comparar = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Os `n` itens seguintes a `atual`, sem ele e sem repetir (menos, se a coleção for menor). `ordenada` já vem na `ordem`, que não pode
 * empatar itens diferentes. Página fora da coleção (noindex, evento encerrado, matéria recém-publicada) ocupa o lugar que teria.
 */
export function seguintesNoAnel<T extends { slug: string }>(ordenada: readonly T[], atual: T, ordem: Ordem<T>, n: number): T[] {
  const outros = ordenada.filter((x) => x.slug !== atual.slug);
  const depois = outros.findIndex((x) => ordem(x, atual) > 0);
  const inicio = depois < 0 ? 0 : depois;
  return Array.from({ length: Math.min(n, outros.length) }, (_, i) => outros[(inicio + i) % outros.length]!);
}

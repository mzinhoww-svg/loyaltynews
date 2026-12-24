/**
 * Escolhe `limite` itens espalhados pela lista inteira, sempre os mesmos para a mesma semente. Serve para os links do fim da página: com
 * só os mais recentes, todas as páginas apontariam para as mesmas matérias e as antigas ficariam sem nenhum link.
 */
export function distribuido<T>(lista: readonly T[], semente: string, limite: number): T[] {
  if (lista.length <= limite) return [...lista];
  let h = 0;
  for (const c of semente) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  const passo = lista.length / limite;
  return Array.from({ length: limite }, (_, i) => lista[(h + Math.floor(i * passo)) % lista.length]!);
}

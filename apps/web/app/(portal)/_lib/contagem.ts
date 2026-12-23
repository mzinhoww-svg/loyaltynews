/** Número com a palavra no singular ou no plural: contar(1, 'resultado', 'resultados') é "1 resultado". */
export const contar = (n: number, um: string, muitos: string): string => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : muitos}`;

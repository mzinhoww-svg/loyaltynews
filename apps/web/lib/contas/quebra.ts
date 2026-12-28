// Pontos de um lote: usados, expirados e ainda válidos.

export interface Lote { origem: number; usados: number; expirados: number; validos: number }
export function contaQuebra({ origem, usados, expirados, validos }: Lote): { fecha: boolean; diferenca: number; hoje: number; limite: number } | null {
  if (!(origem > 0)) return null;
  const diferenca = origem - usados - expirados - validos;
  return { fecha: diferenca === 0, diferenca, hoje: expirados / origem, limite: (expirados + validos) / origem };
}

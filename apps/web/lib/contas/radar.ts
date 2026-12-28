// Quanto da mudança veio do total resgatado e quanto do destino.

export function decompor(r0: number, s0: number, r1: number, s1: number): { volume: number; composicao: number; saldo: number } {
  const volume = (r1 - r0) * s0; const composicao = r1 * (s1 - s0);
  return { volume, composicao, saldo: volume + composicao };
}

// Tipos comuns das contas. Nada aqui lê data do relógio, banco ou rede.

export interface Erro { campo: string; motivo: string }
export type Conta<T> = ({ ok: true } & T) | { ok: false; erros: Erro[] };
export interface Faixa { min: number; max: number }
export const baixo = (n: number): number => Math.floor(n + 1e-9);

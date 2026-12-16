// Propostas visuais do Market Data no estilo LN 2027 (para o dono comparar antes de escolher). Só aparecem com ?proposta=a|b|c,
// fora de produção e com LN_PROPOSTAS_MARKET=1. Sem isso, as páginas de /indicadores seguem exatamente como estão.
export type Proposta = 'a' | 'b' | 'c';
export const NOME_PROPOSTA: Record<Proposta, string> = { a: 'A · Painel', b: 'B · Lista compacta', c: 'C · Decisão primeiro' };

export function propostaDe(v: string | string[] | undefined): Proposta | null {
  if (process.env.LN_PROPOSTAS_MARKET !== '1' || process.env.APP_ENV === 'production') return null;
  const s = Array.isArray(v) ? v[0] : v;
  return s === 'a' || s === 'b' || s === 'c' ? s : null;
}

/** Mantém a proposta nos links internos (navegar entre telas sem perder a variação). */
export const comP = (href: string, p: Proposta): string => href + (href.includes('?') ? '&' : '?') + 'proposta=' + p;

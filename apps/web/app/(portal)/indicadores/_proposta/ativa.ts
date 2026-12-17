// Market Data no visual LN 2027. O dono escolheu a variação C ("Decisão primeiro") em 17/12/2026: ela vale quando a flag
// lnMarketData está ligada (staging pela DP-139; produção só depois que ele liberar). A comparação entre A, B e C continua
// disponível com ?proposta=a|b|c, fora de produção e com LN_PROPOSTAS_MARKET=1. Sem flag nem prévia, /indicadores segue como está.
import { runtimeFlags } from '@/lib/runtime-flags';

export type Proposta = 'a' | 'b' | 'c';
export const NOME_PROPOSTA: Record<Proposta, string> = { a: 'A · Painel', b: 'B · Lista compacta', c: 'C · Decisão primeiro' };

/** Modo de comparação das três variações (só fora de produção). */
export function emPrevia(): boolean {
  return process.env.LN_PROPOSTAS_MARKET === '1' && process.env.APP_ENV !== 'production';
}

export function propostaDe(v: string | string[] | undefined): Proposta | null {
  const s = Array.isArray(v) ? v[0] : v;
  if (emPrevia() && (s === 'a' || s === 'b' || s === 'c')) return s;
  return runtimeFlags().lnMarketData === true ? 'c' : null;
}

/** Mantém a variação nos links internos durante a comparação; com a flag ligada, os links ficam limpos. */
export const comP = (href: string, p: Proposta): string => (emPrevia() ? href + (href.includes('?') ? '&' : '?') + 'proposta=' + p : href);

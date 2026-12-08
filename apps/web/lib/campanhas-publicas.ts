// Páginas públicas de campanhas do Intelligence (Motor): histórico por par, mapa de parcerias, termômetro do milheiro, benchmark de cartões
// e, depois do portão, o índice de agressividade. Ligadas junto com o Market Data do portal (flag `portalMarketData`, DP-132), lida a CADA
// chamada pelo resolvedor do servidor (um valor lido no build ficaria embutido no pacote). Desligado, a API pública e as páginas respondem
// 404. O índice ainda exige 4 semanas observadas e 28 dias de motor no ar.
import { runtimeFlags } from './runtime-flags';

let override: boolean | null = null;

/** Market Data do portal ligado (menu, sitemap, /indicadores indexável). */
export function marketDataAtivo(): boolean {
  return override ?? runtimeFlags().portalMarketData === true;
}

export function campanhasPublicasAtivas(): boolean {
  return marketDataAtivo();
}

/** Só para testes. */
export function __forcarCampanhasPublicas(v: boolean | null): void {
  override = v;
}

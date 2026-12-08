import { isEnabled } from '@ln/contracts';

/**
 * Flags do portal. As que existem em `@ln/contracts` (todas desligadas por padrão) vêm de lá.
 * Market Data NÃO fica aqui: liga por `portalMarketData` (DP-132) e é lido em execução por `marketDataAtivo()` (apps/web/lib/campanhas-publicas.ts).
 * Podcast ainda não existe no contrato: fica desligado aqui.
 * Formulários (`portalFormularios`) NÃO ficam aqui: esta constante é avaliada no carregamento do módulo (embutida no build). Quem precisa
 * da flag lê `formulariosAtivos()` (apps/web/lib/portal-formularios.ts), que consulta o resolvedor de execução.
 */
export const flags = {
  /** The Loyal (newsletter): construída, entrega desligada até P-01. */
  theLoyal: isEnabled('theLoyal'),
  /** Instagram: construído, desligado (P-02). */
  instagram: isEnabled('instagram'),
  /** TODO(contracts): `portalPodcast` — Loyalty Talks sem episódios reais. */
  podcast: false,
} as const;

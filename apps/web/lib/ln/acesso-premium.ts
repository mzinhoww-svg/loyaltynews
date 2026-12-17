// Ponto de corte dos recursos premium do portal. Decisão do dono (17/12/2026): /campanhas é função premium ("depois vamos cobrar"),
// mas fica aberta por enquanto. Hoje tudo volta liberado; quando houver plano e cobrança (Fase 5, LN-5.01/5.07, a decidir pelo dono),
// a verificação entra aqui, no servidor, e as telas que já chamam esta função passam a respeitar o resultado.

export type RecursoPremium = 'campanhas';

export const RECURSOS_PREMIUM: Record<RecursoPremium, { rotulo: string }> = {
  campanhas: { rotulo: 'Calendário de campanhas' },
};

export interface AcessoPremium {
  recurso: RecursoPremium;
  premium: true;
  liberado: boolean;
  /** 'aberto': premium liberado para todos por decisão do dono, sem cobrança. */
  motivo: 'aberto';
}

export function acessoPremium(recurso: RecursoPremium): AcessoPremium {
  return { recurso, premium: true, liberado: true, motivo: 'aberto' };
}

// LN 2027, Fase 5 (flag lnPro): constantes do Pro usadas no portal, na API e no Studio. Sem dependência de servidor.
// Decisão do dono (17/12): tudo grátis por enquanto. Preço só existe quando o comercial preenche no Studio; nunca inventar.

/** O que mais interessa a quem entra na lista do Pro (lista fechada; o servidor recusa o resto). */
export const INTERESSES_PRO = ['estudos', 'fornecedores', 'base_programas', 'webinars', 'the_loyal_pro', 'dados_de_campanhas'] as const;
export type InteressePro = (typeof INTERESSES_PRO)[number];

export const ROTULO_INTERESSE_PRO: Record<InteressePro, string> = {
  estudos: 'Estudos e relatórios do setor',
  fornecedores: 'Diretório de fornecedores',
  base_programas: 'Base completa de programas para baixar',
  webinars: 'Webinars com o mercado',
  the_loyal_pro: 'Newsletter The Loyal Pro',
  dados_de_campanhas: 'Dados de campanhas dos programas',
};

/** Planos possíveis (a migração só aceita estes). */
export const PLANOS_PRO = ['pro', 'fornecedor_essencial', 'fornecedor_parceiro', 'fornecedor_fundador'] as const;
export type PlanoPro = (typeof PLANOS_PRO)[number];

export const ROTULO_PLANO: Record<PlanoPro, string> = {
  pro: 'LN Pro',
  fornecedor_essencial: 'Fornecedor Essencial',
  fornecedor_parceiro: 'Fornecedor Parceiro',
  fornecedor_fundador: 'Fornecedor Fundador',
};

export const PERIODICIDADES = ['mensal', 'anual'] as const;
export type Periodicidade = (typeof PERIODICIDADES)[number];
export const ROTULO_PERIODICIDADE: Record<Periodicidade, string> = { mensal: 'Mensal', anual: 'Anual' };

export const STATUS_ASSINATURA = ['ativa', 'suspensa', 'cancelada'] as const;
export type StatusAssinatura = (typeof STATUS_ASSINATURA)[number];
export const ROTULO_STATUS_ASSINATURA: Record<StatusAssinatura, string> = { ativa: 'Ativa', suspensa: 'Suspensa', cancelada: 'Cancelada' };

export const ESTADOS_PEDIDO = ['aberto', 'pago', 'cancelado', 'expirado'] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];
export const ROTULO_ESTADO_PEDIDO: Record<EstadoPedido, string> = { aberto: 'Aberto', pago: 'Pago', cancelado: 'Cancelado', expirado: 'Expirado' };

/** "R$ 49,90" a partir de centavos. */
export const reais = (centavos: number): string => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** "49,90" ou "49.90" ou "49" → centavos (null se vazio; NaN se inválido). */
export function centavosDeReais(texto: string): number | null {
  const t = texto.trim().replace(/^R\$\s*/i, '');
  if (!t) return null;
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return Number.NaN;
  return Math.round(Number(normal) * 100);
}

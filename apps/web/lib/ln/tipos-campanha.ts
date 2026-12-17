// LN 2027: tipos de campanha e rótulos. Sem dependências: entra também nos componentes de cliente.
export const TIPOS_CAMPANHA = ['transfer_bonus', 'points_purchase', 'club', 'award_sale', 'accrual'] as const;
export type TipoCampanha = (typeof TIPOS_CAMPANHA)[number];
export const ROTULO_TIPO: Record<TipoCampanha, string> = {
  transfer_bonus: 'Transferência bonificada',
  points_purchase: 'Compra de pontos',
  club: 'Clube',
  award_sale: 'Resgate com desconto',
  accrual: 'Acúmulo turbinado',
};

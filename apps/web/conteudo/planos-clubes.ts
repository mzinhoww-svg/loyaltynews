// Preços dos clubes lidos nas páginas e nos regulamentos oficiais, com a data da leitura. Sem confirmação, o plano entra com o motivo e fora da conta.
export interface PlanoLido { programa: string; nome: string; mensal: number | null; pontos: number; parcelas: number; lidoEm: string; motivo?: string }
export const PLANOS: readonly PlanoLido[] = [
  { programa: 'Smiles', nome: 'Clube 1.000, mensal', mensal: 46, pontos: 1_000, parcelas: 0, lidoEm: '2026-12-28' },
  { programa: 'Smiles', nome: 'Clube 2.000, mensal', mensal: 82, pontos: 2_000, parcelas: 0, lidoEm: '2026-12-28' },
  { programa: 'Smiles', nome: 'Clube 5.000, mensal', mensal: 199, pontos: 5_000, parcelas: 0, lidoEm: '2026-12-28' },
  { programa: 'Smiles', nome: 'Clube 7.000, mensal', mensal: 255, pontos: 7_000, parcelas: 0, lidoEm: '2026-12-28' },
  { programa: 'Smiles', nome: 'Clube 10.000, mensal', mensal: 370, pontos: 10_000, parcelas: 0, lidoEm: '2026-12-28' },
  { programa: 'Smiles', nome: 'Clube 20.000', mensal: null, pontos: 20_000, parcelas: 0, lidoEm: '2026-12-28', motivo: 'só para clientes escolhidos pela companhia' },
  { programa: 'Azul', nome: 'Clube 1.000, mensal', mensal: 45, pontos: 1_000, parcelas: 0, lidoEm: '2026-12-28' },
  { programa: 'Azul', nome: 'Clube 1.000, anual em 12 vezes', mensal: 42, pontos: 1_000, parcelas: 12, lidoEm: '2026-12-28' },
  { programa: 'Azul', nome: 'Clubes 2.000 a 20.000', mensal: null, pontos: 2_000, parcelas: 0, lidoEm: '2026-12-28', motivo: 'preço não aparece na página aberta' },
  { programa: 'Livelo', nome: 'Essencial, anual em 12 vezes', mensal: 47.41, pontos: 1_000, parcelas: 12, lidoEm: '2026-12-24' },
  { programa: 'Livelo', nome: 'Especial, anual em 12 vezes', mensal: 199.5, pontos: 5_000, parcelas: 12, lidoEm: '2026-12-24' },
  { programa: 'Livelo', nome: 'Premium, anual em 12 vezes', mensal: 825, pontos: 20_000, parcelas: 12, lidoEm: '2026-12-24' },
];

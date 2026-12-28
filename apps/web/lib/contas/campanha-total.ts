// Campanha com os totais dos dois grupos, de tamanhos iguais ou não.
import type { Conta, Erro } from './tipos';

export interface Grupo { pessoas: number | null; margem: number | null; custo: number | null; compradores?: number | null }
export interface EntradaTotais { com: Grupo; sem: Grupo; fixo: number; proporcaoPrevista?: number | null; janelaEncerrada: boolean }
export interface Totais { k: number; margemAdicional: number; investimento: number; resultado: number; retorno: number | null; sorteio: 'ok' | 'desvio' | 'nao_informado' }

export function contaTotais({ com, sem, fixo, proporcaoPrevista = null, janelaEncerrada }: EntradaTotais): Conta<Totais> {
  const erros: Erro[] = [];
  for (const [nome, g] of [['com', com], ['sem', sem]] as const) {
    if (!(g.pessoas !== null && g.pessoas > 0)) erros.push({ campo: `${nome}.pessoas`, motivo: 'grupo vazio' });
    if (g.margem === null) erros.push({ campo: `${nome}.margem`, motivo: 'falta informar' });
    if (g.custo === null) erros.push({ campo: `${nome}.custo`, motivo: 'falta informar' });
    if (g.pessoas !== null && (g.compradores ?? 0) > g.pessoas) erros.push({ campo: `${nome}.compradores`, motivo: 'mais compradores que pessoas' });
  }
  if (!janelaEncerrada) erros.push({ campo: 'janela', motivo: 'a janela ainda não terminou' });
  if (erros.length) return { ok: false, erros };
  const k = com.pessoas! / sem.pessoas!;
  const margemAdicional = com.margem! - k * sem.margem!;
  const investimento = com.custo! - k * sem.custo! + fixo;
  const resultado = margemAdicional - investimento;
  let sorteio: Totais['sorteio'] = 'nao_informado';
  if (proporcaoPrevista !== null && proporcaoPrevista > 0 && proporcaoPrevista < 1) {
    const n = com.pessoas! + sem.pessoas!;
    const x = (com.pessoas! - n * proporcaoPrevista) ** 2 / (n * proporcaoPrevista * (1 - proporcaoPrevista));
    sorteio = x > 10.828 ? 'desvio' : 'ok'; // qui-quadrado, 1 grau, p < 0,001
  }
  return { ok: true, k, margemAdicional, investimento, resultado, retorno: investimento > 0 ? resultado / investimento : null, sorteio };
}

/** Pedidos novos para empatar; null quando cada pedido novo não deixa margem. */
export const pedidosParaEmpatar = (comprometido: number, margemPorPedido: number, custoPorPedido: number): number | null =>
  margemPorPedido > custoPorPedido ? Math.ceil(comprometido / (margemPorPedido - custoPorPedido) - 1e-9) : null;

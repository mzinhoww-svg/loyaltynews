// LN 2027, Fase 5 (flag lnPro): chamadas do Studio às rotas de fornecedores (em processo, com a sessão do usuário), no molde de rotas-ln.ts.
import * as listaRoute from '@/app/api/studio/fornecedores/route';
import * as itemRoute from '@/app/api/studio/fornecedores/[id]/route';
import * as transicaoRoute from '@/app/api/studio/fornecedores/[id]/transicao/route';
import * as pedidosRoute from '@/app/api/studio/fornecedores/[id]/pedidos/route';
import type { SolucaoFornecedor, StatusFornecedor } from '@/app/api/_lib/ln-fornecedores';
import { chamar, type Despachante } from './backend';

type Handler = (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;
const com = (h: unknown, params: Record<string, string>): Despachante => (req) => (h as Handler)(req, { params: Promise.resolve(params) });

export interface MarcaFornecedor { id: string; slug: string; nome: string; status: string; logo: string | null }
export interface TotaisPedidos { total: number; comConsentimento: number }
export interface FornecedorItem {
  id: string; slug: string; status: StatusFornecedor; destaquePago: boolean; solucoes: SolucaoFornecedor[]; atualizadoEm: string;
  marca: MarcaFornecedor | null; pedidos: TotaisPedidos;
}
export interface FornecedorDetalhe {
  id: string; slug: string; brandId: string; descricao: string; solucoes: SolucaoFornecedor[]; cases: { titulo: string; resumo: string; url?: string }[];
  site: string | null; destaquePago: boolean; status: StatusFornecedor; criadoEm: string; atualizadoEm: string; marca: MarcaFornecedor | null;
  marcas: { id: string; slug: string; nome: string; status: string }[]; pedidos: TotaisPedidos;
}
export interface PedidoFornecedor {
  id: string; nome: string; email: string; empresa: string | null; cargo: string | null; mensagem: string | null; consentiu: boolean; vezes: number; criadoEm: string; atualizadoEm: string;
}

const BASE = '/api/studio/fornecedores';

export const apiFornecedores = {
  listar: () => chamar<{ data: { itens: FornecedorItem[]; indicadores: { publicados: number; rascunhos: number; comDestaque: number; pedidos: number }; marcas: { id: string; slug: string; nome: string; status: string }[] } }>(listaRoute.GET as Despachante, BASE),
  criar: (corpo: unknown) => chamar<{ data: { id: string } }>(listaRoute.POST as Despachante, BASE, { metodo: 'POST', corpo }),
  obter: (id: string) => chamar<{ data: FornecedorDetalhe }>(com(itemRoute.GET, { id }), `${BASE}/${id}`),
  editar: (id: string, corpo: unknown) => chamar(com(itemRoute.PATCH, { id }), `${BASE}/${id}`, { metodo: 'PATCH', corpo }),
  excluir: (id: string) => chamar(com(itemRoute.DELETE, { id }), `${BASE}/${id}`, { metodo: 'DELETE' }),
  transitar: (id: string, corpo: unknown) => chamar(com(transicaoRoute.POST, { id }), `${BASE}/${id}/transicao`, { metodo: 'POST', corpo }),
  pedidos: (id: string) => chamar<{ data: { totais: TotaisPedidos; pedidos: PedidoFornecedor[] } }>(com(pedidosRoute.GET, { id }), `${BASE}/${id}/pedidos`),
};

// LN 2027, Fase 5: chamadas do Studio às rotas do Pro (planos, acesso, interesse e pedidos), em processo e com a sessão do usuário,
// no mesmo molde de rotas-ln.ts. O CSV da lista de interesse é baixado direto pelo navegador (GET com o cookie do Studio).
import * as planosRoute from '@/app/api/studio/pro/planos/route';
import * as assinaturasRoute from '@/app/api/studio/pro/assinaturas/route';
import * as assinaturaRoute from '@/app/api/studio/pro/assinaturas/[id]/route';
import * as interesseRoute from '@/app/api/studio/pro/interesse/route';
import * as pedidosRoute from '@/app/api/studio/pro/pedidos/route';
import * as pedidoRoute from '@/app/api/studio/pro/pedidos/[id]/route';
import type { AssinaturaStudio, InteresseStudio, PedidoStudio, PlanoStudio } from '@/app/api/_lib/ln-pro';
import { chamar, type Despachante } from './backend';

export type { AssinaturaStudio, InteresseStudio, PedidoStudio, PlanoStudio };

type Handler = (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;
const com = (h: unknown, params: Record<string, string>): Despachante => (req) => (h as Handler)(req, { params: Promise.resolve(params) });

const BASE = '/api/studio/pro';
export const CSV_INTERESSE = `${BASE}/interesse/exportar`;

export const apiPro = {
  planos: {
    listar: () => chamar<{ data: { cobranca: boolean; planos: PlanoStudio[] } }>(planosRoute.GET as Despachante, `${BASE}/planos`),
    salvar: (corpo: unknown) => chamar<{ data: { slug: string } }>(planosRoute.PATCH as Despachante, `${BASE}/planos`, { metodo: 'PATCH', corpo }),
  },
  acesso: {
    listar: () => chamar<{ data: AssinaturaStudio[] }>(assinaturasRoute.GET as Despachante, `${BASE}/assinaturas`),
    conceder: (corpo: unknown) => chamar<{ data: { id: string; leitor: boolean } }>(assinaturasRoute.POST as Despachante, `${BASE}/assinaturas`, { metodo: 'POST', corpo }),
    mudar: (id: string, corpo: unknown) =>
      chamar<{ data: { id: string; status: string } }>(com(assinaturaRoute.PATCH, { id }), `${BASE}/assinaturas/${encodeURIComponent(id)}`, { metodo: 'PATCH', corpo }),
  },
  interesse: {
    listar: () => chamar<{ data: InteresseStudio[] }>(interesseRoute.GET as Despachante, `${BASE}/interesse`),
  },
  pedidos: {
    listar: () => chamar<{ data: PedidoStudio[] }>(pedidosRoute.GET as Despachante, `${BASE}/pedidos`),
    acao: (id: string, acao: 'baixa' | 'cancelar') =>
      chamar<{ data: { id: string; estado: string; assinaturaId: string | null } }>(com(pedidoRoute.PATCH, { id }), `${BASE}/pedidos/${encodeURIComponent(id)}`, { metodo: 'PATCH', corpo: { acao } }),
  },
};

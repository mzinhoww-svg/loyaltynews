// LN 2027, Fase 5 (flag lnPro): chamadas do Studio às rotas de estudos (em processo, com a sessão do usuário), no molde de rotas-ln.ts.
import * as estudosRoute from '@/app/api/studio/estudos/route';
import * as estudoRoute from '@/app/api/studio/estudos/[id]/route';
import * as arquivoRoute from '@/app/api/studio/estudos/[id]/arquivo/route';
import * as marcasRoute from '@/app/api/studio/marcas/route';
import type { EstudoStudio } from '@/app/api/_lib/ln-estudos';
import { chamar, type Despachante } from './backend';

type Handler = (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;
const com = (h: unknown, params: Record<string, string>): Despachante => (req) => (h as Handler)(req, { params: Promise.resolve(params) });
const ES = '/api/studio/estudos';

export type { EstudoStudio };

export const apiEstudos = {
  listar: () => chamar<{ data: EstudoStudio[] }>(estudosRoute.GET as Despachante, ES),
  criar: (form: FormData) => chamar<{ data: { id: string } }>(estudosRoute.POST as Despachante, ES, { metodo: 'POST', form }),
  detalhar: (id: string) => chamar<{ data: EstudoStudio }>(com(estudoRoute.GET, { id }), `${ES}/${id}`),
  editar: (id: string, corpo: unknown) => chamar<{ data: EstudoStudio }>(com(estudoRoute.PATCH, { id }), `${ES}/${id}`, { metodo: 'PATCH', corpo }),
  trocarArquivo: (id: string, form: FormData) => chamar(com(arquivoRoute.PUT, { id }), `${ES}/${id}/arquivo`, { metodo: 'PUT', form }),
  /** Marcas para escolher o patrocinador (nome e id). */
  marcas: () => chamar<{ data: { id: string; nome: string; status: string }[] }>(marcasRoute.GET as Despachante, '/api/studio/marcas'),
};

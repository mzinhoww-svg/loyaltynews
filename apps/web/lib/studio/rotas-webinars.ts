// LN 2027, Fase 4: chamadas do Studio às rotas de webinars (em processo, com a sessão do usuário), no molde de rotas-ln.ts.
import * as webinarsRoute from '@/app/api/studio/webinars/route';
import * as webinarRoute from '@/app/api/studio/webinars/[id]/route';
import type { WebinarStudio } from '@/app/api/_lib/ln-webinars';
import { chamar, type Despachante } from './backend';

type Handler = (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;
const com = (h: unknown, params: Record<string, string>): Despachante => (req) => (h as Handler)(req, { params: Promise.resolve(params) });

export type { WebinarStudio };
export interface MarcaEscolha { id: string; nome: string }

const WB = '/api/studio/webinars';

export const apiWebinars = {
  listar: () => chamar<{ data: { itens: WebinarStudio[]; marcas: MarcaEscolha[] } }>(webinarsRoute.GET as Despachante, WB),
  criar: (corpo: unknown) => chamar<{ data: { id: string; slug: string } }>(webinarsRoute.POST as Despachante, WB, { metodo: 'POST', corpo }),
  obter: (id: string) => chamar<{ data: WebinarStudio & { marcas: MarcaEscolha[] } }>(com(webinarRoute.GET, { id }), `${WB}/${encodeURIComponent(id)}`),
  editar: (id: string, corpo: unknown) => chamar<{ data: { id: string; status: string } }>(com(webinarRoute.PATCH, { id }), `${WB}/${encodeURIComponent(id)}`, { metodo: 'PATCH', corpo }),
};

/** Link de download do CSV (o navegador baixa com a própria sessão; a API confere leads:update e registra a exportação). */
export const linkExportacao = (id: string, patrocinador: boolean) => `${WB}/${encodeURIComponent(id)}/leads${patrocinador ? '?patrocinador=1' : ''}`;

/** datetime-local (horário de Brasília, sem horário de verão desde 2019) para ISO com fuso, e o caminho de volta. */
export const deLocalSP = (v: string): string | null => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00-03:00` : null);
export function paraLocalSP(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

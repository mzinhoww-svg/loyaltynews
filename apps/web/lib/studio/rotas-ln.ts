// LN 2027: chamadas do Studio às rotas de programas e marcas (em processo, com a sessão do usuário), no mesmo molde de rotas-api.ts.
import * as programasRoute from '@/app/api/studio/programas/route';
import * as programaRoute from '@/app/api/studio/programas/[id]/route';
import * as fontesRoute from '@/app/api/studio/programas/[id]/fontes/route';
import * as transicaoRoute from '@/app/api/studio/programas/[id]/transicao/route';
import * as mudancasRoute from '@/app/api/studio/programas/[id]/mudancas/route';
import * as mudancaRoute from '@/app/api/studio/programas/[id]/mudancas/[mudanca]/route';
import * as noticiasRoute from '@/app/api/studio/programas/[id]/noticias/route';
import * as marcasRoute from '@/app/api/studio/marcas/route';
import * as marcaRoute from '@/app/api/studio/marcas/[id]/route';
import * as logoRoute from '@/app/api/studio/marcas/[id]/logo/route';
import * as marcaTransicaoRoute from '@/app/api/studio/marcas/[id]/transicao/route';
import type { Bloco, ConteudoPrograma, ProgramaPublico, StatusEditorial, TipoPrograma } from '@/lib/ln/programas';
import { chamar, type Despachante } from './backend';

type Handler = (req: Request, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;
const com = (h: unknown, params: Record<string, string>): Despachante => (req) => (h as Handler)(req, { params: Promise.resolve(params) });

export interface ProgramaItem {
  id: string; slug: string; nome: string; tipo: TipoPrograma; status: StatusEditorial; noAr: boolean; exemplo: boolean; atualizadoEm: string; verificadoEm: string | null;
  responsavel: string | null; semFonte: Bloco[]; desatualizado: boolean; marca: { slug: string; nome: string; status: string; logo: string | null } | null;
}
export interface Indicadores { publicados: number; emRevisao: number; rascunhos: number; semFonte: number; desatualizados: number }
export interface FonteStudio { id: string; url: string; titulo: string; verificadoEm: string; observacao: string | null }
export interface ProgramaDetalhe {
  id: string; slug: string; status: StatusEditorial; exemplo: boolean; brandId: string | null; conteudo: ConteudoPrograma; fontes: Partial<Record<Bloco, FonteStudio[]>>;
  semFonte: Bloco[]; noAr: ProgramaPublico | null; atualizadoEm: string; verificadoEm: string | null;
  mudancas: { id: string; data: string; categoria: string; resumo: string; status: string; noticiaId: string | null; fonte: { url: string; titulo: string } | null }[];
  historico: { id: string; de: string; para: string; autor: string; comentario: string | null; diff: Record<string, { antes: unknown; depois: unknown }> | null; em: string }[];
  noticias: string[]; programas: { id: string; nome: string; slug: string }[]; marcas: { id: string; nome: string; slug: string; status: string; logo: string | null }[];
}
export interface MarcaItem {
  id: string; slug: string; nome: string; site: string | null; status: 'pendente' | 'aprovado' | 'retirado'; logo: string | null; logoNegativo: string | null; logoMono: string | null;
  origem: string | null; baixadoEm: string | null; regras: string | null; tamanhoMinimo: number | null; ondeProcurar: string | null; programas: number; atualizadoEm: string;
}

const PR = '/api/studio/programas';
const MA = '/api/studio/marcas';

export const apiLn = {
  programas: {
    listar: () => chamar<{ data: { itens: ProgramaItem[]; indicadores: Indicadores } }>(programasRoute.GET as Despachante, PR),
    criar: (corpo: unknown) => chamar<{ data: { id: string } }>(programasRoute.POST as Despachante, PR, { metodo: 'POST', corpo }),
    obter: (id: string) => chamar<{ data: ProgramaDetalhe }>(com(programaRoute.GET, { id }), `${PR}/${id}`),
    editar: (id: string, corpo: unknown) => chamar<{ data: { status: StatusEditorial; salvoEm: string } }>(com(programaRoute.PATCH, { id }), `${PR}/${id}`, { metodo: 'PATCH', corpo }),
    adicionarFonte: (id: string, corpo: unknown) => chamar(com(fontesRoute.POST, { id }), `${PR}/${id}/fontes`, { metodo: 'POST', corpo }),
    removerFonte: (id: string, fonte: string, bloco: string) => chamar(com(fontesRoute.DELETE, { id }), `${PR}/${id}/fontes`, { metodo: 'DELETE', query: { fonte, bloco } }),
    transitar: (id: string, corpo: unknown) => chamar(com(transicaoRoute.POST, { id }), `${PR}/${id}/transicao`, { metodo: 'POST', corpo }),
    criarMudanca: (id: string, corpo: unknown) => chamar<{ data: { status: string } }>(com(mudancasRoute.POST, { id }), `${PR}/${id}/mudancas`, { metodo: 'POST', corpo }),
    transitarMudanca: (id: string, mudanca: string, corpo: unknown) => chamar(com(mudancaRoute.POST, { id, mudanca }), `${PR}/${id}/mudancas/${mudanca}`, { metodo: 'POST', corpo }),
    definirNoticias: (id: string, corpo: unknown) => chamar(com(noticiasRoute.PUT, { id }), `${PR}/${id}/noticias`, { metodo: 'PUT', corpo }),
  },
  marcas: {
    listar: () => chamar<{ data: MarcaItem[] }>(marcasRoute.GET as Despachante, MA),
    criar: (corpo: unknown) => chamar<{ data: { id: string } }>(marcasRoute.POST as Despachante, MA, { metodo: 'POST', corpo }),
    editar: (id: string, corpo: unknown) => chamar(com(marcaRoute.PATCH, { id }), `${MA}/${id}`, { metodo: 'PATCH', corpo }),
    enviarLogo: (id: string, form: FormData) => chamar(com(logoRoute.POST, { id }), `${MA}/${id}/logo`, { metodo: 'POST', form }),
    transitar: (id: string, corpo: unknown) => chamar(com(marcaTransicaoRoute.POST, { id }), `${MA}/${id}/transicao`, { metodo: 'POST', corpo }),
  },
};

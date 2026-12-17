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
import * as promocoesRoute from '@/app/api/studio/promocoes/route';
import * as promocaoRoute from '@/app/api/studio/promocoes/[id]/route';
import * as promocaoTransicaoRoute from '@/app/api/studio/promocoes/[id]/transicao/route';
import * as promocaoPatrocinioRoute from '@/app/api/studio/promocoes/[id]/patrocinio/route';
import * as newsletterRoute from '@/app/api/studio/newsletter/route';
import * as edicaoRoute from '@/app/api/studio/newsletter/[id]/route';
import * as edicaoAcaoRoute from '@/app/api/studio/newsletter/[id]/acao/route';
import type { ItemPromocao } from '@/app/api/_lib/ln-campanhas';
import type { EdicaoApi } from '@/app/api/_lib/ln-newsletter';
import type { CampanhaPublica } from '@/lib/ln/campanhas';
import type { Previsao } from '@ln/intelligence';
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
  id: string; slug: string; status: StatusEditorial; exemplo: boolean; brandId: string | null; motorId: string | null; conteudo: ConteudoPrograma; fontes: Partial<Record<Bloco, FonteStudio[]>>;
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
const PM = '/api/studio/promocoes';
const NL = '/api/studio/newsletter';

export type { EdicaoApi };
export interface PainelNewsletter {
  edicoes: EdicaoApi[]; funil: { etapa: number; chegaram: number }[]; inscritos: { the_loyal: number; the_loyal_pro: number; alertas_campanhas: number };
  alertasHoje: { pessoas: number; campanhas: number }; retidos: Record<string, number>; proLigada: boolean;
}

export type { ItemPromocao };
export interface IndicadoresPromocoes { ativas: number; proximas: number; paraVerificar: number; encerradasNaSemana: number }
export interface PromocaoDetalhe {
  id: string; chave: string; rotulo: string; publica: CampanhaPublica | null; tipo: string; origem: string | null; destino: string | null; bonus: number | null;
  inicio: string; fim: string | null; link: string; confirmadaPeloPrograma: boolean; vistaEm: string; daRedacao: boolean;
  curadoria: {
    slug: string; estado: 'para_verificar' | 'verificada' | 'descartada'; verificadaEm: string | null; verificadaPor: string | null; condicoes: string | null;
    comoParticipar: string | null; segmentos: string[]; patrocinio: 'nao' | 'pendente' | 'aprovado'; patrocinadorId: string | null; observacao: string | null;
  } | null;
  mesmaChave: { id: string; inicio: string; fim: string | null; bonus: number | null; estado: string }[];
  previsao: Previsao | null;
  marcas: { id: string; nome: string; status: string }[];
}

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
  promocoes: {
    listar: () => chamar<{ data: { itens: ItemPromocao[]; indicadores: IndicadoresPromocoes } }>(promocoesRoute.GET as Despachante, PM),
    criar: (corpo: unknown) => chamar<{ data: { id: string } }>(promocoesRoute.POST as Despachante, PM, { metodo: 'POST', corpo }),
    obter: (id: string) => chamar<{ data: PromocaoDetalhe }>(com(promocaoRoute.GET, { id }), `${PM}/${id}`),
    editar: (id: string, corpo: unknown) => chamar(com(promocaoRoute.PATCH, { id }), `${PM}/${id}`, { metodo: 'PATCH', corpo }),
    transitar: (id: string, corpo: unknown) => chamar(com(promocaoTransicaoRoute.POST, { id }), `${PM}/${id}/transicao`, { metodo: 'POST', corpo }),
    patrocinio: (id: string, corpo: unknown) => chamar(com(promocaoPatrocinioRoute.POST, { id }), `${PM}/${id}/patrocinio`, { metodo: 'POST', corpo }),
  },
  newsletter: {
    painel: () => chamar<{ data: PainelNewsletter }>(newsletterRoute.GET as Despachante, NL),
    criar: (corpo: unknown) => chamar<{ data: { id: string } }>(newsletterRoute.POST as Despachante, NL, { metodo: 'POST', corpo }),
    obter: (id: string) => chamar<{ data: { edicao: EdicaoApi; previa: { html: string; texto: string; cabecalhos: Record<string, string> } } }>(com(edicaoRoute.GET, { id }), `${NL}/${id}`),
    editar: (id: string, corpo: unknown) => chamar(com(edicaoRoute.PATCH, { id }), `${NL}/${id}`, { metodo: 'PATCH', corpo }),
    acao: (id: string, corpo: unknown) => chamar(com(edicaoAcaoRoute.POST, { id }), `${NL}/${id}/acao`, { metodo: 'POST', corpo }),
  },
};

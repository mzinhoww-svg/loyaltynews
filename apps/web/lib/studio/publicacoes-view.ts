// Visão do módulo "Publicações" (L-14): filtros, rótulos e a linha do tempo do histórico. Sem importar a tela, para testar sozinho.
// Regra do Founder: nenhuma menção a modelo ou provedor; a origem automática aparece só como "Fábrica" (e só no Studio).
import type { ArticleStatus } from '@ln/contracts';

export type EstadoPublicacao = 'publicado' | 'corrigido' | 'despublicado';
export type OrigemPublicacao = 'fabrica' | 'manual';

export interface PublicacaoLinha {
  id: string;
  slug: string;
  titulo: string;
  editoria: string;
  status: EstadoPublicacao;
  versao: number;
  publicadoEm: string | null;
  fonte: { nome: string; url: string } | null;
  linkCanonico: string;
  origem: OrigemPublicacao;
}
export interface ReciboHistorico { id: string; versao: number; emitidoEm: string; aprovador: string; checagens: { tipo: string; resultado: string }[] }
export interface TransicaoHistorico { id: string; de: string; para: string; at: string; nota: string | null; ator: string }
export interface CorrecaoHistorico { id: string; kind: string; state: string; receivedAt: string; aceita: boolean | null; avisoPublicadoEm: string | null }
export interface PublicacaoHistorico { publicacao: PublicacaoLinha; recibos: ReciboHistorico[]; transicoes: TransicaoHistorico[]; correcoes: CorrecaoHistorico[] }

export const ESTADOS_PUBLICACAO: readonly EstadoPublicacao[] = ['publicado', 'corrigido', 'despublicado'];
export const ORIGENS: readonly OrigemPublicacao[] = ['fabrica', 'manual'];

export const ROTULO_ORIGEM: Record<OrigemPublicacao, string> = { fabrica: 'Fábrica', manual: 'Manual' };

const ROTULO_ESTADO: Record<string, string> = {
  rascunho: 'Rascunho', em_checagem: 'Em checagem', bloqueado: 'Bloqueado', aprovado: 'Aprovado', publicado: 'Publicado', despublicado: 'Despublicado', corrigido: 'Corrigido',
};
const ROTULO_CASO: Record<string, string> = { erratum: 'Errata', right_of_reply: 'Direito de resposta' };
const ROTULO_ESTADO_CASO: Record<string, string> = {
  received: 'recebido', evidence_preserved: 'evidência preservada', triaged: 'em triagem', accepted: 'aceito', rejected: 'negado', escalated_legal: 'no jurídico', notice_published: 'aviso publicado', social_reconciled: 'redes conferidas', closed: 'encerrado',
};

export const rotuloEstado = (s: string): string => ROTULO_ESTADO[s] ?? s;
/** Tipo e estado de um caso de correção em português, para a tela (valor desconhecido passa como veio). */
export const rotuloCaso = (kind: string): string => ROTULO_CASO[kind] ?? 'Caso de correção';
export const rotuloEstadoCaso = (state: string): string => ROTULO_ESTADO_CASO[state] ?? state;

/** Filtro da URL: só os valores conhecidos passam; o resto vira "todos". */
export const estadoDoFiltro = (v: string | undefined): EstadoPublicacao | undefined => (ESTADOS_PUBLICACAO as readonly string[]).includes(v ?? '') ? (v as EstadoPublicacao) : undefined;
export const origemDoFiltro = (v: string | undefined): OrigemPublicacao | undefined => (ORIGENS as readonly string[]).includes(v ?? '') ? (v as OrigemPublicacao) : undefined;

/** Página da URL (1, 2, ...) → offset da API, com 50 por página. */
export const POR_PAGINA = 50;
export function paginaDoFiltro(v: string | undefined): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}

/** Data e hora de São Paulo, legível (AAAA-MM-DD HH:MM). */
export function dataHora(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}`;
}

/** Link canônico que a tela pode abrir: só http(s) ou caminho do próprio portal. Despublicada continua mostrando o link, marcado como fora do ar. */
export function linkSeguro(link: string): string | null {
  if (/^\/noticia\/[^\s]+$/.test(link)) return link;
  try {
    const u = new URL(link);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export const podeDespublicar = (status: ArticleStatus | EstadoPublicacao): boolean => status === 'publicado' || status === 'corrigido';

export type EventoHistorico = { em: string; tipo: 'recibo' | 'transicao' | 'correcao'; titulo: string; detalhe: string; nota?: string };

/** Recibos, transições e casos de correção numa só linha do tempo, do mais antigo para o mais recente. */
export function linhaDoTempo(h: Pick<PublicacaoHistorico, 'recibos' | 'transicoes' | 'correcoes'>): EventoHistorico[] {
  const ev: EventoHistorico[] = [
    ...h.recibos.map((r): EventoHistorico => ({
      em: r.emitidoEm,
      tipo: 'recibo',
      titulo: `Recibo da versão ${r.versao}`,
      detalhe: [`emitido por ${r.aprovador}`, r.checagens.length ? `checagens: ${r.checagens.map((c) => `${c.tipo} ${c.resultado}`.trim()).join(', ')}` : ''].filter(Boolean).join('; '),
    })),
    ...h.transicoes.map((t): EventoHistorico => ({
      em: t.at,
      tipo: 'transicao',
      titulo: t.para === 'despublicado' ? 'Despublicação' : `${rotuloEstado(t.de)} → ${rotuloEstado(t.para)}`,
      detalhe: `por ${t.ator}`,
      ...(t.nota ? { nota: t.nota } : {}),
    })),
    ...h.correcoes.map((c): EventoHistorico => ({
      em: c.receivedAt,
      tipo: 'correcao',
      titulo: `${ROTULO_CASO[c.kind] ?? 'Caso de correção'} (${ROTULO_ESTADO_CASO[c.state] ?? c.state})`,
      detalhe: [c.aceita === true ? 'aceito' : c.aceita === false ? 'negado' : 'sem decisão', c.avisoPublicadoEm ? `aviso publicado em ${dataHora(c.avisoPublicadoEm)}` : ''].filter(Boolean).join('; '),
    })),
  ];
  const ordem: Record<EventoHistorico['tipo'], number> = { correcao: 0, recibo: 1, transicao: 2 };
  return ev.sort((a, b) => a.em.localeCompare(b.em) || ordem[a.tipo] - ordem[b.tipo]);
}

/** Resumo do topo da lista: quantas da página vieram da Fábrica e quantas foram despublicadas. */
export function resumoDaPagina(itens: readonly PublicacaoLinha[]): { total: number; fabrica: number; manual: number; despublicadas: number } {
  return {
    total: itens.length,
    fabrica: itens.filter((i) => i.origem === 'fabrica').length,
    manual: itens.filter((i) => i.origem === 'manual').length,
    despublicadas: itens.filter((i) => i.status === 'despublicado').length,
  };
}

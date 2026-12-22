// Leitura das campanhas públicas pelo portal: chama a rota pública no próprio processo (mesmo contrato de /api/publico/campanhas).
// Falha ou rota desligada = null; a página decide entre 404 e estado vazio.
import { cache } from 'react';
import { diaSP } from './dia-sp';
import type { CampanhasPublicas, VereditoPublico } from '@/app/api/_lib/campanhas-publicas';
import * as lista from '@/app/api/publico/campanhas/route';
import * as par from '@/app/api/publico/campanhas/[par]/route';
import * as milheiro from '@/app/api/publico/milheiro/route';
import * as cartoes from '@/app/api/publico/cartoes/route';

/**
 * Só para revisar telas (propostas do Market Data): com LN_DADOS_PUBLICOS_URL (ex.: https://www.loyaltynews.com.br) e fora de produção,
 * lê as mesmas rotas públicas do site no ar, por GET, sem sessão. Nunca escreve. Em produção a variável é ignorada.
 */
async function remoto<T>(caminho: string): Promise<T | null | undefined> {
  const base = process.env.LN_DADOS_PUBLICOS_URL;
  if (!base || process.env.APP_ENV === 'production') return undefined;
  try {
    const r = await fetch(base.replace(/\/$/, '') + caminho, { cache: 'no-store', headers: { accept: 'application/json' } });
    return r.ok ? ((await r.json()) as { data: T }).data : null;
  } catch { return null; }
}

export interface CampanhaDoPar {
  vistaEm: string; bonus: number | null; ate: string | null; situacao: 'vigente' | 'vigente_estimada' | 'encerrada'; nota: number | null;
  todosOsParceiros: boolean; relampago: boolean; confirmadaPeloPrograma: boolean; link: string;
}

/** Uma leitura por requisição (metadados e página compartilham). */
export const lerCampanhas = cache(async (): Promise<CampanhasPublicas | null> => {
  const r0 = await remoto<CampanhasPublicas>('/api/publico/campanhas');
  if (r0 !== undefined) return r0;
  try {
    const r = await lista.GET(new Request('http://127.0.0.1/api/publico/campanhas'));
    return r.ok ? ((await r.json()) as { data: CampanhasPublicas }).data : null;
  } catch { return null; }
});

export interface ParDetalhe {
  chave: string; slug: string | null; rotulo: string; campanhas: CampanhaDoPar[];
  /** Campanhas da própria origem. Ausente em resposta antiga. */
  proprias?: number;
  resumo: { campanhas12m: number; media12m: number | null; maximo12m: number | null; minimo12m: number | null; intervaloDias: number | null; diasDesdeUltima: number | null; proximoBonus30d: 'baixa' | 'media' | 'alta' | null; veredito: VereditoPublico; vigenteAte: string | null;
    /** Todo o histórico do par (desde jan/2022). Ausente em resposta antiga. */
    campanhasTotal?: number; mediaTotal?: number | null; maximoTotal?: number | null; desde?: string | null } | null;
}

/** Uma leitura por requisição (metadados e página compartilham). */
export const lerPar = cache(async (chave: string): Promise<ParDetalhe | null> => {
  const r0 = await remoto<ParDetalhe>(`/api/publico/campanhas/${encodeURIComponent(chave)}`);
  if (r0 !== undefined) return r0;
  try {
    const r = await par.GET(new Request(`http://127.0.0.1/api/publico/campanhas/${encodeURIComponent(chave)}`), { params: Promise.resolve({ par: chave }) });
    return r.ok ? ((await r.json()) as { data: ParDetalhe }).data : null;
  } catch { return null; }
});

export const FAIXA_PUBLICA = { baixa: 'baixa', media: 'média', alta: 'alta' } as const;
export const POSICAO_PUBLICA = { acima: 'acima da média do par', na_media: 'na média do par', abaixo: 'abaixo da média do par' } as const;
export const bonusTxt = (v: number | null) => (v === null ? 'não informado' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
export const diaTxt = (iso: string) => diaSP(iso).split('-').reverse().join('/');

export interface MilheiroPublico {
  semana: string; atualizadoEm: string;
  programas: Array<{ programa: string; mediana7d: number | null; mediana30d: number | null; minimo30d: number | null; maximo30d: number | null; citacoes30d: number; semanas: Array<number | null>; tendencia: string | null }>;
}

export async function lerMilheiro(): Promise<MilheiroPublico | null> {
  const r0 = await remoto<MilheiroPublico>('/api/publico/milheiro');
  if (r0 !== undefined) return r0;
  try {
    const r = await milheiro.GET(new Request('http://127.0.0.1/api/publico/milheiro'));
    return r.ok ? ((await r.json()) as { data: MilheiroPublico }).data : null;
  } catch { return null; }
}

export const brlTxt = (v: number | null) => (v === null ? '—' : `R$ ${v.toFixed(2).replace('.', ',')}`);

export interface CartoesPublicos {
  atualizadoEm: string;
  cartoes: Array<{ posicao: number; emissor: string; cartao: string; programa: string; pontosPorDolar: number; anuidade: number | null; rendaMinima: number | null; destaques: string | null; conferidoEm: string; link: string }>;
}

export async function lerCartoes(): Promise<CartoesPublicos | null> {
  const r0 = await remoto<CartoesPublicos>('/api/publico/cartoes');
  if (r0 !== undefined) return r0;
  try {
    const r = await cartoes.GET(new Request('http://127.0.0.1/api/publico/cartoes'));
    return r.ok ? ((await r.json()) as { data: CartoesPublicos }).data : null;
  } catch { return null; }
}

export const reaisTxt = (v: number | null) => (v === null ? '—' : `R$ ${v.toLocaleString('pt-BR')}`);

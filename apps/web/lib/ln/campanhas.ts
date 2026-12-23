// LN 2027, Fase 2: regras puras de /campanhas e do módulo "Promoções dos programas" (sem banco).
// As campanhas vêm do motor do Intelligence (loyalty_campaigns, a mesma base de /indicadores); a redação confere, descarta leitura
// errada e acrescenta condições, link de participação, segmentos e patrocínio. Status e previsão são sempre calculados.
import { diaSP, statusCampanha, type Previsao, type StatusCampanha } from '@ln/intelligence';

export { TIPOS_CAMPANHA, ROTULO_TIPO, type TipoCampanha } from './tipos-campanha';
import { TIPOS_CAMPANHA, ROTULO_TIPO, type TipoCampanha } from './tipos-campanha';
export const ESTADOS_CURADORIA = ['para_verificar', 'verificada', 'descartada'] as const;
export type EstadoCuradoria = (typeof ESTADOS_CURADORIA)[number];
export const ROTULO_ESTADO: Record<EstadoCuradoria, string> = { para_verificar: 'Para verificar', verificada: 'Verificada', descartada: 'Descartada' };
export const ROTULO_STATUS: Record<StatusCampanha, string> = { ativa: 'Ativa', proxima: 'Próxima', encerrada: 'Encerrada' };

export const ABAS_PUBLICAS = ['ativas', 'proximas', 'historico'] as const;
export type AbaPublica = (typeof ABAS_PUBLICAS)[number];
export const ROTULO_ABA: Record<AbaPublica, string> = { ativas: 'Ativas agora', proximas: 'Próximas', historico: 'Histórico' };

/** Campanha como sai do banco (motor + curadoria), antes de virar dado público. */
export interface CampanhaBase {
  id: string;
  chave: string;
  tipo: string;
  origem: string | null;
  destino: string | null;
  bonus: number | null;
  todosOsParceiros: boolean;
  relampago: boolean;
  /** Início: validFrom quando a fonte deu a data; senão, quando o motor viu pela primeira vez. */
  inicio: string;
  fim: string | null;
  encerradaNaFonte: boolean;
  confirmadaPeloPrograma: boolean;
  rotulo: string;
  link: string;
  vistaEm: string;
  curadoria: {
    slug: string; estado: EstadoCuradoria; verificadaEm: string | null; condicoes: string | null; comoParticipar: string | null; segmentos: string[];
    patrocinio: 'nao' | 'pendente' | 'aprovado'; patrocinador: { nome: string; slug: string } | null;
  } | null;
}

export interface CampanhaPublica {
  slug: string;
  chave: string;
  tipo: TipoCampanha;
  tipoRotulo: string;
  titulo: string;
  origem: { id: string; nome: string; slug: string | null } | null;
  destino: { id: string; nome: string; slug: string | null } | null;
  bonus: number | null;
  todosOsParceiros: boolean;
  relampago: boolean;
  inicio: string;
  fim: string | null;
  status: StatusCampanha;
  /** Dias até o fim (ativa) ou até o início (próxima), no fuso de São Paulo. */
  prazoDias: number | null;
  fonte: { url: string; confirmadaPeloPrograma: boolean };
  verificadaEm: string | null;
  vistaEm: string;
  condicoes: string | null;
  comoParticipar: string | null;
  segmentos: string[];
  patrocinador: { nome: string; slug: string } | null;
}

/** Endereço estável: origem-destino-tipo-AAAA-MM-DD do início (sem acento, minúsculo). */
export function slugCampanha(c: Pick<CampanhaBase, 'tipo' | 'origem' | 'destino' | 'inicio'>): string {
  const tipo: Record<string, string> = { transfer_bonus: 'transferencia', points_purchase: 'compra', club: 'clube', award_sale: 'resgate', accrual: 'acumulo' };
  const partes = [c.origem && c.origem !== '*' && c.origem !== '?' ? c.origem : c.origem === '*' ? 'todos' : null, c.destino && c.destino !== '?' ? c.destino : null, tipo[c.tipo] ?? 'campanha', diaSP(c.inicio)];
  return partes.filter(Boolean).join('-').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 120);
}

/** Conta no site e na previsão: tipo conhecido e não descartada pela redação. */
export const contaNoSite = (c: CampanhaBase) => (TIPOS_CAMPANHA as readonly string[]).includes(c.tipo) && c.curadoria?.estado !== 'descartada';

const dias = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export function statusDe(c: Pick<CampanhaBase, 'inicio' | 'fim' | 'encerradaNaFonte'>, agora: Date | string): StatusCampanha {
  return statusCampanha({ inicio: c.inicio, fim: c.fim, encerrada: c.encerradaNaFonte }, agora);
}

export function paraPublica(
  c: CampanhaBase, agora: Date | string,
  nomes: (id: string) => { nome: string; slug: string | null },
): CampanhaPublica {
  const status = statusDe(c, agora);
  const hoje = diaSP(agora);
  const prazoDias = status === 'ativa' && c.fim ? dias(hoje, diaSP(c.fim)) : status === 'proxima' ? dias(hoje, diaSP(c.inicio)) : null;
  const prog = (id: string | null) => (id && id !== '?' && id !== '*' ? { id, ...nomes(id) } : null);
  const origem = prog(c.origem); const destino = prog(c.destino);
  const tipo = c.tipo as TipoCampanha;
  // o número lido é sempre o máximo da campanha (varia por clube e cartão): "até", como na fonte
  const bonus = c.bonus !== null ? ` com até ${c.bonus}% de bônus` : '';
  const titulo = tipo === 'transfer_bonus' && destino
    ? `${origem?.nome ?? (c.origem === '*' ? 'Parceiros' : 'Pontos')} para ${destino.nome}${bonus}`
    : `${ROTULO_TIPO[tipo]}${destino ? ` ${destino.nome}` : origem ? ` ${origem.nome}` : ''}${bonus}`;
  return {
    slug: c.curadoria?.slug ?? slugCampanha(c), chave: c.chave, tipo, tipoRotulo: ROTULO_TIPO[tipo], titulo, origem, destino, bonus: c.bonus,
    todosOsParceiros: c.todosOsParceiros, relampago: c.relampago, inicio: c.inicio, fim: c.fim, status, prazoDias,
    fonte: { url: c.link, confirmadaPeloPrograma: c.confirmadaPeloPrograma }, verificadaEm: c.curadoria?.verificadaEm ?? null, vistaEm: c.vistaEm,
    condicoes: c.curadoria?.condicoes ?? null, comoParticipar: c.curadoria?.comoParticipar ?? null, segmentos: c.curadoria?.segmentos ?? [],
    patrocinador: c.curadoria?.patrocinio === 'aprovado' ? c.curadoria.patrocinador : null,
  };
}

/** Aba de uma campanha pelo status calculado: muda sozinha com a data. */
export const abaDe = (s: StatusCampanha): AbaPublica => (s === 'ativa' ? 'ativas' : s === 'proxima' ? 'proximas' : 'historico');

/** Ordem de cada aba: ativas pelo fim mais próximo (sem fim por último), próximas pelo início, histórico do mais recente ao mais antigo. */
export function ordenar(aba: AbaPublica, lista: CampanhaPublica[]): CampanhaPublica[] {
  const fim = (c: CampanhaPublica) => (c.fim ? Date.parse(c.fim) : Number.POSITIVE_INFINITY);
  const s = [...lista];
  if (aba === 'ativas') return s.sort((a, b) => fim(a) - fim(b) || a.titulo.localeCompare(b.titulo));
  if (aba === 'proximas') return s.sort((a, b) => a.inicio.localeCompare(b.inicio));
  return s.sort((a, b) => b.inicio.localeCompare(a.inicio));
}

export interface FiltrosCampanhas { aba: AbaPublica; programa: string | null; tipo: TipoCampanha | null; segmento: string | null; vista: 'lista' | 'mes'; mes: string | null }

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Lê os filtros da URL; valor desconhecido vira "sem filtro" (nunca erro). */
export function lerFiltros(sp: Record<string, string | string[] | undefined>): FiltrosCampanhas {
  const aba = um(sp.aba); const tipo = um(sp.tipo); const programa = um(sp.programa).toLowerCase(); const segmento = um(sp.segmento).trim();
  const mes = um(sp.mes);
  return {
    aba: (ABAS_PUBLICAS as readonly string[]).includes(aba) ? (aba as AbaPublica) : 'ativas',
    tipo: (TIPOS_CAMPANHA as readonly string[]).includes(tipo) ? (tipo as TipoCampanha) : null,
    programa: /^[a-z0-9]{2,30}$/.test(programa) ? programa : null,
    segmento: segmento && segmento.length <= 40 ? segmento : null,
    vista: um(sp.vista) === 'mes' ? 'mes' : 'lista',
    mes: /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : null,
  };
}

export function filtrar(lista: CampanhaPublica[], f: Pick<FiltrosCampanhas, 'programa' | 'tipo' | 'segmento'>): CampanhaPublica[] {
  return lista.filter((c) => (!f.tipo || c.tipo === f.tipo)
    && (!f.programa || c.origem?.id === f.programa || c.destino?.id === f.programa)
    && (!f.segmento || c.segmentos.includes(f.segmento)));
}

/** Endereço de /campanhas com os filtros (só os preenchidos, em ordem fixa). */
export function hrefCampanhas(f: Partial<FiltrosCampanhas>): string {
  const q = new URLSearchParams();
  if (f.aba && f.aba !== 'ativas') q.set('aba', f.aba);
  if (f.programa) q.set('programa', f.programa);
  if (f.tipo) q.set('tipo', f.tipo);
  if (f.segmento) q.set('segmento', f.segmento);
  if (f.vista === 'mes') q.set('vista', 'mes');
  if (f.mes) q.set('mes', f.mes);
  const s = q.toString();
  return s ? `/campanhas?${s}` : '/campanhas';
}

/** Grade do mês (semanas de domingo a sábado) com as campanhas que tocam cada dia, no fuso de São Paulo. */
export function gradeDoMes(mes: string, lista: CampanhaPublica[], agora: Date | string): { dia: string | null; hoje: boolean; campanhas: CampanhaPublica[] }[][] {
  const [y, m] = mes.split('-').map(Number) as [number, number];
  const primeiro = new Date(Date.UTC(y, m - 1, 1));
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const hoje = diaSP(agora);
  const celulas: { dia: string | null; hoje: boolean; campanhas: CampanhaPublica[] }[] = [];
  for (let i = 0; i < primeiro.getUTCDay(); i++) celulas.push({ dia: null, hoje: false, campanhas: [] });
  for (let d = 1; d <= total; d++) {
    const dia = `${mes}-${String(d).padStart(2, '0')}`;
    const no = lista.filter((c) => diaSP(c.inicio) <= dia && (c.fim ? diaSP(c.fim) >= dia : c.status !== 'encerrada' ? dia <= hoje : diaSP(c.inicio) === dia));
    celulas.push({ dia, hoje: dia === hoje, campanhas: no });
  }
  while (celulas.length % 7) celulas.push({ dia: null, hoje: false, campanhas: [] });
  const semanas = [];
  for (let i = 0; i < celulas.length; i += 7) semanas.push(celulas.slice(i, i + 7));
  return semanas;
}

/** Barra de uma campanha numa semana da grade: colunas de 0 a 6 e faixa (linha) dentro da semana. */
export interface BarraSemana {
  campanha: CampanhaPublica;
  de: number;
  ate: number;
  faixa: number;
  /** A campanha vem da semana anterior / segue na próxima (borda reta na barra). */
  continuaAntes: boolean;
  continuaDepois: boolean;
}

/**
 * Barras contínuas de uma semana (estilo agenda com eventos de vários dias): cada campanha ocupa os dias em que está no ar, numa faixa
 * fixa da semana. Ativas primeiro, depois as que começam antes e as mais longas. Até `maxFaixas` faixas; o resto vira "+n" por dia.
 */
export function barrasDaSemana(
  semana: { dia: string | null; campanhas: CampanhaPublica[] }[],
  maxFaixas = 4,
): { barras: BarraSemana[]; ocultas: number[]; faixas: number } {
  const pos = new Map<string, { c: CampanhaPublica; de: number; ate: number }>();
  semana.forEach((cel, i) => {
    for (const c of cel.campanhas) {
      const p = pos.get(c.slug);
      if (p) p.ate = i; else pos.set(c.slug, { c, de: i, ate: i });
    }
  });
  const peso = (s: CampanhaPublica['status']) => (s === 'ativa' ? 0 : s === 'proxima' ? 1 : 2);
  const ordem = [...pos.values()].sort((a, b) => peso(a.c.status) - peso(b.c.status) || a.de - b.de || (b.ate - b.de) - (a.ate - a.de) || a.c.titulo.localeCompare(b.c.titulo));
  const ocupado: boolean[][] = [];
  const barras: BarraSemana[] = [];
  for (const p of ordem) {
    let f = 0;
    while (f < maxFaixas && ocupado[f]?.slice(p.de, p.ate + 1).some(Boolean)) f++;
    if (f >= maxFaixas) continue;
    ocupado[f] ??= Array(7).fill(false);
    for (let i = p.de; i <= p.ate; i++) ocupado[f]![i] = true;
    const antes = p.de > 0 ? false : diaSP(p.c.inicio) < (semana[0]?.dia ?? '');
    const ultimo = semana[6]?.dia;
    const depois = p.ate < 6 ? false : Boolean(ultimo) && semana[p.ate]!.dia !== null && (p.c.fim ? diaSP(p.c.fim) > ultimo! : p.c.status !== 'encerrada');
    barras.push({ campanha: p.c, de: p.de, ate: p.ate, faixa: f, continuaAntes: antes, continuaDepois: depois });
  }
  const mostradas = new Set(barras.map((b) => b.campanha.slug));
  const ocultas = semana.map((cel) => cel.campanhas.filter((c) => !mostradas.has(c.slug)).length);
  return { barras, ocultas, faixas: ocupado.length };
}

/** Previsão pronta para a tela pública: só a faixa, nunca o número. */
export interface PrevisaoPublica {
  existe: boolean;
  atrasada: boolean;
  janela: { inicio: string; fim: string } | null;
  n: number;
  desde: string | null;
  ultima: string | null;
  diasDesdeUltima: number | null;
  mediana: number | null;
  medidor: number | null;
  faixa: Previsao['faixa'];
  versao: string;
}
export const previsaoPublica = (p: Previsao): PrevisaoPublica => ({
  existe: p.existe, atrasada: p.atrasada, janela: p.janela, n: p.n, desde: p.desde, ultima: p.ultima, diasDesdeUltima: p.diasDesdeUltima,
  mediana: p.mediana === null ? null : Math.max(1, Math.round(p.mediana)), medidor: p.medidor, faixa: p.faixa, versao: p.versao,
});

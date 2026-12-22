// LN 2027, Fase 2 (DP-139): API de /campanhas e do módulo "Promoções dos programas".
// As campanhas são as do motor do Intelligence (loyalty_campaigns, a mesma base de /indicadores). A redação acrescenta a curadoria
// (ln_campaign_curation): conferência, descarte de leitura errada, condições, link de participação, segmentos e patrocínio.
// A previsão sai do cálculo único (previsao-v2, @ln/intelligence). Público: flag lnCampanhas desligada = 404.
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { can, type Db } from '@ln/auth';
import { schema } from '@ln/db';
import { chaveTodosOsParceiros, diaSP, previsao, programById, programName, statusCampanha, type CampanhaParaPrevisao, type StoredCampaign } from '@ln/intelligence';
import { historicoParaProdutos } from '@/lib/ln/campanhas-pro';
import { comCache, esquecerCache } from '@/lib/cache-leitura';
import {
  ABAS_PUBLICAS, ESTADOS_CURADORIA, TIPOS_CAMPANHA, abaDe, contaNoSite, ordenar, paraPublica, previsaoPublica, slugCampanha,
  type AbaPublica, type CampanhaBase, type CampanhaPublica, type EstadoCuradoria, type PrevisaoPublica, type TipoCampanha,
} from '@/lib/ln/campanhas';
import { HttpError, json, newId, readBody, type RouteCtx, type RouteFn } from './http';
import { enfileirarAlertasDaCampanha } from './ln-alertas';

const LC = schema.loyaltyCampaigns;
const CU = schema.lnCampaignCuration;
const M = schema.lnBrands;
const P = schema.lnPrograms;

const Https = z.string().trim().url().max(500).refine((v) => v.startsWith('https://') && !/^https:\/\/[^/]*@/.test(v), 'só https, sem credencial');
const TextoOpc = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => (v ? v : null));
const Programa = z.string().trim().toLowerCase().regex(/^[a-z0-9]{2,30}$/);

export function campanhasAtivo(c: RouteCtx): boolean {
  return c.deps.flags.lnCampanhas === true;
}

type Linha = { c: typeof LC.$inferSelect; u: typeof CU.$inferSelect | null; m: { nome: string; slug: string } | null };

const paraBase = ({ c, u, m }: Linha): CampanhaBase => ({
  id: c.id, chave: c.pairKey, tipo: c.kind, origem: c.origin, destino: c.destination, bonus: c.bonusPct, todosOsParceiros: c.allPartners, relampago: c.flash,
  inicio: (c.validFrom ?? c.firstSeenAt).toISOString(), fim: c.validTo?.toISOString() ?? null, encerradaNaFonte: c.status === 'encerrada',
  confirmadaPeloPrograma: c.officialConfirmed, rotulo: c.label, link: c.firstUrl, vistaEm: c.firstSeenAt.toISOString(),
  curadoria: u ? {
    slug: u.slug, estado: u.state as EstadoCuradoria, verificadaEm: u.verifiedAt?.toISOString() ?? null, condicoes: u.conditions, comoParticipar: u.howToUrl,
    segmentos: u.segments, patrocinio: u.sponsorStatus as 'nao' | 'pendente' | 'aprovado', patrocinador: m,
  } : null,
});

async function carregarBase(db: Db, ids?: string[]): Promise<CampanhaBase[]> {
  const q = db.select({ c: LC, u: CU, mNome: M.officialName, mSlug: M.slug }).from(LC)
    .leftJoin(CU, eq(CU.campaignId, LC.id)).leftJoin(M, eq(M.id, CU.sponsorBrandId));
  const rows = ids ? await q.where(inArray(LC.id, ids)) : await q;
  return rows.map((r) => paraBase({ c: r.c, u: r.u, m: r.mNome && r.mSlug ? { nome: r.mNome, slug: r.mSlug } : null }));
}

/** Nome do programa (do motor) e o endereço da página dele em /programas, quando houver programa publicado ligado. */
async function nomesDeProgramas(db: Db): Promise<(id: string) => { nome: string; slug: string | null }> {
  const ligados = await db.select({ motor: P.motorProgramId, slug: P.slug }).from(P).where(and(isNotNull(P.motorProgramId), isNotNull(P.published), eq(P.example, false)));
  const mapa = new Map(ligados.map((l) => [l.motor!, l.slug]));
  return (id) => ({ nome: programById(id) ? programName(id) : id, slug: mapa.get(id) ?? null });
}

const paraPrevisao = (b: CampanhaBase): CampanhaParaPrevisao => ({ id: b.id, inicio: b.inicio, fim: b.fim, encerrada: b.encerradaNaFonte, conta: contaNoSite(b) });

/**
 * Previsão de uma chave (origem + destino + tipo) pelo cálculo único, com a MESMA base de /indicadores: motor + histórico curado
 * (a do motor vence com início a até 4 dias) e, numa transferência de uma origem, as campanhas "todos os parceiros" do destino.
 * Antes só entravam as do motor, e as duas páginas mostravam intervalos diferentes para o mesmo par (auditoria de 21/12, PR 251).
 */
export function previsaoDaChave(todas: CampanhaBase[], chave: string, agora: Date, historico: readonly StoredCampaign[] = []) {
  const perto = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= 4 * 86_400_000;
  const daChave = (k: string) => {
    const motor = todas.filter((b) => b.chave === k);
    const extra = historico.filter((h) => h.pairKey === k && !motor.some((b) => perto(b.vistaEm, h.firstSeenAt)));
    return [...motor.map((b) => ({ quando: b.vistaEm, p: paraPrevisao(b) })), ...extra.map((h) => ({ quando: h.firstSeenAt, p: { id: h.id, inicio: h.firstSeenAt, fim: h.validTo, encerrada: h.status === 'encerrada', conta: true } }))];
  };
  const proprias = daChave(chave);
  const chaveTodos = chaveTodosOsParceiros(chave);
  const todos = chaveTodos ? daChave(chaveTodos).filter((x) => !proprias.some((y) => perto(x.quando, y.quando))) : [];
  return previsao([...proprias, ...todos].map((x) => x.p), agora);
}

// ---------------------------------------------------------------- público

export interface ListaCampanhas {
  atualizadoEm: string;
  campanhas: CampanhaPublica[];
  contagens: Record<AbaPublica, number>;
  opcoes: { programas: { id: string; nome: string }[]; tipos: TipoCampanha[]; segmentos: string[] };
}

/**
 * Base crua lida do banco e o que se calcula dela num dia de São Paulo (status, prazo e previsão só mudam com o dia).
 * O cache de leitura guarda a base, nunca a página pronta: na virada do dia o cálculo é refeito, mesmo com o banco fora do ar.
 */
interface BasePublica {
  lidaEm: Date; base: CampanhaBase[]; nomes: (id: string) => { nome: string; slug: string | null };
  calculo?: { dia: string; validas: CampanhaBase[]; publicas: CampanhaPublica[]; previsoes: Map<string, PrevisaoPublica>; lista?: ListaCampanhas };
}

async function lerBase(db: Db, agora: Date): Promise<BasePublica> {
  const [base, nomes] = await Promise.all([carregarBase(db), nomesDeProgramas(db)]);
  return { lidaEm: agora, base, nomes };
}

/** Uma chave só para a lista, os detalhes e os blocos de programa: a tabela é lida uma vez para todos. */
const lerBaseGuardada = async (db: Db, agora: Date): Promise<BasePublica> => (await comCache('campanhas:base', () => lerBase(db, agora)))!;

function calcular(b: BasePublica, agora: Date) {
  const dia = diaSP(agora);
  if (b.calculo?.dia !== dia) {
    const validas = b.base.filter(contaNoSite);
    b.calculo = { dia, validas, publicas: validas.map((x) => paraPublica(x, agora, b.nomes)), previsoes: new Map() };
  }
  return b.calculo;
}

function previsaoGuardada(b: BasePublica, chave: string, agora: Date, historico: readonly StoredCampaign[]): PrevisaoPublica {
  const { previsoes } = calcular(b, agora);
  const pronta = previsoes.get(chave) ?? previsaoPublica(previsaoDaChave(b.base, chave, agora, historico));
  previsoes.set(chave, pronta);
  return pronta;
}

/** Leitura direta, sem cache (newsletter). */
export async function lerCampanhasPublicas(db: Db, agora: Date): Promise<ListaCampanhas> {
  return montarLista(await lerBase(db, agora), agora);
}

/** Lista do site, com cache de leitura. O objeto é compartilhado entre visitantes: não altere. */
export async function lerCampanhasDoSite(db: Db, agora: Date): Promise<ListaCampanhas> {
  const b = await lerBaseGuardada(db, agora);
  return (calcular(b, agora).lista ??= montarLista(b, agora));
}

function montarLista(b: BasePublica, agora: Date): ListaCampanhas {
  const campanhas = calcular(b, agora).publicas;
  const contagens = Object.fromEntries(ABAS_PUBLICAS.map((a) => [a, campanhas.filter((c) => abaDe(c.status) === a).length])) as Record<AbaPublica, number>;
  const progs = new Map<string, string>();
  for (const c of campanhas) for (const p of [c.origem, c.destino]) if (p) progs.set(p.id, p.nome);
  return {
    atualizadoEm: b.lidaEm.toISOString(),
    campanhas,
    contagens,
    opcoes: {
      programas: [...progs].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      tipos: TIPOS_CAMPANHA.filter((t) => campanhas.some((c) => c.tipo === t)),
      segmentos: [...new Set(campanhas.flatMap((c) => c.segmentos))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    },
  };
}

export interface DetalheCampanha {
  campanha: CampanhaPublica;
  /** Outras campanhas da mesma chave (origem + destino + tipo), da mais recente para a mais antiga. */
  historico: CampanhaPublica[];
  previsao: PrevisaoPublica;
  /** Contexto desde jan/2022 (motor + histórico curado), da mesma combinação. Ausente em resposta antiga. */
  contexto?: ContextoCampanha | null;
}

export interface ContextoCampanha {
  total: number; desde: string; n12m: number; media12m: number | null; mediaTotal: number | null; maiorTotal: number | null;
  /** Bônus desta campanha diante da média de 12 meses (±5%). */
  posicao: 'acima' | 'na_media' | 'abaixo' | null;
  /** Campanhas anteriores desta combinação, da mais recente, até 12. */
  anteriores: Array<{ inicio: string; fim: string | null; bonus: number | null; todosOsParceiros: boolean; link: string }>;
}

const DIA = 86_400_000;
type Ponto = { inicio: string; fim: string | null; bonus: number | null; todosOsParceiros: boolean; link: string };
const media = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/**
 * Contexto de uma combinação desde jan/2022: campanhas do motor somadas ao histórico curado (a do motor vence com início a até 4 dias),
 * e, numa transferência de uma origem, as campanhas "todos os parceiros" do destino. Puro, para teste.
 */
export function contextoDaCombinacao(alvo: Pick<CampanhaBase, 'id' | 'chave' | 'inicio' | 'bonus'>, motor: CampanhaBase[], historico: readonly StoredCampaign[], agora: Date): ContextoCampanha | null {
  const todos = chaveTodosOsParceiros(alvo.chave);
  const chaves = new Set([alvo.chave, ...(todos ? [todos] : [])]);
  const pontos: Ponto[] = [];
  const junto = (p: Ponto) => { const t = Date.parse(p.inicio); return pontos.some((x) => Math.abs(Date.parse(x.inicio) - t) <= 4 * DIA); };
  // primeiro os da própria chave (motor, depois histórico), depois os "todos os parceiros"
  for (const k of [alvo.chave, ...(todos ? [todos] : [])]) {
    for (const b of motor) if (b.chave === k) { const p = { inicio: b.inicio, fim: b.fim, bonus: b.bonus, todosOsParceiros: b.todosOsParceiros, link: b.link }; if (!junto(p)) pontos.push(p); }
    for (const h of historico) if (h.pairKey === k) { const p = { inicio: h.firstSeenAt, fim: h.validTo, bonus: h.bonusPct, todosOsParceiros: h.allPartners, link: h.firstUrl }; if (!junto(p)) pontos.push(p); }
  }
  if (!chaves.size || !pontos.length) return null;
  pontos.sort((a, b) => b.inicio.localeCompare(a.inicio));
  const t = agora.getTime();
  const bs = (xs: Ponto[]) => xs.map((x) => x.bonus).filter((v): v is number => v !== null);
  const ano = pontos.filter((p) => t - Date.parse(p.inicio) <= 365 * DIA);
  const m12 = media(bs(ano));
  const tAlvo = Date.parse(alvo.inicio);
  const anteriores = pontos.filter((p) => Date.parse(p.inicio) < tAlvo - 4 * DIA).slice(0, 12);
  return {
    total: pontos.length, desde: pontos.at(-1)!.inicio, n12m: ano.length, media12m: m12, mediaTotal: media(bs(pontos)),
    maiorTotal: bs(pontos).length ? Math.max(...bs(pontos)) : null,
    posicao: alvo.bonus === null || m12 === null ? null : alvo.bonus > m12 * 1.05 ? 'acima' : alvo.bonus < m12 * 0.95 ? 'abaixo' : 'na_media',
    anteriores,
  };
}

export async function lerCampanhaPublica(db: Db, slug: string, agora: Date): Promise<DetalheCampanha | null> {
  const b = await lerBaseGuardada(db, agora);
  const { validas, publicas } = calcular(b, agora);
  const i = publicas.findIndex((c) => c.slug === slug); // `publicas` segue a ordem de `validas`
  const alvo = validas[i];
  if (!alvo) return null;
  const historico = await historicoParaProdutos(agora);
  return {
    campanha: publicas[i]!,
    historico: ordenar('historico', publicas.filter((c, n) => c.chave === alvo.chave && n !== i)),
    previsao: previsaoGuardada(b, alvo.chave, agora, historico),
    contexto: contextoDaCombinacao(alvo, validas, historico, agora),
  };
}

export interface ResumoDoPrograma {
  ativas: CampanhaPublica[];
  previsoes: { chave: string; titulo: string; previsao: PrevisaoPublica }[];
}

/** Bloco "Campanhas ativas" e previsões compactas da página de um programa (id do motor). */
export async function lerCampanhasDoPrograma(db: Db, motorId: string, agora: Date): Promise<ResumoDoPrograma> {
  const b = await lerBaseGuardada(db, agora);
  const pub = calcular(b, agora).publicas.filter((c) => c.origem?.id === motorId || c.destino?.id === motorId);
  const chaves = [...new Set(pub.map((c) => c.chave))];
  const historico = await historicoParaProdutos(agora);
  const previsoes = chaves.map((chave) => {
    const ult = ordenar('historico', pub.filter((c) => c.chave === chave))[0]!;
    return { chave, titulo: ult.titulo.replace(/ com até \d+% de bônus$/, ''), previsao: previsaoGuardada(b, chave, agora, historico) };
  }).filter((x) => x.previsao.existe);
  return { ativas: ordenar('ativas', pub.filter((c) => c.status === 'ativa')), previsoes };
}

const cache = { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' };

export const getCampanhasPublicas: RouteFn = async (_req, c) => {
  if (!campanhasAtivo(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  return json({ data: await lerCampanhasDoSite(c.deps.db, c.deps.now()) }, 200, cache);
};

export const getCampanhaPublica: RouteFn = async (_req, c) => {
  if (!campanhasAtivo(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  const slug = c.params.slug ?? '';
  const d = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 120 ? await lerCampanhaPublica(c.deps.db, slug, c.deps.now()) : null;
  if (!d) throw new HttpError(404, 'NOT_FOUND', 'Campanha não encontrada.');
  return json({ data: d }, 200, cache);
};

export const getCampanhasDoPrograma: RouteFn = async (_req, c) => {
  if (!campanhasAtivo(c)) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  const id = Programa.safeParse(c.params.programa ?? '');
  if (!id.success) throw new HttpError(404, 'NOT_FOUND', 'Não encontrado.');
  return json({ data: await lerCampanhasDoPrograma(c.deps.db, id.data, c.deps.now()) }, 200, cache);
};

// ---------------------------------------------------------------- Studio

export const ABAS_STUDIO = ['ativas', 'proximas', 'para_verificar', 'encerradas', 'descartadas', 'todas'] as const;

export interface ItemPromocao {
  id: string; slug: string; titulo: string; tipo: string; origem: string | null; destino: string | null; bonus: number | null;
  inicio: string; fim: string | null; status: 'ativa' | 'proxima' | 'encerrada'; estado: EstadoCuradoria; verificadaEm: string | null;
  patrocinio: 'nao' | 'pendente' | 'aprovado'; link: string; daRedacao: boolean; conhecido: boolean;
}

/** GET /api/studio/promocoes (promocoes:read): lista e indicadores. */
export const listarPromocoes: RouteFn = async (_req, c) => {
  const agora = c.deps.now();
  const [base, nomes] = await Promise.all([carregarBase(c.deps.db), nomesDeProgramas(c.deps.db)]);
  const semana = diaSP(new Date(agora.getTime() - 7 * 86_400_000));
  const itens: ItemPromocao[] = base.map((b) => {
    const conhecido = (TIPOS_CAMPANHA as readonly string[]).includes(b.tipo);
    const p = conhecido ? paraPublica(b, agora, nomes) : null;
    return {
      id: b.id, slug: b.curadoria?.slug ?? slugCampanha(b), titulo: p?.titulo ?? b.rotulo, tipo: b.tipo, origem: b.origem, destino: b.destino, bonus: b.bonus,
      inicio: b.inicio, fim: b.fim, status: statusCampanha({ inicio: b.inicio, fim: b.fim, encerrada: b.encerradaNaFonte }, agora),
      estado: b.curadoria?.estado ?? 'para_verificar', verificadaEm: b.curadoria?.verificadaEm ?? null, patrocinio: b.curadoria?.patrocinio ?? 'nao',
      link: b.link, daRedacao: b.id.startsWith('red-'), conhecido,
    };
  }).sort((a, b) => b.inicio.localeCompare(a.inicio));
  const valida = (i: ItemPromocao) => i.conhecido && i.estado !== 'descartada';
  const fimNaSemana = (i: ItemPromocao) => i.status === 'encerrada' && !!i.fim && diaSP(i.fim) >= semana;
  const indicadores = {
    ativas: itens.filter((i) => valida(i) && i.status === 'ativa').length,
    proximas: itens.filter((i) => valida(i) && i.status === 'proxima').length,
    paraVerificar: itens.filter((i) => valida(i) && i.estado === 'para_verificar' && i.status !== 'encerrada').length,
    encerradasNaSemana: itens.filter((i) => valida(i) && fimNaSemana(i)).length,
  };
  return json({ data: { itens, indicadores } });
};

async function curadoriaOuNova(db: Db, id: string, userId: string, agora: Date) {
  const [lc] = await db.select().from(LC).where(eq(LC.id, id));
  if (!lc) throw new HttpError(404, 'NOT_FOUND', 'Campanha não encontrada.');
  const [u] = await db.select().from(CU).where(eq(CU.campaignId, id));
  if (u) return { lc, u };
  const [b] = await carregarBase(db, [id]);
  let slug = slugCampanha(b!);
  for (let n = 2; (await db.select({ id: CU.campaignId }).from(CU).where(eq(CU.slug, slug))).length; n++) slug = `${slugCampanha(b!)}-${n}`.slice(0, 120);
  const [novo] = await db.insert(CU).values({ campaignId: id, slug, updatedAt: agora, updatedBy: userId }).returning();
  return { lc, u: novo! };
}

/** GET /api/studio/promocoes/[id] (promocoes:read): campanha, curadoria, histórico da chave e previsão (com o número, uso interno). */
export const detalharPromocao: RouteFn = async (_req, c) => {
  const db = c.deps.db; const agora = c.deps.now();
  const [base, nomes, marcas] = await Promise.all([carregarBase(db), nomesDeProgramas(db), db.select({ id: M.id, nome: M.officialName, status: M.status }).from(M)]);
  const b = base.find((x) => x.id === c.params.id);
  if (!b) throw new HttpError(404, 'NOT_FOUND', 'Campanha não encontrada.');
  const conhecido = (TIPOS_CAMPANHA as readonly string[]).includes(b.tipo);
  const [u] = await db.select().from(CU).where(eq(CU.campaignId, b.id));
  const mesma = base.filter((x) => x.chave === b.chave && x.id !== b.id).map((x) => ({ id: x.id, inicio: x.inicio, fim: x.fim, bonus: x.bonus, estado: x.curadoria?.estado ?? 'para_verificar' }))
    .sort((x, y) => y.inicio.localeCompare(x.inicio));
  return json({
    data: {
      id: b.id, chave: b.chave, rotulo: b.rotulo, publica: conhecido ? paraPublica(b, agora, nomes) : null, tipo: b.tipo, origem: b.origem, destino: b.destino,
      bonus: b.bonus, inicio: b.inicio, fim: b.fim, link: b.link, confirmadaPeloPrograma: b.confirmadaPeloPrograma, vistaEm: b.vistaEm, daRedacao: b.id.startsWith('red-'),
      curadoria: u ? {
        slug: u.slug, estado: u.state, verificadaEm: u.verifiedAt?.toISOString() ?? null, verificadaPor: u.verifiedBy, condicoes: u.conditions, comoParticipar: u.howToUrl,
        segmentos: u.segments, patrocinio: u.sponsorStatus, patrocinadorId: u.sponsorBrandId, observacao: u.note,
      } : null,
      mesmaChave: mesma,
      previsao: conhecido ? previsaoDaChave(base, b.chave, agora, await historicoParaProdutos(agora)) : null,
      marcas: marcas.filter((m) => m.status !== 'retirado'),
    },
  });
};

const Edicao = z.object({
  condicoes: TextoOpc(2000), comoParticipar: Https.nullable().optional().or(z.literal('').transform(() => null)), segmentos: z.array(z.string().trim().min(2).max(40)).max(8).optional(),
  observacao: TextoOpc(1000),
}).strict();

/** PATCH /api/studio/promocoes/[id] (promocoes:update): condições, link de participação, segmentos e observação. Comercial não edita conteúdo. */
export const editarPromocao: RouteFn = async (req, c) => {
  if (!can(c.session!.role, 'promocoes', 'transition')) throw new HttpError(403, 'FORBIDDEN', 'Seu papel só marca patrocínio.');
  const b = await readBody(req, Edicao);
  const agora = c.deps.now();
  const { u } = await curadoriaOuNova(c.deps.db, c.params.id!, c.session!.userId, agora);
  const set: Partial<typeof CU.$inferInsert> = { updatedAt: agora, updatedBy: c.session!.userId };
  if (b.condicoes !== undefined) set.conditions = b.condicoes;
  if (b.comoParticipar !== undefined) set.howToUrl = b.comoParticipar;
  if (b.segmentos !== undefined) set.segments = [...new Set(b.segmentos)];
  if (b.observacao !== undefined) set.note = b.observacao;
  await c.deps.db.update(CU).set(set).where(eq(CU.campaignId, u.campaignId));
  esquecerCache('campanhas:');
  return json({ data: { id: u.campaignId, slug: u.slug } });
};

const Transicao = z.object({ para: z.enum(ESTADOS_CURADORIA), motivo: TextoOpc(300) }).strict();

/** POST /api/studio/promocoes/[id]/transicao (promocoes:transition): verificar (com a fonte aberta), descartar leitura errada ou reabrir. */
export const transitarPromocao: RouteFn = async (req, c) => {
  const b = await readBody(req, Transicao);
  const agora = c.deps.now();
  const { u } = await curadoriaOuNova(c.deps.db, c.params.id!, c.session!.userId, agora);
  if (b.para === 'descartada' && !b.motivo) throw new HttpError(400, 'MOTIVO', 'Diga por que a campanha foi descartada (ex.: leitura errada da fonte).');
  await c.deps.db.update(CU).set({
    state: b.para, updatedAt: agora, updatedBy: c.session!.userId,
    verifiedAt: b.para === 'verificada' ? agora : u.verifiedAt, verifiedBy: b.para === 'verificada' ? c.session!.userId : u.verifiedBy,
    note: b.para === 'descartada' ? b.motivo : u.note,
  }).where(eq(CU.campaignId, u.campaignId));
  esquecerCache('campanhas:');
  // Fase 3 (flag lnConta): verificar = publicar no site; entra na fila de alertas de quem segue (nada é enviado ainda)
  if (b.para === 'verificada' && c.deps.flags.lnConta === true) await enfileirarAlertasDaCampanha(c.deps.db, u.campaignId, agora);
  return json({ data: { id: u.campaignId, estado: b.para } });
};

const Patrocinio = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('marcar'), marcaId: z.string().min(1).max(64) }).strict(),
  z.object({ acao: z.literal('aprovar') }).strict(),
  z.object({ acao: z.literal('retirar') }).strict(),
]);

/** POST /api/studio/promocoes/[id]/patrocinio: comercial (ou redação) marca; só a chefia (promocoes:publish) aprova o selo. */
export const patrocinioPromocao: RouteFn = async (req, c) => {
  const b = await readBody(req, Patrocinio);
  const agora = c.deps.now(); const db = c.deps.db;
  const { u } = await curadoriaOuNova(db, c.params.id!, c.session!.userId, agora);
  const quem = { updatedAt: agora, updatedBy: c.session!.userId };
  if (b.acao === 'marcar') {
    const [m] = await db.select().from(M).where(eq(M.id, b.marcaId));
    if (!m || m.status === 'retirado') throw new HttpError(400, 'MARCA', 'Escolha uma marca cadastrada.');
    await db.update(CU).set({ ...quem, sponsored: true, sponsorStatus: 'pendente', sponsorBrandId: m.id }).where(eq(CU.campaignId, u.campaignId));
  } else if (b.acao === 'aprovar') {
    if (!can(c.session!.role, 'promocoes', 'publish')) throw new HttpError(403, 'FORBIDDEN', 'Só a chefia aprova o patrocínio.');
    if (u.sponsorStatus !== 'pendente') throw new HttpError(409, 'SEM_PATROCINIO', 'Não há patrocínio marcado para aprovar.');
    await db.update(CU).set({ ...quem, sponsorStatus: 'aprovado' }).where(eq(CU.campaignId, u.campaignId));
  } else {
    if (u.sponsorStatus === 'aprovado' && !can(c.session!.role, 'promocoes', 'publish')) throw new HttpError(403, 'FORBIDDEN', 'Só a chefia retira um patrocínio aprovado.');
    await db.update(CU).set({ ...quem, sponsored: false, sponsorStatus: 'nao', sponsorBrandId: null }).where(eq(CU.campaignId, u.campaignId));
  }
  esquecerCache('campanhas:');
  return json({ data: { id: u.campaignId } });
};

const Data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Nova = z.object({
  tipo: z.enum(TIPOS_CAMPANHA), origem: Programa.nullable().optional().transform((v) => v ?? null), destino: Programa.nullable().optional().transform((v) => v ?? null),
  todosOsParceiros: z.boolean().optional().default(false), bonusMin: z.number().int().min(0).max(500).nullable().optional(), bonusMax: z.number().int().min(0).max(500).nullable().optional(),
  inicio: Data, fim: Data.nullable().optional().transform((v) => v ?? null), fonte: Https, confirmadaPeloPrograma: z.boolean().optional().default(false),
  condicoes: TextoOpc(2000), comoParticipar: Https.nullable().optional(), segmentos: z.array(z.string().trim().min(2).max(40)).max(8).optional().default([]),
  confirmarRepetida: z.boolean().optional().default(false),
}).strict();

/** Instante de um dia no fuso de São Paulo (-03:00, sem horário de verão desde 2019): início à 00h00, fim às 23h59. */
const instanteSP = (dia: string, fim = false) => new Date(`${dia}T${fim ? '23:59:00' : '00:00:00'}-03:00`);

/**
 * POST /api/studio/promocoes (promocoes:create): registra a campanha que o motor não leu, já conferida pela redação.
 * Fonte obrigatória; fim ≥ início; aviso (409) se a mesma chave já tiver campanha no período, a menos que se confirme.
 */
export const criarPromocao: RouteFn = async (req, c) => {
  const b = await readBody(req, Nova);
  if (b.fim && b.fim < b.inicio) throw new HttpError(400, 'DATAS', 'O fim não pode ser antes do início.');
  if (b.tipo === 'transfer_bonus' && (!b.destino || (!b.origem && !b.todosOsParceiros))) throw new HttpError(400, 'PROGRAMAS', 'Transferência precisa de origem (ou "todos os parceiros") e destino.');
  if (!b.destino && !b.origem) throw new HttpError(400, 'PROGRAMAS', 'Informe o programa da campanha.');
  for (const p of [b.origem, b.destino]) if (p && !programById(p)) throw new HttpError(400, 'PROGRAMAS', `Programa desconhecido: ${p}.`);
  const origem = b.todosOsParceiros ? '*' : b.origem ?? '?';
  const destino = b.destino ?? '?';
  const chave = `${b.tipo}|${origem}|${destino}`;
  const ini = instanteSP(b.inicio); const fim = b.fim ? instanteSP(b.fim, true) : null;
  const db = c.deps.db; const agora = c.deps.now();
  if (!b.confirmarRepetida) {
    const mesma = (await carregarBase(db)).filter((x) => x.chave === chave && contaNoSite(x));
    const choca = mesma.find((x) => diaSP(x.inicio) <= (b.fim ?? '9999-12-31') && (x.fim ? diaSP(x.fim) : x.encerradaNaFonte ? diaSP(x.inicio) : '9999-12-31') >= b.inicio);
    if (choca) throw new HttpError(409, 'REPETIDA', `Já existe campanha nesta chave no período (início em ${diaSP(choca.inicio)}). Confira antes de registrar outra.`);
  }
  const bonus = b.bonusMax ?? b.bonusMin ?? null;
  const id = `red-${newId()}`;
  const status = statusCampanha({ inicio: ini.toISOString(), fim: fim?.toISOString() ?? null }, agora) === 'encerrada' ? 'encerrada' : 'vigente';
  const nome = (p: string) => (p === '*' ? 'Parceiros' : p === '?' ? '' : programName(p));
  await db.insert(LC).values({
    id, pairKey: chave, kind: b.tipo, origin: origem === '?' ? null : origem, destination: destino === '?' ? null : destino, beneficiary: null,
    bonusPct: bonus, allPartners: b.todosOsParceiros, flash: false, firstSeenAt: ini, firstSeenPrecision: 'day', lastSeenAt: agora, validFrom: ini, validTo: fim,
    officialConfirmed: b.confirmadaPeloPrograma, retroactive: false, label: [nome(origem), nome(destino)].filter(Boolean).join(' → ') || b.tipo,
    signalCount: 0, firstSourceId: 'redacao', firstUrl: b.fonte, status, updatedAt: agora,
  });
  const [base] = await carregarBase(db, [id]);
  await db.insert(CU).values({
    campaignId: id, slug: `${slugCampanha(base!)}-r`.slice(0, 120), state: 'verificada', verifiedAt: agora, verifiedBy: c.session!.userId,
    conditions: b.condicoes, howToUrl: b.comoParticipar ?? null, segments: b.segmentos, note: b.bonusMin != null && b.bonusMax != null && b.bonusMin !== b.bonusMax ? `Bônus de ${b.bonusMin}% a ${b.bonusMax}%.` : null,
    updatedAt: agora, updatedBy: c.session!.userId,
  });
  esquecerCache('campanhas:');
  if (c.deps.flags.lnConta === true) await enfileirarAlertasDaCampanha(db, id, agora); // registrada já verificada: entra na fila de alertas
  return json({ data: { id } }, 201);
};

/** Ids descartados pela redação (para o worker tirar da previsão de /indicadores também). */
export async function campanhasDescartadas(db: Db): Promise<Set<string>> {
  const rows = await db.select({ id: CU.campaignId }).from(CU).where(eq(CU.state, 'descartada'));
  return new Set(rows.map((r) => r.id));
}

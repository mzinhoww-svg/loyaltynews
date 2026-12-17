// LN 2027, Fase 5 (flag lnPro; cobrança pela flag planosPagos): lista de interesse do Pro, planos, pedido manual, acesso Pro
// concedido no Studio e exportação da base de programas para quem tem acesso Pro.
// Decisão do dono (17/12): tudo grátis para formar base. Com planosPagos desligada, a página nunca mostra preço e o pedido responde 404;
// qualquer leitor da Conta LN tem acesso Pro (temAcessoPro). Dado pessoal nunca sai em rota pública nem em log.
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { INTERESSES_PRO, PERIODICIDADES, PLANOS_PRO, ROTULO_PLANO, STATUS_ASSINATURA, type PlanoPro } from '@/lib/ln/pro';
import { BLOCOS, type ProgramaPublico } from '@/lib/ln/programas';
import { HttpError, exigirEscritaDoProprioSite, json, newId, readBody, type RouteCtx, type RouteFn } from './http';
import type { Leitor } from './ln-conta';
import { CamposLead, cobrancaLigada, exportarLeads, leadsDoAlvo, leitorOpcional, limiteFormulario, registrarLead, respostaCsv, temAcessoPro } from './ln-leads';
import { lerProgramasPublicos } from './ln-programas';

export { INTERESSES_PRO, ROTULO_INTERESSE_PRO, type InteressePro } from '@/lib/ln/pro';

const PL = schema.lnPlanos;
const PE = schema.lnPedidos;
const AS = schema.lnAssinaturas;
const LE = schema.lnLeitores;

export const proAtivo = (c: Pick<RouteCtx, 'deps'>) => c.deps.flags.lnPro === true;
const naoEncontrado = () => new HttpError(404, 'NOT_FOUND', 'Recurso não encontrado.');

function portao(c: RouteCtx): void {
  if (!proAtivo(c)) throw naoEncontrado();
}

/** Leitor da sessão (se houver) e se ele tem acesso Pro agora. Sempre no servidor; usado também por estudos e fornecedores. */
export async function acessoProDaRequisicao(req: Request, c: RouteCtx): Promise<{ leitor: Leitor | null; pro: boolean }> {
  const leitor = await leitorOpcional(req, c);
  const pro = await temAcessoPro(c.deps.db, leitor, c.deps.now(), cobrancaLigada(c));
  return { leitor, pro };
}

// ---------------------------------------------------------------- público

const Interesse = CamposLead.extend({
  interesses: z.array(z.enum(INTERESSES_PRO)).max(INTERESSES_PRO.length).optional().default([]),
  mensagem: z.string().trim().max(2000).optional().transform((v) => v || null),
});

/** POST /api/publico/pro/interesse: entra na lista de interesse do Pro. Funciona sem conta; repetir não duplica. */
export const registrarInteresse: RouteFn = async (req, c) => {
  portao(c);
  exigirEscritaDoProprioSite(req);
  await limiteFormulario(c, 'pro-interesse-ip', c.ip);
  const b = await readBody(req, Interesse);
  if (b.site) return json({ status: 'recebido' }, 202);
  await limiteFormulario(c, 'pro-interesse-email', b.email);
  const leitor = await leitorOpcional(req, c);
  await registrarLead(c.deps.db, {
    origem: 'pro_interesse', leitorId: leitor?.id ?? null, nome: b.nome, email: b.email, empresa: b.empresa, cargo: b.cargo, telefone: b.telefone,
    mensagem: b.mensagem, interesses: [...new Set(b.interesses)], consentimento_patrocinador: false,
  }, c.deps.now());
  return json({ status: 'recebido' }, 202);
};

export interface PlanoPublico {
  slug: string; nome: string; descricao: string; beneficios: string[];
  /** Cobrança desligada: sempre true e nunca há preço. */
  gratis: boolean;
  preco_centavos?: number; periodicidade?: string;
}

/** Planos ativos para o portal. Com a cobrança desligada, NUNCA devolve preço (grátis por tempo limitado). */
export async function planosPublicos(db: Db, cobranca: boolean): Promise<PlanoPublico[]> {
  const rows = await db.select().from(PL).where(eq(PL.ativo, true)).orderBy(asc(PL.ordem), asc(PL.nome));
  return rows.map((p) => {
    const base: PlanoPublico = { slug: p.slug, nome: p.nome, descricao: p.descricao, beneficios: p.beneficios, gratis: !cobranca };
    if (cobranca) {
      if (p.precoCentavos !== null) base.preco_centavos = p.precoCentavos;
      if (p.periodicidade) base.periodicidade = p.periodicidade;
    }
    return base;
  });
}

/** GET /api/publico/pro/planos */
export const listarPlanosPublicos: RouteFn = async (_req, c) => {
  portao(c);
  const cobranca = cobrancaLigada(c);
  return json({ data: { cobranca, planos: await planosPublicos(c.deps.db, cobranca) } }, 200, { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' });
};

const Pedido = z.object({
  plano: z.enum(PLANOS_PRO),
  empresa: z.string().trim().max(120).optional().transform((v) => v || null),
  documento: z.string().trim().max(40).optional().transform((v) => v || null),
}).strict();

/** POST /api/publico/pro/pedido: só com a cobrança ligada (desligada = 404). Pedido manual em aberto; a baixa é no Studio. */
export const criarPedido: RouteFn = async (req, c) => {
  portao(c);
  if (!cobrancaLigada(c)) throw naoEncontrado();
  exigirEscritaDoProprioSite(req);
  await limiteFormulario(c, 'pro-pedido-ip', c.ip);
  const leitor = await leitorOpcional(req, c);
  if (!leitor) throw new HttpError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');
  const b = await readBody(req, Pedido);
  if (!leitor.email) throw new HttpError(422, 'EMAIL_OBRIGATORIO', 'Informe um e-mail na sua conta antes de pedir um plano.');
  const db = c.deps.db;
  const [p] = await db.select().from(PL).where(and(eq(PL.slug, b.plano), eq(PL.ativo, true))).limit(1);
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Plano não encontrado.');
  if (p.precoCentavos === null) throw new HttpError(409, 'PLANO_SEM_PRECO', 'Plano sem preço definido.');
  if (!p.periodicidade) throw new HttpError(409, 'PLANO_SEM_PERIODICIDADE', 'Plano sem periodicidade definida.');
  const agora = c.deps.now();
  const [r] = await db.insert(PE).values({
    id: newId(), leitorId: leitor.id, email: leitor.email, empresa: b.empresa, documento: b.documento, planoSlug: p.slug, valorCentavos: p.precoCentavos,
    periodicidade: p.periodicidade, provedor: 'manual', estado: 'aberto', criadoEm: agora, atualizadoEm: agora,
  }).returning();
  return json({ data: { id: r!.id, plano: r!.planoSlug, valor_centavos: r!.valorCentavos, periodicidade: r!.periodicidade, estado: r!.estado } }, 201);
};

const cel = (v: unknown): string => {
  const s = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
  // Evita fórmula no Excel (CSV injection) e escapa aspas.
  const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",;\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};

export const COLUNAS_BASE = [
  'slug', 'nome', 'tipo', 'empresa', 'site', 'resumo', 'tem_clube', 'nome_clube', 'niveis', 'parceiros', 'acumulo', 'resgate', 'validade', 'observacoes',
  'fonte', 'fonte_titulo', 'verificado_em', 'publicado_em',
] as const;

/** CSV da base pública de programas (só a foto publicada), com as fontes oficiais e a data da verificação. */
export function csvDaBase(programas: ProgramaPublico[]): string {
  const sn = (v: boolean | null) => (v === null ? '' : v ? 'sim' : 'não');
  const linhas = programas.map((p) => {
    const fontes = BLOCOS.flatMap((b) => p.fontes[b] ?? []);
    const urls = [...new Set(fontes.map((f) => f.url))];
    const titulos = [...new Set(fontes.map((f) => f.titulo))];
    return [
      p.slug, p.nome, p.tipo, p.empresa, p.site, p.resumo, sn(p.temClube), p.nomeClube, p.niveis, p.parceiros.map((x) => x.nome), p.acumulo, p.resgate,
      p.validade, p.observacoes, urls, titulos, p.verificadoEm, p.publicadoEm,
    ].map(cel).join(',');
  });
  return '\uFEFF' + [COLUNAS_BASE.join(','), ...linhas].join('\r\n') + '\r\n';
}

/** GET /api/publico/programas/exportar: base completa em CSV, só para quem tem acesso Pro (sem sessão = 401). */
export const exportarBase: RouteFn = async (req, c) => {
  portao(c);
  const { pro } = await acessoProDaRequisicao(req, c);
  if (!pro) throw new HttpError(401, 'UNAUTHENTICATED', 'Entre na sua conta LN para baixar a base de programas.');
  const { programas } = await lerProgramasPublicos(c.deps.db, c.deps.now());
  return respostaCsv(csvDaBase(programas), `base-programas-ln-${c.deps.now().toISOString().slice(0, 10)}.csv`);
};

// ---------------------------------------------------------------- Studio

export interface PlanoStudio {
  slug: PlanoPro; nome: string; descricao: string; beneficios: string[]; precoCentavos: number | null; periodicidade: string | null; ativo: boolean; ordem: number;
  existe: boolean; atualizadoEm: string | null;
}

/** GET /api/studio/pro/planos (assinaturas:read): os quatro planos possíveis, com o que já foi salvo. */
export const listarPlanosStudio: RouteFn = async (_req, c) => {
  portao(c);
  const rows = await c.deps.db.select().from(PL);
  const planos: PlanoStudio[] = PLANOS_PRO.map((slug, i) => {
    const r = rows.find((x) => x.slug === slug);
    return r
      ? { slug, nome: r.nome, descricao: r.descricao, beneficios: r.beneficios, precoCentavos: r.precoCentavos, periodicidade: r.periodicidade, ativo: r.ativo, ordem: r.ordem, existe: true, atualizadoEm: r.atualizadoEm.toISOString() }
      : { slug, nome: ROTULO_PLANO[slug], descricao: '', beneficios: [], precoCentavos: null, periodicidade: null, ativo: false, ordem: i, existe: false, atualizadoEm: null };
  });
  return json({ data: { cobranca: cobrancaLigada(c), planos } });
};

const PlanoEdicao = z.object({
  slug: z.enum(PLANOS_PRO),
  nome: z.string().trim().min(2, 'Informe o nome do plano.').max(80),
  descricao: z.string().trim().max(600).default(''),
  beneficios: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  precoCentavos: z.number().int().min(0).max(100_000_000).nullable().default(null),
  periodicidade: z.enum(PERIODICIDADES).nullable().default(null),
  ativo: z.boolean().default(false),
  ordem: z.number().int().min(0).max(100).optional(),
}).strict();

/** PATCH /api/studio/pro/planos (assinaturas:update): salva um plano (cria se ainda não existe). Preço vazio = sem preço. */
export const salvarPlano: RouteFn = async (req, c) => {
  portao(c);
  const b = await readBody(req, PlanoEdicao);
  const agora = c.deps.now();
  const valores = {
    nome: b.nome, descricao: b.descricao, beneficios: b.beneficios, precoCentavos: b.precoCentavos, periodicidade: b.periodicidade, ativo: b.ativo,
    ordem: b.ordem ?? PLANOS_PRO.indexOf(b.slug), atualizadoPor: c.session!.userId, atualizadoEm: agora,
  };
  const [r] = await c.deps.db.insert(PL).values({ slug: b.slug, ...valores }).onConflictDoUpdate({ target: PL.slug, set: valores }).returning();
  return json({ data: { slug: r!.slug } });
};

export interface AssinaturaStudio {
  id: string; email: string | null; leitor: boolean; empresa: string | null; plano: string; inicio: string; fim: string | null; status: string;
  observacao: string | null; criadoEm: string;
}

/** GET /api/studio/pro/assinaturas (assinaturas:read) */
export const listarAssinaturas: RouteFn = async (_req, c) => {
  portao(c);
  const rows = await c.deps.db.select({ a: AS, emailLeitor: LE.email }).from(AS).leftJoin(LE, eq(LE.id, AS.leitorId)).orderBy(desc(AS.criadoEm)).limit(500);
  const data: AssinaturaStudio[] = rows.map(({ a, emailLeitor }) => ({
    id: a.id, email: a.email ?? emailLeitor, leitor: Boolean(a.leitorId), empresa: a.empresa, plano: a.plano, inicio: a.inicio.toISOString(),
    fim: a.fim?.toISOString() ?? null, status: a.status, observacao: a.observacao, criadoEm: a.criadoEm.toISOString(),
  }));
  return json({ data });
};

const Data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD.');
const inicioDoDia = (d: string) => new Date(`${d}T03:00:00Z`); // meia-noite em São Paulo

const Concessao = z.object({
  email: z.string().trim().toLowerCase().email('Confira o e-mail. Ele precisa ter o formato nome@dominio.com.').max(320),
  plano: z.enum(PLANOS_PRO),
  inicio: Data,
  fim: Data.nullable().optional(),
  empresa: z.string().trim().max(120).optional().transform((v) => v || null),
  observacao: z.string().trim().max(500).optional().transform((v) => v || null),
}).strict();

/** POST /api/studio/pro/assinaturas (assinaturas:create): concede acesso por e-mail (liga ao leitor da Conta LN, se existir). */
export const concederAcesso: RouteFn = async (req, c) => {
  portao(c);
  const b = await readBody(req, Concessao);
  const inicio = inicioDoDia(b.inicio);
  const fim = b.fim ? inicioDoDia(b.fim) : null;
  if (fim && fim <= inicio) throw new HttpError(400, 'VALIDATION_ERROR', 'O fim precisa ser depois do início.');
  const db = c.deps.db;
  const [l] = await db.select({ id: LE.id }).from(LE).where(eq(LE.email, b.email)).limit(1);
  const agora = c.deps.now();
  const [r] = await db.insert(AS).values({
    id: newId(), leitorId: l?.id ?? null, email: b.email, empresa: b.empresa, plano: b.plano, inicio, fim, status: 'ativa',
    concedidaPor: c.session!.userId, observacao: b.observacao, criadoEm: agora, atualizadoEm: agora,
  }).returning({ id: AS.id });
  return json({ data: { id: r!.id, leitor: Boolean(l) } }, 201);
};

const Mudanca = z.object({ status: z.enum(STATUS_ASSINATURA), fim: Data.nullable().optional() }).strict();

/** PATCH /api/studio/pro/assinaturas/[id] (assinaturas:update): suspende, cancela ou reativa; pode mudar o fim. */
export const mudarAssinatura: RouteFn = async (req, c) => {
  portao(c);
  const b = await readBody(req, Mudanca);
  const set: Partial<typeof AS.$inferInsert> = { status: b.status, atualizadoEm: c.deps.now() };
  if (b.fim !== undefined) set.fim = b.fim ? inicioDoDia(b.fim) : null;
  const [r] = await c.deps.db.update(AS).set(set).where(eq(AS.id, c.params.id ?? '')).returning({ id: AS.id, status: AS.status });
  if (!r) throw new HttpError(404, 'NOT_FOUND', 'Acesso não encontrado.');
  return json({ data: r });
};

export interface InteresseStudio { id: string; nome: string; email: string; empresa: string | null; cargo: string | null; interesses: string[]; mensagem: string | null; vezes: number; conta: boolean; criadoEm: string }

/** GET /api/studio/pro/interesse (leads:read): lista de interesse do Pro. */
export const listarInteresse: RouteFn = async (_req, c) => {
  portao(c);
  const rows = await leadsDoAlvo(c.deps.db, 'pro_interesse', '');
  const data: InteresseStudio[] = rows.map((l) => ({
    id: l.id, nome: l.nome, email: l.email, empresa: l.empresa, cargo: l.cargo, interesses: l.interesses, mensagem: l.mensagem, vezes: l.vezes,
    conta: Boolean(l.leitorId), criadoEm: l.criadoEm.toISOString(),
  }));
  return json({ data });
};

/** GET /api/studio/pro/interesse/exportar (leads:update): CSV da lista de interesse; a exportação fica registrada. */
export const exportarInteresse: RouteFn = async (_req, c) => {
  portao(c);
  const agora = c.deps.now();
  const { csv } = await exportarLeads(c.deps.db, { origem: 'pro_interesse', alvoId: '', atorId: c.session!.userId, paraPatrocinador: false }, agora);
  return respostaCsv(csv, `interesse-pro-${agora.toISOString().slice(0, 10)}.csv`);
};

export interface PedidoStudio {
  id: string; email: string; empresa: string | null; documento: string | null; plano: string; valorCentavos: number; periodicidade: string; provedor: string;
  estado: string; assinaturaId: string | null; criadoEm: string; pagoEm: string | null;
}

/** GET /api/studio/pro/pedidos (assinaturas:read): só com a cobrança ligada. */
export const listarPedidos: RouteFn = async (_req, c) => {
  portao(c);
  if (!cobrancaLigada(c)) throw naoEncontrado();
  const rows = await c.deps.db.select().from(PE).orderBy(desc(PE.criadoEm)).limit(500);
  const data: PedidoStudio[] = rows.map((p) => ({
    id: p.id, email: p.email, empresa: p.empresa, documento: p.documento, plano: p.planoSlug, valorCentavos: p.valorCentavos, periodicidade: p.periodicidade,
    provedor: p.provedor, estado: p.estado, assinaturaId: p.assinaturaId, criadoEm: p.criadoEm.toISOString(), pagoEm: p.pagoEm?.toISOString() ?? null,
  }));
  return json({ data });
};

const AcaoPedido = z.object({ acao: z.enum(['baixa', 'cancelar']) }).strict();

const somarPeriodo = (d: Date, periodicidade: string) => {
  const n = new Date(d);
  if (periodicidade === 'anual') n.setUTCFullYear(n.getUTCFullYear() + 1);
  else n.setUTCMonth(n.getUTCMonth() + 1);
  return n;
};

/**
 * PATCH /api/studio/pro/pedidos/[id] (assinaturas:update): baixa manual (pedido aberto → pago, cria a assinatura ativa pelo período
 * do plano e liga ao pedido) ou cancelamento. Só com a cobrança ligada.
 */
export const acaoPedido: RouteFn = async (req, c) => {
  portao(c);
  if (!cobrancaLigada(c)) throw naoEncontrado();
  const b = await readBody(req, AcaoPedido);
  const agora = c.deps.now();
  const id = c.params.id ?? '';
  const resultado = await c.deps.db.transaction(async (tx) => {
    const [p] = await tx.select().from(PE).where(eq(PE.id, id)).limit(1);
    if (!p) throw new HttpError(404, 'NOT_FOUND', 'Pedido não encontrado.');
    if (p.estado !== 'aberto') throw new HttpError(409, 'PEDIDO_FECHADO', 'Este pedido não está em aberto.');
    if (b.acao === 'cancelar') {
      await tx.update(PE).set({ estado: 'cancelado', atualizadoEm: agora }).where(eq(PE.id, id));
      return { id, estado: 'cancelado', assinaturaId: null as string | null };
    }
    const [a] = await tx.insert(AS).values({
      id: newId(), leitorId: p.leitorId, email: p.email, empresa: p.empresa, plano: p.planoSlug, inicio: agora, fim: somarPeriodo(agora, p.periodicidade),
      status: 'ativa', concedidaPor: c.session!.userId, observacao: `Baixa manual do pedido ${p.id}.`, criadoEm: agora, atualizadoEm: agora,
    }).returning({ id: AS.id });
    await tx.update(PE).set({ estado: 'pago', pagoEm: agora, assinaturaId: a!.id, atualizadoEm: agora }).where(eq(PE.id, id));
    return { id, estado: 'pago', assinaturaId: a!.id };
  });
  return json({ data: resultado });
};

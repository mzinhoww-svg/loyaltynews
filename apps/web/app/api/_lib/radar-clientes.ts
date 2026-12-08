// Clientes do piloto B2B do Intelligence no Studio (Motor, Fase 3): cadastro (empresa, programas próprios, concorrentes) e leitura do
// briefing semanal e do painel trimestral de cada um. Envio desligado. Rotas:
//   GET  /api/studio/radar/clientes         (entidades:read)    lista com a manchete do briefing mais recente
//   POST /api/studio/radar/clientes         (entidades:update)  cria ou atualiza; auditado; recalcula os relatórios na hora
//   GET  /api/studio/radar/clientes/:id     (entidades:read)    cliente, briefing mais recente, painéis e situação do link de acesso
//   POST /api/studio/radar/clientes/:id/acesso (entidades:update) gera (o token aparece só nesta resposta) ou revoga o link do assinante; auditado
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { schema } from '@ln/db';
import { audit } from '@ln/auth';
import { PROGRAMS, type ClientBriefing, type QuarterPanel } from '@ln/intelligence';
import { clientReportsTask } from '@ln/workers/client-reports';
import { HttpError, json, readBody, type RouteFn } from './http';

const PROGRAM_IDS = PROGRAMS.map((p) => p.id);
const Programas = z.array(z.string().refine((v) => PROGRAM_IDS.includes(v), 'programa desconhecido')).max(20);

export interface ClienteResumo { id: string; nome: string; programas: string[]; concorrentes: string[]; ativo: boolean; manchete: string | null; semana: string | null }

export const getClientes: RouteFn = async (_req, c) => {
  const db = c.deps.db;
  const cs = await db.select().from(schema.intelClients).orderBy(schema.intelClients.name);
  const out: ClienteResumo[] = [];
  for (const x of cs) {
    const [b] = await db.select().from(schema.clientReports).where(and(eq(schema.clientReports.clientId, x.id), eq(schema.clientReports.kind, 'briefing'))).orderBy(desc(schema.clientReports.period)).limit(1);
    out.push({ id: x.id, nome: x.name, programas: x.ownPrograms, concorrentes: x.competitors, ativo: x.active, manchete: b ? (b.payload as ClientBriefing).headline : null, semana: b?.period ?? null });
  }
  return json({ data: out });
};

const Cliente = z.object({
  id: z.string().uuid().optional(),
  nome: z.string().trim().min(2).max(80),
  programas: Programas.min(1),
  concorrentes: Programas.min(1),
  ativo: z.boolean().default(true),
});

export const postCliente: RouteFn = async (req, c) => {
  const b = await readBody(req, Cliente);
  const session = c.session!;
  const now = c.deps.now();
  const db = c.deps.db;
  const t = schema.intelClients;
  const id = b.id ?? randomUUID();
  if (b.id) {
    const up = await db.update(t).set({ name: b.nome, ownPrograms: b.programas, competitors: b.concorrentes, active: b.ativo, updatedAt: now }).where(eq(t.id, b.id)).returning({ id: t.id });
    if (!up.length) throw new HttpError(404, 'NOT_FOUND', 'Cliente não encontrado.');
  } else {
    await db.insert(t).values({ id, name: b.nome, ownPrograms: b.programas, competitors: b.concorrentes, active: b.ativo, createdAt: now, updatedAt: now });
  }
  await audit(db, { actorId: session.userId, actorRole: session.role, action: b.id ? 'radar.cliente_atualizado' : 'radar.cliente_criado', resource: 'entidades', resourceId: id, ip: c.ip, at: now });
  await clientReportsTask(db, now);
  return json({ data: { id } }, b.id ? 200 : 201);
};

export const getCliente: RouteFn = async (_req, c) => {
  const id = c.params.id ?? '';
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'NOT_FOUND', 'Cliente não encontrado.');
  const db = c.deps.db;
  const [x] = await db.select().from(schema.intelClients).where(eq(schema.intelClients.id, id)).limit(1);
  if (!x) throw new HttpError(404, 'NOT_FOUND', 'Cliente não encontrado.');
  const reps = await db.select().from(schema.clientReports).where(eq(schema.clientReports.clientId, id)).orderBy(desc(schema.clientReports.period));
  const briefing = reps.find((r) => r.kind === 'briefing');
  const [link] = await db.select().from(schema.clientAccessLinks).where(and(eq(schema.clientAccessLinks.clientId, id), isNull(schema.clientAccessLinks.revokedAt))).orderBy(desc(schema.clientAccessLinks.createdAt)).limit(1);
  const acesso: AcessoResumo | null = link
    ? { criadoEm: link.createdAt.toISOString(), expiraEm: link.expiresAt.toISOString(), ultimoUsoEm: link.lastUsedAt?.toISOString() ?? null, vencido: link.expiresAt.getTime() <= c.deps.now().getTime() }
    : null;
  return json({
    data: {
      cliente: { id: x.id, nome: x.name, programas: x.ownPrograms, concorrentes: x.competitors, ativo: x.active },
      acesso,
      assinantesLigado: c.deps.flags.intelligenceAssinantes === true,
      briefing: briefing ? (briefing.payload as ClientBriefing) : null,
      briefingEm: briefing?.computedAt.toISOString() ?? null,
      paineis: reps.filter((r) => r.kind === 'painel').slice(0, 4).map((r) => r.payload as QuarterPanel),
    },
  });
};

/** Situação do link de acesso em vigor (nunca o token nem a impressão dele). */
export interface AcessoResumo { criadoEm: string; expiraEm: string; ultimoUsoEm: string | null; vencido: boolean }

/** Impressão do token de acesso: é ela que fica no banco. */
export const impressaoDoToken = (token: string) => createHash('sha256').update(token).digest('hex');

const Acesso = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('gerar'), dias: z.number().int().min(1).max(366).default(90) }),
  z.object({ acao: z.literal('revogar') }),
]);

/** Gera um link novo (revogando o anterior: só um vale por cliente) ou revoga o que está em vigor. */
export const postAcesso: RouteFn = async (req, c) => {
  const id = c.params.id ?? '';
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'NOT_FOUND', 'Cliente não encontrado.');
  const b = await readBody(req, Acesso);
  const session = c.session!;
  const now = c.deps.now();
  const db = c.deps.db;
  const t = schema.clientAccessLinks;
  const [x] = await db.select({ id: schema.intelClients.id }).from(schema.intelClients).where(eq(schema.intelClients.id, id)).limit(1);
  if (!x) throw new HttpError(404, 'NOT_FOUND', 'Cliente não encontrado.');
  const revogados = await db.update(t).set({ revokedAt: now }).where(and(eq(t.clientId, id), isNull(t.revokedAt))).returning({ id: t.id });
  if (b.acao === 'revogar') {
    if (!revogados.length) throw new HttpError(404, 'NOT_FOUND', 'Não há link de acesso em vigor.');
    await audit(db, { actorId: session.userId, actorRole: session.role, action: 'radar.cliente_acesso_revogado', resource: 'entidades', resourceId: id, ip: c.ip, at: now });
    return json({ data: { revogado: true } });
  }
  const token = randomBytes(32).toString('base64url');
  const expiraEm = new Date(now.getTime() + b.dias * 86_400_000);
  await db.insert(t).values({ id: randomUUID(), clientId: id, tokenHash: impressaoDoToken(token), createdAt: now, expiresAt: expiraEm });
  await audit(db, { actorId: session.userId, actorRole: session.role, action: 'radar.cliente_acesso_gerado', resource: 'entidades', resourceId: id, ip: c.ip, at: now });
  return json({ data: { token, caminho: `/assinante/${token}`, expiraEm: expiraEm.toISOString() } }, 201);
};

// Rotas de SERVIÇO do OpenBot para o Studio (L-04b), máquina a máquina, sem sessão humana. NÃO mexem na autenticação do Studio
// (sessão + MFA + RBAC continuam exigidos nas rotas oficiais). Escopo mínimo:
//   POST /api/servico/openbot/fila          { acao: 'fila', status?: [...] }                      → matérias por estado (só metadados, sem corpo)
//   POST /api/servico/openbot/despublicacao { acao: 'despublicar', articleId, motivo, versaoEsperada? } → publicado/corrigido → despublicado
//   POST /api/servico/openbot/metricas      { acao: 'metricas' }                                 → portal (7/30 dias, por editoria e estado) + LinkedIn (mLabs, leitura)
// Identidade `servico:openbot` (papel `servico_openbot`). Autenticação: assinatura HMAC-SHA256 do corpo CRU, o mesmo esquema das rotas do
// OpenBot (`x-ln-signature: v1=<hex>` de HMAC(segredo, `${timestampMs}.${corpo}`), `x-ln-timestamp: <ms>`, janela de ±5 min), com segredo
// PRÓPRIO desta identidade (`LN_OPENBOT_STUDIO_HMAC_SECRET` e `_PREVIOUS` para rotação), distinto do segredo do despacho de tarefas.
// Sem o segredo a rota NÃO existe (404). O corpo carrega a ação (`acao`), então uma assinatura de leitura não serve para despublicar.
// Nunca publica, corrige, edita texto, apaga nada nem lê corpo de matéria; nunca loga corpo, cabeçalho ou segredo.
import { and, count, desc, eq, gte, inArray, max } from 'drizzle-orm';
import { z } from 'zod';
import { schema } from '@ln/db';
import { audit } from '@ln/auth';
import { ArticleStatus, canTransition } from '@ln/contracts';
import { verifySignature } from '@ln/openbot';
import { getMetricsSource } from '../social/metrics';
import { budgetStatus, MONTHLY_CAP_MICRO } from '@ln/openbot';
import { monthKey } from '@ln/modelops';
import { externalSpendForOpenbot, PgCostLedger } from '@ln/workers/openbot-pg';
import { execute, HttpError, json, newId, parse, type RouteCtx } from '../http';

export const OPENBOT_SERVICE_ACTOR = 'servico:openbot';
export const OPENBOT_SERVICE_ROLE = 'servico_openbot';
const BASE = '/api/servico/openbot';
const MAX_BODY = 16 * 1024;
const MIN_SECRET = 32;

/** Rotas desta tabela (a varredura de escrita do teste de origem lê daqui). */
export const OPENBOT_SERVICE_ROUTES = [
  { method: 'POST', path: `${BASE}/fila` },
  { method: 'POST', path: `${BASE}/despublicacao` },
  { method: 'POST', path: `${BASE}/metricas` },
] as const;

export function openbotStudioSecrets(env: Record<string, string | undefined> = process.env): string[] {
  return [env.LN_OPENBOT_STUDIO_HMAC_SECRET, env.LN_OPENBOT_STUDIO_HMAC_SECRET_PREVIOUS]
    .map((s) => s?.trim() ?? '')
    .filter((s) => s.length > 0);
}

/** Motivo da recusa da assinatura (sem repetir valor nenhum) ou null. Sem segredo configurado = rota fechada (404). */
export function openbotServiceRefusal(headers: Headers, body: string, now: Date, secrets: readonly string[]): { status: number; code: string; message: string } | null {
  if (secrets.length === 0) return { status: 404, code: 'NOT_FOUND', message: 'Rota inexistente.' };
  if (secrets.some((s) => s.length < MIN_SECRET)) return { status: 503, code: 'NOT_CONFIGURED', message: 'Credencial de serviço do OpenBot mal configurada no servidor.' };
  const ts = Number(headers.get('x-ln-timestamp') ?? Number.NaN);
  const v = verifySignature({ secrets, header: headers.get('x-ln-signature') ?? undefined, timestampMs: Number.isFinite(ts) ? ts : undefined, body, now });
  return v.ok ? null : { status: 401, code: 'UNAUTHENTICATED', message: `Assinatura recusada: ${v.reason}.` };
}

const FilaIn = z.strictObject({
  acao: z.literal('fila'),
  status: z.array(ArticleStatus).min(1).max(8).optional(),
  limite: z.number().int().min(1).max(200).optional(),
});
const DespublicarIn = z.strictObject({
  acao: z.literal('despublicar'),
  articleId: z.string().trim().min(1).max(128),
  motivo: z.string().trim().min(10).max(1000),
  versaoEsperada: z.number().int().positive().optional(),
});

const MetricasIn = z.strictObject({ acao: z.literal('metricas') });

const FILA_PADRAO: ArticleStatus[] = ['em_checagem', 'aprovado', 'bloqueado', 'publicado', 'corrigido'];
const DESPUBLICAVEL: readonly ArticleStatus[] = ['publicado', 'corrigido'];

const trail = (c: RouteCtx, action: string, resourceId: string | null, detalhe: Record<string, unknown>) =>
  audit(c.deps.db, { actorId: OPENBOT_SERVICE_ACTOR, actorRole: OPENBOT_SERVICE_ROLE, action, resource: 'materias', resourceId, ip: c.ip, detalhe: { requestId: c.requestId, ...detalhe }, at: c.deps.now() });

async function fila(raw: unknown, c: RouteCtx): Promise<Response> {
  const b = parse(FilaIn, raw);
  const estados = b.status ?? FILA_PADRAO;
  const rows = await c.deps.db
    .select({ id: schema.articles.id, slug: schema.articles.slug, titulo: schema.articles.titulo, editoria: schema.articles.editoria, status: schema.articles.status, versao: schema.articles.versao, publicadoEm: schema.articles.publicadoEm, criadoEm: schema.articles.criadoEm })
    .from(schema.articles)
    .where(inArray(schema.articles.status, estados))
    .orderBy(desc(schema.articles.criadoEm))
    .limit(b.limite ?? 50);
  await trail(c, 'servico.fila_lida', null, { estados, n: rows.length });
  return json({ data: rows });
}

async function despublicar(raw: unknown, c: RouteCtx): Promise<Response> {
  const b = parse(DespublicarIn, raw);
  const [a] = await c.deps.db.select().from(schema.articles).where(eq(schema.articles.id, b.articleId));
  if (!a) throw new HttpError(404, 'NOT_FOUND', 'Matéria não encontrada.');
  if (!DESPUBLICAVEL.includes(a.status) || !canTransition(a.status, 'despublicado')) {
    throw new HttpError(409, 'BAD_TRANSITION', `Só matéria publicada ou corrigida é despublicada (estado atual: ${a.status}).`);
  }
  if (b.versaoEsperada !== undefined && b.versaoEsperada !== a.versao) {
    throw new HttpError(409, 'VERSION_MISMATCH', 'A matéria mudou; releia a fila.', { versaoAtual: a.versao });
  }
  const now = c.deps.now();
  const updated = await c.deps.db.transaction(async (tx) => {
    const upd = await tx
      .update(schema.articles)
      .set({ status: 'despublicado' })
      .where(and(eq(schema.articles.id, a.id), eq(schema.articles.status, a.status), eq(schema.articles.versao, a.versao)))
      .returning({ id: schema.articles.id, status: schema.articles.status, versao: schema.articles.versao });
    if (!upd[0]) throw new HttpError(409, 'STATE_CONFLICT', 'A matéria mudou durante a operação; tente de novo.');
    await tx.insert(schema.articleTransitions).values({ id: newId(), articleId: a.id, de: a.status, para: 'despublicado', actorId: OPENBOT_SERVICE_ACTOR, nota: b.motivo, receiptId: null, at: now });
    return upd[0];
  });
  await trail(c, 'materia.despublicada_servico', a.id, { de: a.status });
  return json({ data: updated });
}

const DIA = 24 * 60 * 60 * 1000;
const PUBLICADO: ArticleStatus[] = ['publicado', 'corrigido'];

async function publicadasDesde(c: RouteCtx, desde: Date): Promise<{ total: number; porEditoria: Record<string, number> }> {
  const rows = await c.deps.db
    .select({ editoria: schema.articles.editoria, n: count() })
    .from(schema.articles)
    .where(and(inArray(schema.articles.status, PUBLICADO), gte(schema.articles.publicadoEm, desde)))
    .groupBy(schema.articles.editoria);
  const porEditoria: Record<string, number> = {};
  let total = 0;
  for (const r of rows) { porEditoria[String(r.editoria)] = Number(r.n); total += Number(r.n); }
  return { total, porEditoria };
}

/** Só números (nenhum corpo de matéria). O LinkedIn vem do mLabs em leitura; sem token a seção diz "nao_configurada", nunca inventa número. */
async function metricas(raw: unknown, c: RouteCtx): Promise<Response> {
  parse(MetricasIn, raw);
  const now = c.deps.now();
  const [d7, d30, estados, ultima] = await Promise.all([
    publicadasDesde(c, new Date(now.getTime() - 7 * DIA)),
    publicadasDesde(c, new Date(now.getTime() - 30 * DIA)),
    c.deps.db.select({ status: schema.articles.status, n: count() }).from(schema.articles).groupBy(schema.articles.status),
    c.deps.db.select({ em: max(schema.articles.publicadoEm) }).from(schema.articles).where(inArray(schema.articles.status, PUBLICADO)),
  ]);
  const porEstado: Record<string, number> = {};
  for (const r of estados) porEstado[String(r.status)] = Number(r.n);
  const src = getMetricsSource();
  let linkedin: unknown;
  if (!src) linkedin = { status: 'nao_configurada' };
  else {
    try { linkedin = await src.read(); } catch { linkedin = { status: 'indisponivel' }; }
  }
  // Teto único de US$ 50/mês (L-13): mesmo cálculo do Studio (ledger do OpenBot + gasto do modelops); sem banco, a seção diz indisponível.
  let custoDoMes: unknown;
  try {
    const total = await new PgCostLedger(c.deps.db, c.deps.now).totalMicro();
    const externo = await externalSpendForOpenbot(c.deps.db, c.deps.now)();
    const b = budgetStatus(total + externo, MONTHLY_CAP_MICRO);
    custoDoMes = { mes: monthKey(now), agregadoMicro: total + externo, tetoMicro: MONTHLY_CAP_MICRO, situacao: b.status, restanteMicro: b.remainingMicro };
  } catch { custoDoMes = { status: 'indisponivel' }; }
  await trail(c, 'servico.metricas_lidas', null, {});
  return json({ data: { geradoEm: now.toISOString(), portal: { ultimos7dias: d7, ultimos30dias: d30, porEstado, ultimaPublicacao: ultima[0]?.em ?? null }, linkedin, custoDoMes } });
}

const HANDLERS: Record<string, { acao: string; fn: (raw: unknown, c: RouteCtx) => Promise<Response> }> = {
  fila: { acao: 'fila', fn: fila },
  despublicacao: { acao: 'despublicar', fn: despublicar },
  metricas: { acao: 'metricas', fn: metricas },
};

/** Despacho: `execute` só traduz erros e dá o contexto; autenticação própria (assinatura do corpo), nunca a sessão do Studio. */
export async function dispatchOpenbotService(req: Request): Promise<Response> {
  return execute(req, 'public', async (r, c) => {
    const m = /^\/api\/servico\/openbot\/(fila|despublicacao|metricas)\/?$/.exec(c.url.pathname);
    const h = m ? HANDLERS[m[1]!] : undefined;
    const secrets = openbotStudioSecrets();
    if (secrets.length === 0 || !h || r.method !== 'POST') throw new HttpError(404, 'NOT_FOUND', 'Rota inexistente.');
    const body = await r.text();
    if (body.length > MAX_BODY) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Corpo grande demais.');
    const no = openbotServiceRefusal(r.headers, body, c.deps.now(), secrets);
    if (no) throw new HttpError(no.status, no.code, no.message);
    let raw: unknown;
    try { raw = JSON.parse(body); } catch { throw new HttpError(400, 'BAD_JSON', 'Corpo não é JSON válido.'); }
    if (!raw || typeof raw !== 'object' || (raw as { acao?: unknown }).acao !== h.acao) {
      throw new HttpError(422, 'WRONG_ACTION', 'A ação do corpo não corresponde à rota.');
    }
    return h.fn(raw, c);
  });
}

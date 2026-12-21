// Rotas de SERVIÇO da Fábrica autônoma (worker → web, máquina a máquina). Decisão do proprietário (05/12/2026): matéria da Fábrica pode ser
// publicada sem revisão humana quando TODAS as regras automáticas passam. Estas rotas existem para isso e NÃO mexem na autenticação humana do
// Studio (sessão + MFA + RBAC continuam exigidos nas rotas oficiais; `publicacaoAutonoma` continua sem liberar a rota do Studio).
//   POST /api/servico/fabrica/materias/:articleId/recibos     { checagens }          → recibo (mesma lógica de POST /api/materias/:id/recibos)
//   POST /api/servico/fabrica/materias/:articleId/publicacao  { receiptId, url }     → publicação (mesma lógica da rota do Studio)
// Identidade: `servico:fabrica` (papel `servico_fabrica`), autenticada por segredo de servidor: `Authorization: Bearer <token>`, conferido contra
// LN_FABRICA_SERVICE_TOKEN_SHA256 (hex do SHA-256 do token; o servidor nunca guarda o token em claro) em tempo constante. Sem a variável a rota
// NÃO existe (404). Escopo da permissão: só recibo e publicação, só matéria da Fábrica (registro no CMS editorial), só `aprovado`/recibo dela,
// nunca correção, nunca matéria só do CMS. Flags do SERVIDOR: `publicacaoPortal` E `publicacaoAutonoma`; qualquer uma desligada = 403
// FEATURE_DISABLED antes de ler corpo ou banco. Defesa em profundidade: o servidor refaz o gate (regras determinísticas, checagem de outro
// provedor com todos os claims `pass`, bloqueio de conteúdo SIMULADO) antes de emitir o recibo; a publicação confere o hash do recibo.
import { createHash, timingSafeEqual } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { audit, type Db } from '@ln/auth';
import { PublicationReceipt } from '@ln/contracts';
import { isIndependentOf, isSimulatedContent, runDeterministicChecks, SEED_SOURCES, SourceRegistry, type ArticleRecord } from '@ln/editorial';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { execute, HttpError, json, readBody, type RouteCtx } from '../http';
import { issueFromEditorial } from './receipt';
import { registerPublication } from './publication';
import { EDITORIAL_WRITE_LOCK } from './index';

export const FABRICA_SERVICE_ACTOR = 'servico:fabrica';
export const FABRICA_SERVICE_ROLE = 'servico_fabrica';
const BASE = '/api/servico/fabrica';
const MIN_TOKEN = 32;
/** Espera máxima pela trava das escritas do CMS editorial na publicação autônoma (abaixo dos 90 s do transporte do worker). */
export const PRAZO_DA_TRAVA_MS = 30_000;

/** Rotas desta tabela (a varredura de escrita do teste de origem lê daqui). */
export const FABRICA_SERVICE_ROUTES = [
  { method: 'POST', path: `${BASE}/materias/:articleId/recibos` },
  { method: 'POST', path: `${BASE}/materias/:articleId/publicacao` },
] as const;

const sha256Hex = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/**
 * Confere o segredo do serviço. Devolve o motivo da recusa (sem repetir valor nenhum) ou null. `expectedHex` ausente = rota fechada.
 */
export function serviceAuthRefusal(headers: Headers, expectedHex: string | undefined): { status: number; code: string; message: string } | null {
  const hex = expectedHex?.trim().toLowerCase();
  if (!hex) return { status: 404, code: 'NOT_FOUND', message: 'Rota inexistente.' };
  if (!/^[0-9a-f]{64}$/.test(hex)) return { status: 503, code: 'NOT_CONFIGURED', message: 'Credencial de serviço da Fábrica mal configurada no servidor.' };
  const m = /^Bearer\s+(\S+)$/i.exec(headers.get('authorization') ?? '');
  const token = m?.[1] ?? '';
  // cookie de sessão não autentica esta rota (nem ajuda, nem atrapalha): só o segredo de servidor
  if (token.length < MIN_TOKEN) return { status: 401, code: 'UNAUTHENTICATED', message: 'Credencial de serviço ausente ou inválida.' };
  const ok = timingSafeEqual(sha256Hex(token), Buffer.from(hex, 'hex'));
  return ok ? null : { status: 401, code: 'UNAUTHENTICATED', message: 'Credencial de serviço ausente ou inválida.' };
}

/** Gate refeito no servidor sobre o registro editorial (o worker já o fez; aqui não se confia nele). Lista vazia = passa. */
export function serverGateFailures(rec: ArticleRecord): string[] {
  const d = rec.draft;
  if (!d) return ['sem rascunho'];
  const out: string[] = [];
  if (isSimulatedContent(d)) out.push('simulated_content');
  const chk = runDeterministicChecks(d, rec.evidences, { notices: rec.notices?.map((n) => n.text) ?? [] });
  if (chk.verdict !== 'pass') out.push(...chk.findings.map((f) => f.code));
  const fc = rec.factcheck;
  // DP-116: checagem (e revisão, quando registrada) de MODELO distinto do redator; mesmo modelo não é independente
  if (!isIndependentOf(d, fc) || (rec.review && !isIndependentOf(d, rec.review))) out.push('cross_provider_check_failed');
  if (!fc || !d.claims.length || !d.claims.every((c) => fc.verdicts.some((v) => v.claimId === c.id && v.verdict === 'pass'))) out.push('factcheck_incomplete');
  return [...new Set(out)];
}

/**
 * DP-116: o recibo registra os DOIS modelos (redator e checador) a partir do REGISTRO editorial, não do que o worker declarou:
 * checagem 'fatos' recebe autorModelo = modelo da checagem e redatorModelo = modelo do rascunho; 'editor' recebe o modelo da revisão.
 */
export function withRecordModels(checagens: z.infer<typeof PublicationReceipt.shape.checagens>, rec: ArticleRecord): z.infer<typeof PublicationReceipt.shape.checagens> {
  const redator = rec.draft?.modelId;
  return checagens.map((ch) => {
    if (ch.tipo === 'fatos') return { ...ch, ...(rec.factcheck?.model ? { autorModelo: rec.factcheck.model } : {}), ...(redator ? { redatorModelo: redator } : {}) };
    if (ch.tipo === 'editor' && rec.review?.model) return { ...ch, autorModelo: rec.review.model, ...(redator ? { redatorModelo: redator } : {}) };
    return ch;
  });
}

const ReceiptIn = z.strictObject({ checagens: PublicationReceipt.shape.checagens });
const PublicationIn = z.strictObject({ receiptId: z.string().trim().min(1).max(128), url: z.string().url().max(2048) });
const sources = new SourceRegistry(SEED_SOURCES);

async function factoryRecord(db: Db, articleId: string): Promise<ArticleRecord> {
  const rec = await new PgEditorialStore(db).getArticle(articleId);
  // escopo: matéria só do CMS (sem registro da Fábrica) não é desta identidade
  if (!rec) throw new HttpError(404, 'NOT_FACTORY_ARTICLE', 'Matéria da Fábrica não encontrada.');
  return rec;
}

const trail = (c: RouteCtx, action: string, articleId: string, detalhe: Record<string, unknown>) =>
  audit(c.deps.db, { actorId: FABRICA_SERVICE_ACTOR, actorRole: FABRICA_SERVICE_ROLE, action, resource: 'materias', resourceId: articleId, ip: c.ip, detalhe: { requestId: c.requestId, ...detalhe }, at: c.deps.now() });

async function receipt(req: Request, c: RouteCtx, articleId: string): Promise<Response> {
  const body = await readBody(req, ReceiptIn);
  const rec = await factoryRecord(c.deps.db, articleId);
  if (rec.status !== 'aprovado') throw new HttpError(409, 'NOT_APPROVED', 'Só matéria aprovada pela Fábrica gera recibo.');
  const failures = serverGateFailures(rec);
  if (failures.length) throw new HttpError(422, 'GATES_FAILED', 'A matéria não passa no gate automático refeito pelo servidor.', failures);
  const res = await issueFromEditorial(c, articleId, { checagens: withRecordModels(body.checagens, rec) }, rec, FABRICA_SERVICE_ACTOR);
  if (res.status < 300) await trail(c, 'materia.recibo_emitido', articleId, { status: res.status, autonoma: true });
  return res;
}

async function publication(req: Request, c: RouteCtx, articleId: string): Promise<Response> {
  const body = await readBody(req, PublicationIn);
  await factoryRecord(c.deps.db, articleId);
  // mesma transação + trava consultiva das escritas do CMS editorial (como o despachante do Studio)
  const r = await c.deps.db.transaction(async (tx) => {
    const db = tx as unknown as Db;
    // prazo na espera da trava (21/12/2026): sem ele, uma escrita presa segurava cada nova publicação até o worker desistir (90 s),
    // e as conexões presas esgotavam o pool do web (a página de status deixava de responder). Estourado o prazo, a transação cai
    // com erro, a conexão volta ao pool e o reconciliador do worker tenta de novo.
    await db.execute(sql`select set_config('lock_timeout', ${`${PRAZO_DA_TRAVA_MS}ms`}, true)`);
    await db.execute(sql`select pg_advisory_xact_lock(${EDITORIAL_WRITE_LOCK})`);
    return registerPublication({
      actor: { userId: FABRICA_SERVICE_ACTOR, roles: [FABRICA_SERVICE_ROLE], mfa: true },
      store: new PgEditorialStore(db), now: c.deps.now, newId: () => crypto.randomUUID(), sources, flags: c.deps.flags, db,
    }, { articleId, receiptId: body.receiptId, url: body.url });
  });
  if (r.status < 300) await trail(c, 'materia.publicada_autonoma', articleId, { status: r.status, receiptId: body.receiptId });
  return json(r.body, r.status);
}

type H = (req: Request, c: RouteCtx, articleId: string) => Promise<Response>;
const HANDLERS: Record<string, H> = { recibos: receipt, publicacao: publication };

/** Despacho: `execute` só traduz erros e dá o contexto; autenticação própria (segredo de servidor), nunca a sessão do Studio. */
export async function dispatchFabricaService(req: Request): Promise<Response> {
  return execute(req, 'public', async (r, c) => {
    const no = serviceAuthRefusal(r.headers, process.env.LN_FABRICA_SERVICE_TOKEN_SHA256);
    if (no) throw new HttpError(no.status, no.code, no.message);
    if (!c.deps.flags.publicacaoPortal || !c.deps.flags.publicacaoAutonoma) {
      throw new HttpError(403, 'FEATURE_DISABLED', 'Publicação autônoma desligada (flags publicacaoPortal e publicacaoAutonoma).');
    }
    const m = /^\/api\/servico\/fabrica\/materias\/([^/]+)\/(recibos|publicacao)\/?$/.exec(c.url.pathname);
    if (!m || r.method !== 'POST') throw new HttpError(404, 'NOT_FOUND', 'Rota inexistente.');
    let articleId: string;
    try { articleId = decodeURIComponent(m[1]!); } catch { throw new HttpError(404, 'NOT_FOUND', 'Rota inexistente.'); }
    if (!articleId || articleId.length > 128) throw new HttpError(404, 'NOT_FOUND', 'Rota inexistente.');
    return HANDLERS[m[2]!]!(r, c, articleId);
  });
}

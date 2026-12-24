import { escolherFormato, formatoParaEntrada } from '../factory/formato';
import type { Claim, Draft, Evidence, Finding } from '../types';
import { EDITORIAS, SIGNATURE } from '../types';
import type { EditorialFlagOverrides } from '../flags';
import { requireFlag } from '../flags';
import type { GatewayRequest, GatewayResponse, ModelGateway, RouteClass, TaskClass, WorkflowId } from '../gateway';
import type { SourceRegistry } from '../sources/registry';
import { eligibility } from '../sources/registry';
import {
  AUTORAL_LABEL, COPY_RUN_LIMIT_SECONDARY, buildAttribution, copiedPassages, decideImage, fabricatedReportingFindings, mainBody, numbersMatch, originalityBody, parseNumbersIn, runDeterministicChecks,
} from '../rules/rules';
import { isPermittedBlogAnchor } from '../rules/blog-anchor';
import { exclusionFor, isIndependentOf } from '../rules/independence';
import { normalizeText } from '../dedupe/dedupe';
import { PUBLISHABLE_DEFAULTS, RESUMO_MAX, imageToRights, uniqueSlug } from '../publishable';
import { imageLabel } from '@ln/contracts';
import type { ImageRights } from '@ln/contracts';
import { PORTAL_SOURCE_NAME, draftContentSha256 } from '../intelligence/published';
import type { DroppedMention, IntelligenceHandoff, PublishedArticle, RoleMention } from '../intelligence/types';
import { extractRoleMentionsDeterministic, mentionKey, minimizeToOrganizations, validateMention } from '../intelligence/roles';
import { isEnabled } from '../flags';
import type { ArticleJob, BlockerCode, FactVerdict, JobSpec, SocialPack, StageOutcome } from './jobs';
import type { PilotRowPatch, PilotRowSink } from './pilot-sink';
import { validateModelOutput } from '../factory/output-schemas';

// model.policy.json rules.max_attempts. NÃO é aplicado no estágio `draft` desde 2e232f2 (lá vale só a reescrita guiada, no máximo MAX_DRAFT_REVISIONS = 2) e nenhum bloqueio
// `max_attempts` é emitido mais (só registros antigos o têm). VALE como teto de pedidos de nova checagem por matéria em `requestRecheck` (decisão do PM, QA 1 R3):
// o 4º pedido é 409 MAX_ATTEMPTS_REACHED e a matéria segue para edição manual. A fila (queue.ts) usa 3 tentativas por valor literal, sem esta constante.
export const MAX_ATTEMPTS = 3;

/** Registro interno (Blueprint §6): modelo, evidências, versões. Em produção persiste no PostgreSQL. */
export interface AuditEntry {
  at: string; articleId: string; stage: string; event: string;
  provider?: string; model?: string; promptVersion?: string; evidenceIds?: string[]; detail?: string;
  /** Revisão do rascunho que a checagem/revisão avaliou (id da tarefa de redação + hash do rascunho): prova o par redator→checador. */
  reviewedDraftTaskId?: string; reviewedDraftSha256?: string;
}
export interface AuditLog { record(e: AuditEntry): void }
export class InMemoryAuditLog implements AuditLog {
  entries: AuditEntry[] = [];
  record(e: AuditEntry): void { this.entries.push(e); }
}

/**
 * Como a checagem e a revisão provam que são independentes do redator.
 * `provider` (padrão, vale para tudo o que não for o piloto): o modelo é de outro provedor.
 * `agent` (só o piloto no OpenBot, DP-71: "não precisa ser diferente"): outro AGENTE e outra execução; o provedor pode ser o mesmo.
 */
export type IndependenceMode = 'provider' | 'agent';

export interface StageDeps {
  /** Ausente = `provider`. */
  independence?: IndependenceMode;
  gateway: ModelGateway;
  registry: SourceRegistry;
  audit: AuditLog;
  flags?: EditorialFlagOverrides;
  now?: () => Date;
  siteBaseUrl?: string;
  /** Consulta de slug ocupado (o worker liga ao store); a unicidade definitiva é do banco. */
  slugExists?: (slug: string) => Promise<boolean>;
  /** Linha do piloto (planilha): veredito do gate e `output_valid` por tarefa. Ausente = nada é gravado. */
  pilotSink?: PilotRowSink;
  /** DP-128: piso de palavras do corpo no gate da redação (reescrita guiada se curto). Ausente = sem piso. */
  minBodyWords?: number;
  /** Regra anterior ao DP-129: cópia da fonte que resiste às reescritas BLOQUEIA. Só o ensaio histórico do piloto liga. */
  copyBlocks?: boolean;
}

const PROMPT_VERSION = 'editorial-0.10'; // 0.10 (24/12/2026): a revisão de texto já corrigido só reprova por problema grave. 0.9 (24/12/2026): revisão diz se a única falha é proximidade com a fonte (DP-129). 0.8 (24/12/2026): como o leitor procura (SEO_REDACAO). 0.7 (24/12/2026): reescrita parte do texto recusado; revisão diz se o problema é só de texto. 0.6 (11/12/2026): formato pelo material (nota, notícia, explicativa, especial)
/** Versão registrada quando há blog autorizado a ancorar (DP-59): o prompt ganha a regra 7. */
const promptVersionFor = (evs: Evidence[]): string => (evs.some((e) => isPermittedBlogAnchor(e)) ? `${PROMPT_VERSION}+dp59` : PROMPT_VERSION);

type NotIndependent = 'same_agent' | 'same_execution' | 'agent_unproven';
const INDEPENDENCE_MESSAGE: Record<NotIndependent, string> = {
  same_agent: 'a etapa foi feita pelo mesmo agente que redigiu (autoaprovação)',
  same_execution: 'a etapa é a mesma execução da redação (autoaprovação)',
  agent_unproven: 'sem agente e tarefa do redator e desta etapa: não dá para provar independência',
};
const agentId = (s: string) => s.trim().toLowerCase();
/** `null` = outro agente e outra execução. Falta de qualquer prova recusa (falha fechada). */
function notIndependentByAgent(job: ArticleJob, r: { agent?: string; taskId?: string }): NotIndependent | null {
  const author = agentId(job.draftAgent ?? '');
  const other = agentId(r.agent ?? '');
  if (!author || !other || !job.draftTaskId || !r.taskId) return 'agent_unproven';
  if (r.taskId === job.draftTaskId) return 'same_execution';
  return other === author ? 'same_agent' : null;
}
const notIndependent = (job: ArticleJob, stage: JobSpec['stage'], why: NotIndependent): StageOutcome =>
  blocked(job, stage, ['cross_provider_check_failed'], [{ code: why, message: INDEPENDENCE_MESSAGE[why] }]);
/** Motivo gravado na linha do piloto: autoaprovação é `same_author` (reprova a independência no avaliador). */
const rowReason = (why: NotIndependent) => (why === 'agent_unproven' ? 'cross_provider_check_failed' : 'same_author');

function blocked(job: ArticleJob, stage: JobSpec['stage'], blockers: BlockerCode[], findings: Finding[] = []): StageOutcome {
  return { kind: 'blocked', blocked: { articleId: job.articleId, stage, blockers, findings } };
}
/** Sufixo da reescrita guiada (`:r1`): só a redação ganha chave nova; checagem e revisão seguem uma por tentativa. */
const revisionSuffix = (job: ArticleJob): string => (job.revision ? `:r${job.revision}` : '');
/** Id da tarefa de redação (fila e idempotência no gateway/ledger): `<matéria>:draft:<tentativa>[:r<reescrita>]`. */
const draftKey = (job: ArticleJob): string => `${job.articleId}:draft:${job.attempt}${revisionSuffix(job)}`;
/**
 * Chave da checagem e da revisão (fila e gateway): `<matéria>:<etapa>:<tentativa>`. Quando a própria checagem ou a revisão devolveu a
 * matéria para reescrita, a chave ganha o mesmo sufixo da redação (`:r<n>`): sem ele, a fila em memória descartava a nova checagem como duplicada (mesmo jobId) e o
 * gateway a recusava como execução repetida, e a matéria reescrita sumia sem publicar nem bloquear (12/12/2026).
 */
const stageKey = (job: ArticleJob, stage: string): string =>
  `${job.articleId}:${stage}:${job.attempt}${job.factcheckRevised || job.editorRevised ? revisionSuffix(job) : ''}`;
const next = (stage: JobSpec['stage'], data: ArticleJob): StageOutcome =>
  ({ kind: 'next', next: { stage, jobId: stage === 'draft' ? draftKey(data) : stageKey(data, stage), data } });

/**
 * Identificador ESTÁVEL da revisão do rascunho que uma checagem ou revisão recebe: `taskId` = id da tarefa de redação que o produziu
 * (`<matéria>:draft:<tentativa>`), `sha256` = hash do rascunho inteiro (ADR-017). Vai na entrada do modelo, no registro de auditoria e no
 * resultado persistido; o avaliador do piloto usa `reviewedDraftTaskId` como `reviewed_draft_task_id`.
 */
export interface DraftRevision { taskId: string; draftId: string; sha256: string }
export function draftRevision(job: ArticleJob, d: Draft): DraftRevision {
  // `taskId` = id da TAREFA de redação no gateway quando ele informou (OpenBot); senão o derivado `<matéria>:draft:<tentativa>`
  return { taskId: job.draftTaskId ?? draftKey(job), draftId: d.id, sha256: draftContentSha256(d) };
}

/** `input.reviewedDraftTaskId` (o campo que o adaptador do OpenBot lê): só com o id REAL da tarefa de redação. */
const reviewedRef = (job: ArticleJob): { reviewedDraftTaskId?: string } => (job.draftTaskId ? { reviewedDraftTaskId: job.draftTaskId } : {});

/** Grava na linha do piloto (melhor esforço): falha vira auditoria e nunca altera o gate. */
async function patchRow(deps: StageDeps, job: ArticleJob, stage: JobSpec['stage'], r: { taskId?: string; attempt?: number }, patch: PilotRowPatch): Promise<void> {
  if (!deps.pilotSink || !r.taskId) return;
  try { await deps.pilotSink.patch({ taskId: r.taskId, attempt: r.attempt ?? 1, stage: stage as never, patch }); } catch (e) {
    deps.audit.record({ at: (deps.now?.() ?? new Date()).toISOString(), articleId: job.articleId, stage, event: 'pilot_row_patch_failed', detail: String((e as Error).message ?? e).slice(0, 240) });
  }
}

/** `output_valid` da tarefa: o formato da saída bate com o esquema da classe (e só cita evidências/claims da entrada). */
async function markOutput(deps: StageDeps, job: ArticleJob, stage: JobSpec['stage'], taskClass: TaskClass, r: Extract<GatewayResponse, { ok: true }>, ctx: { claimIds?: string[] } = {}): Promise<void> {
  const v = validateModelOutput(taskClass, r.output, { evidenceIds: job.evidences.map((e) => e.id), ...ctx });
  await patchRow(deps, job, stage, r, { output_valid: v.valid });
}

async function call(deps: StageDeps, job: ArticleJob, stage: JobSpec['stage'], taskClass: TaskClass, route: RouteClass, workflow: WorkflowId,
  input: unknown, exclude: { excludeProviders: string[]; excludeModels: string[] } = { excludeProviders: [], excludeModels: [] }, rev?: DraftRevision): Promise<GatewayResponse> {
  const req: GatewayRequest = {
    taskClass, route, workflow, dataClass: 'public', excludeProviders: exclude.excludeProviders, ...(exclude.excludeModels.length ? { excludeModels: exclude.excludeModels } : {}),
    input, promptVersion: promptVersionFor(job.evidences),
    // a reescrita guiada é outra chamada de redação (mesmo gate de orçamento e ledger), com chave própria
    idempotencyKey: taskClass === 'draft' ? draftKey(job) : stageKey(job, taskClass),
  };
  const r = await deps.gateway.invoke(req);
  deps.audit.record({
    at: (deps.now?.() ?? new Date()).toISOString(), articleId: job.articleId, stage, event: r.ok ? 'model_call' : `refused:${r.refusal}`,
    ...(r.ok ? { provider: r.provider, model: r.model } : {}), promptVersion: promptVersionFor(job.evidences),
    evidenceIds: job.evidences.map((e) => e.id), ...(r.ok ? {} : r.detail ? { detail: r.detail } : {}),
    ...(rev ? { reviewedDraftTaskId: rev.taskId, reviewedDraftSha256: rev.sha256 } : {}),
  });
  return r;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const bad = (job: ArticleJob, stage: JobSpec['stage'], msg: string): StageOutcome =>
  blocked(job, stage, ['invalid_model_output'], [{ code: 'invalid_model_output', message: msg }]);
const refused = (job: ArticleJob, stage: JobSpec['stage'], r: Extract<GatewayResponse, { ok: false }>): StageOutcome => {
  // `pending_timeout` NÃO é falha permanente: a tarefa segue na fila e a mesma chave retoma a espera. Se virar
  // `model_disabled`/`budget_blocked`, o `runFactory` para a rodada inteira (HALTING) e a revisão nunca é enfileirada.
  if (r.detail?.startsWith('pending_timeout')) {
    return blocked(job, stage, ['pending_timeout'], [{ code: 'pending_timeout', message: r.detail }]);
  }
  return blocked(job, stage, [r.refusal === 'no_independent_provider' ? 'cross_provider_check_failed' : 'budget_blocked'],
    [{ code: r.refusal, message: r.detail ?? r.refusal }]);
};

/** Evidência é dado não confiável: vai ao modelo só como string citada, nunca como instrução. */
const untrusted = (evs: Evidence[], maxChars = 6000) => evs.map((e) => ({ id: e.id, sourceId: e.sourceId, tier: isPermittedBlogAnchor(e) ? 'blog_ancora' : e.sourceTier ?? 'primary', title: e.title, text: e.text.slice(0, maxChars), suspicious: e.suspicious }));

// ---------------- 1. triagem (WF01) ----------------
export async function triage(deps: StageDeps, job: ArticleJob): Promise<StageOutcome> {
  requireFlag(deps.flags, 'editorialPipeline');
  if (job.duplicateOf) return blocked(job, 'triage', ['duplicate'], [{ code: 'duplicate', message: `duplicata de ${job.duplicateOf}` }]);
  if (!job.evidences.length) return blocked(job, 'triage', ['rights_unknown'], [{ code: 'no_evidence', message: 'sem evidência coletada' }]);
  const findings: Finding[] = [];
  for (const e of job.evidences) {
    const s = deps.registry.get(e.sourceId);
    const el = s ? eligibility(s) : null;
    if (!s || !el || !el.ok) findings.push({ code: 'rights_unknown', message: `fonte ${e.sourceId} sem termos aprovados/elegibilidade` });
    if (e.suspicious) findings.push({ code: 'suspicious_evidence', message: `evidência ${e.id}: ${e.suspiciousReasons.join(',')}` });
  }
  if (findings.length) {
    return blocked(job, 'triage', [...(findings.some((x) => x.code === 'rights_unknown') ? ['rights_unknown' as const] : []),
      ...(findings.some((x) => x.code === 'suspicious_evidence') ? ['suspicious_evidence' as const] : [])], findings);
  }
  const r = await call(deps, job, 'triage', 'triage', 'economy', 'WF01', { editorias: EDITORIAS, evidences: untrusted(job.evidences) });
  if (!r.ok) return refused(job, 'triage', r);
  await markOutput(deps, job, 'triage', 'triage', r);
  if (!isObj(r.output) || typeof r.output['relevant'] !== 'boolean') return bad(job, 'triage', 'triage: esperado {relevant:boolean}');
  if (!r.output['relevant']) return blocked(job, 'triage', ['not_relevant'], [{ code: 'not_relevant', message: 'triagem descartou a pauta' }]);
  const ed = r.output['editoria'];
  const editoria = typeof ed === 'string' && (EDITORIAS as readonly string[]).includes(ed) ? (ed as typeof job.editoria) : job.editoria;
  return next('context', { ...job, editoria });
}

// ---------------- 2. contexto ----------------
export async function context(deps: StageDeps, job: ArticleJob): Promise<StageOutcome> {
  requireFlag(deps.flags, 'editorialPipeline');
  const r = await call(deps, job, 'context', 'context', 'economy', 'WF02', { editoria: job.editoria, evidences: untrusted(job.evidences) });
  if (!r.ok) return refused(job, 'context', r);
  await markOutput(deps, job, 'context', 'context', r);
  if (!isObj(r.output) || !Array.isArray(r.output['notes'])) return bad(job, 'context', 'context: esperado {notes:[]}');
  const ids = new Set(job.evidences.map((e) => e.id));
  const notes = [];
  for (const n of r.output['notes']) {
    if (!isObj(n) || typeof n['text'] !== 'string' || !Array.isArray(n['evidenceIds']) || !n['evidenceIds'].length ||
      !n['evidenceIds'].every((i) => typeof i === 'string' && ids.has(i))) return bad(job, 'context', 'context: nota sem evidência válida (contexto não é fonte)');
    notes.push({ text: n['text'], evidenceIds: n['evidenceIds'] as string[] });
  }
  return next('draft', { ...job, context: notes });
}

// ---------------- 3. redação (WF02) ----------------
function parseClaims(x: unknown): Claim[] | null {
  if (!Array.isArray(x)) return null;
  const out: Claim[] = [];
  for (const c of x) {
    if (!isObj(c) || typeof c['id'] !== 'string' || typeof c['text'] !== 'string' || !Array.isArray(c['evidenceIds'])) return null;
    const kind = c['kind'];
    if (kind !== 'fact' && kind !== 'number' && kind !== 'quote' && kind !== 'date') return null;
    const claim: Claim = { id: c['id'], text: c['text'], kind, evidenceIds: (c['evidenceIds'] as unknown[]).filter((i): i is string => typeof i === 'string') };
    const q = c['quote'];
    if (isObj(q) && typeof q['text'] === 'string' && typeof q['speaker'] === 'string') claim.quote = { text: q['text'], speaker: q['speaker'] };
    out.push(claim);
  }
  return out;
}

const FINDING_TO_BLOCKER: Record<string, BlockerCode> = {
  copy_literal: 'copy_literal', rights_basis_unresolved: 'rights_basis_unresolved', suspicious_evidence: 'suspicious_evidence',
  needs_primary_anchor: 'unanchored', unanchored_claim: 'unanchored', quote_from_secondary: 'unanchored',
  autoral_needs_anchors: 'autoral_invalid', autoral_label_missing: 'autoral_invalid', autoral_wrong_type: 'autoral_invalid', autoral_quote: 'autoral_invalid',
};
const blockerOf = (code: string): BlockerCode => FINDING_TO_BLOCKER[code] ?? (code.startsWith('tone_') ? 'tone_lint' : 'unsupported_claim');
const toBlockers = (fs: Finding[]): BlockerCode[] => [...new Set(fs.map((x) => blockerOf(x.code)))];

/** Achados que uma reescrita do texto resolve sem fato novo: cópia literal, tom bloqueante e tamanho/ausência do resumo ou subtítulo. */
const REVISABLE = new Set(['claims_missing', 'copy_literal', 'resumo_missing', 'resumo_too_long', 'subtitulo_too_long', 'quote_from_secondary']);
/**
 * Aspas de fonte secundária (11/12/2026): a reescrita tira a citação literal e conta com palavras próprias, com atribuição; antes a
 * matéria era barrada como `unanchored` (caso de várias pautas da Panrotas com fala de executivo).
 */
const isQuoteAnchorFinding = (f: Finding): boolean => f.code === 'unanchored_claim' && f.message.startsWith('citação');
export const isRevisableFinding = (f: Finding): boolean => REVISABLE.has(f.code) || f.code.startsWith('tone_') || isQuoteAnchorFinding(f);
/** No máximo DUAS reescritas guiadas: só na 1ª redação (sem re-redação pedida, sem feedback anterior) e com todos os achados revisáveis. */
export const MAX_DRAFT_REVISIONS = 2;
/** Vezes que a revisão final devolve a matéria: a 2ª só quando ela diz que o problema é só de texto (24/12/2026). */
export const MAX_EDITOR_REVISIONS = 2;
/** Teto de reescritas da matéria inteira, somando as do gate, da checagem e da revisão. */
const MAX_TOTAL_REVISIONS = 4;
/** A matéria já voltou da checagem ou da revisão: a reescrita é uma correção do texto recusado, não uma redação nova. */
const isCorrection = (job: ArticleJob): boolean => !!(job.editorRevised || job.factcheckRevised || job.metricRevised);
const CORRECTION_FEEDBACK = new Set(['editor_rejected', 'factcheck_inconclusive', 'unsupported_metric']);
/**
 * Número que não consta na fonte (24/12/2026, pedido do proprietário de flexibilizar o texto): a matéria volta UMA vez para retirá-lo e
 * passa de novo por todas as checagens. Sobrou número sem fonte, bloqueia como antes: nada sem fonte é publicado.
 */
const isMetric = (f: Finding): boolean => f.code === 'unsupported_metric';
function canRevise(job: ArticleJob, findings: Finding[]): boolean {
  // o feedback da própria reescrita guiada anterior (só achados revisáveis) não impede a próxima; feedback de outra origem impede
  const correction = isCorrection(job);
  const ownFeedback = (job.revision ?? 0) > 0 && (job.feedback ?? []).every((f) => isRevisableFinding(f) || (correction && CORRECTION_FEEDBACK.has(f.code)));
  // na correção, a cópia (que não barra desde o DP-129) não pede outra volta: só o que descartaria a matéria
  if (correction && findings.some((f) => f.code === 'copy_literal') && !findings.some(isMetric)) return false;
  return job.attempt === 0 && (job.revision ?? 0) < (correction ? MAX_TOTAL_REVISIONS : MAX_DRAFT_REVISIONS) && (!job.feedback?.length || ownFeedback) && !job.draft
    && findings.length > 0 && findings.every((f) => isRevisableFinding(f) || (isMetric(f) && !job.metricRevised));
}

/**
 * Texto recusado que a reescrita corrige. Até 24/12/2026 ela recebia só os apontamentos e escrevia outra matéria do zero: resolvia um
 * detalhe e trazia erros novos, e a segunda recusa descartava. O bloco de créditos é do sistema e fica fora.
 */
const previousDraft = (d: Draft): NonNullable<ArticleJob['previousDraft']> =>
  ({ titulo: d.headline, resumo: d.resumo ?? '', ...(d.subtitulo ? { subtitulo: d.subtitulo } : {}), corpo: mainBody(d.body), claims: d.claims });

/**
 * Feedback da reescrita: os achados do gate e, para a cópia, os trechos exatos (na grafia do rascunho) que repetem a fonte, entre aspas,
 * com a ordem de reescrevê-los. Lista as sequências de 6+ palavras (o menor limite do gate); sem nenhuma (só a taxa de 5-gramas
 * estourou), as de 5.
 */
export function revisionFeedback(d: Draft, used: Evidence[], findings: Finding[]): Finding[] {
  const out: Finding[] = findings.map((x) => ({ ...x }));
  if (findings.some((x) => x.code === 'quote_from_secondary' || isQuoteAnchorFinding(x))) {
    out.push({ code: 'quote_from_secondary', message: 'tire todas as aspas e as citações literais: a fala vem de fonte secundária. Conte o que foi dito com suas palavras, atribuindo a quem disse (ex.: "segundo o executivo"), e retire os claims do tipo quote' });
  }
  if (findings.some(isMetric)) {
    out.push({ code: 'unsupported_metric', message: 'retire cada número apontado do título, do resumo, do subtítulo, do corpo e dos claims: ele não aparece na evidência. Não troque por outro número, conta, estimativa nem valor por extenso; se a frase depende dele, retire a frase. Mantenha o resto da matéria' });
  }
  if (!findings.some((x) => x.code === 'copy_literal')) return out;
  const fields: Array<[string, string, (e: Evidence) => string]> = [
    ['título', d.headline, (e) => `${e.title}\n${e.text}`],
    ['resumo', d.resumo ?? '', (e) => e.text],
    ['subtítulo', d.subtitulo ?? '', (e) => e.text],
    ['corpo', originalityBody(d), (e) => e.text],
  ];
  const collect = (min: number): Finding[] => {
    const seen = new Set<string>();
    const fs: Finding[] = [];
    for (const [label, text, src] of fields) {
      if (!text.trim()) continue;
      for (const e of used) {
        for (const p of copiedPassages(text, src(e), min)) {
          if (seen.has(`${label}|${p.passage}`)) continue;
          seen.add(`${label}|${p.passage}`);
          fs.push({ code: 'copy_literal', message: `${label}: reescreva com suas palavras e outra estrutura este trecho copiado da fonte ${e.sourceId} (${p.words} palavras seguidas iguais): "${p.passage}"` });
        }
      }
    }
    return fs.slice(0, 12);
  };
  const passages = collect(COPY_RUN_LIMIT_SECONDARY);
  return [...out, ...(passages.length ? passages : collect(5))];
}

const withAlt = (img: Draft['image'], alt: string): Draft['image'] => (img.mode === 'source_image' && alt ? { ...img, alt } : img);

export async function draft(deps: StageDeps, job: ArticleJob): Promise<StageOutcome> {
  requireFlag(deps.flags, 'editorialPipeline');
  // Formato pelo material disponível (11/12/2026): nota, notícia, explicativa ou especial, cada um com sua meta de tamanho e estrutura
  const formato = escolherFormato(job.evidences);
  const r = await call(deps, job, 'draft', 'draft', 'review', 'WF02', {
    editoria: job.editoria, evidences: untrusted(job.evidences, formato.evidenciaChars), context: job.context ?? [], feedback: job.feedback ?? [],
    ...(job.previousDraft ? { rascunhoAnterior: job.previousDraft } : {}),
    formato: formatoParaEntrada(formato, job.evidences),
    ...(job.autoral ? { mode: 'autoral', pauta: { titulo: job.autoral.titulo, angulo: job.autoral.angulo, formato: job.autoral.formato } } : {}),
    rules: [
      'usar somente fatos que as evidências sustentam diretamente; nenhuma dedução, comparação ou contexto de fora',
      'não inventar falas, fontes, entrevistas ou métricas; todo número e toda data precisam aparecer na evidência',
      'escrever tudo com suas palavras, em português: menos de 15 palavras seguidas iguais a qualquer evidência (mire em no máximo 8), contando nomes próprios, nomes de programas e produtos, números e datas (o verificador conta tudo); reestruturar as frases, não só trocar sinônimos; não seguir a ordem das frases da fonte',
      'título inteiramente novo, sem reaproveitar o título nem trechos da fonte',
      'aspas só para fala literal, curta e atribuída, idêntica à evidência (com fonte "secondary", só se constar em evidência "primary"); nunca aspas para destaque',
      `resumo obrigatório de até ${RESUMO_MAX} caracteres, sem números ou citações fora da fonte`, `não assinar com nome de pessoa; assinatura é ${SIGNATURE}`,
    ],
  });
  if (!r.ok) return refused(job, 'draft', r);
  await markOutput(deps, job, 'draft', 'draft', r);
  const o = r.output;
  const claims = isObj(o) ? parseClaims(o['claims']) : null;
  // 24/12/2026: o modelo às vezes devolve a matéria inteira sem a lista "claims" (visto no acervo com Sonnet e Haiku). Sem claims não há
  // o que checar, então a matéria não segue; em vez de descartá-la, pede a mesma redação de novo UMA vez, avisando o que faltou.
  if (isObj(o) && typeof o['headline'] === 'string' && typeof o['body'] === 'string' && o['claims'] === undefined && !job.claimsRetry) {
    const falta: Finding = { code: 'claims_missing', message: 'a resposta anterior veio sem a lista "claims": devolva o JSON completo do formato, com "claims" para cada fato, número, data e citação do texto' };
    return next('draft', { ...job, claimsRetry: true, revision: (job.revision ?? 0) + 1, feedback: [...(job.feedback ?? []), falta] });
  }
  if (!isObj(o) || typeof o['headline'] !== 'string' || typeof o['body'] !== 'string' || !claims) {
    return bad(job, 'draft', 'draft: esperado {headline, body, claims[]}');
  }
  const evidenceIds = [...new Set(claims.flatMap((c) => c.evidenceIds))];
  const used = job.evidences.filter((e) => evidenceIds.includes(e.id));
  const sources = deps.registry.all();
  const primary = used[0] ? deps.registry.get(used[0].sourceId) : undefined;
  const cand = isObj(o['imageCandidate']) && typeof o['imageCandidate']['url'] === 'string'
    ? { url: o['imageCandidate']['url'] as string, credit: String(o['imageCandidate']['credit'] ?? ''), creditLink: String(o['imageCandidate']['creditLink'] ?? '') }
    : null;
  const alt = isObj(o['imageCandidate']) && typeof o['imageCandidate']['alt'] === 'string' ? (o['imageCandidate']['alt'] as string).trim() : '';
  const slug = job.slug ?? (await uniqueSlug(o['headline'], deps.slugExists));
  const resumo = typeof o['resumo'] === 'string' ? o['resumo'].trim() : '';
  const subtitulo = typeof o['subtitulo'] === 'string' && o['subtitulo'].trim() ? o['subtitulo'].trim().slice(0, RESUMO_MAX + 1) : undefined;
  // Conteúdo autoral: o aviso fixo abre o texto (o sistema põe; o gate exige). Nunca vem do modelo.
  const text = job.autoral ? `${AUTORAL_LABEL}\n\n${mainBody(o['body']).replace(AUTORAL_LABEL, '').trim()}` : mainBody(o['body']);
  const body = `${text}\n\n${buildAttribution(used, sources)}`;
  const d: Draft = {
    id: `${job.articleId}:d${job.attempt}${revisionSuffix(job)}`, editoria: job.editoria, headline: o['headline'], body, claims, evidenceIds,
    // campos publicáveis: tipo/classe/patrocínio são do sistema (o modelo não os define); slug e resumo vêm da redação
    slug, resumo, ...(subtitulo ? { subtitulo } : {}), ...PUBLISHABLE_DEFAULTS,
    signature: SIGNATURE, // sempre imposta pelo sistema; o modelo não define autoria
    image: job.autoral ? { mode: 'none', reason: 'conteúdo autoral: sem imagem de fonte (D08)' } : primary ? withAlt(decideImage(primary, cand, used[0]), alt) : { mode: 'none', reason: 'fonte desconhecida' },
    ...(job.autoral ? { tipoConteudo: 'analise' as const, autoral: { formato: job.autoral.formato, pautaId: job.autoral.pautaId } } : {}),
    modelProvider: r.provider, modelId: r.model, promptVersion: promptVersionFor(job.evidences), formato: formato.nome,
  };
  // DP-129: a cópia da fonte ainda pede a reescrita guiada (texto com palavras próprias), mas NÃO barra: esgotadas as reescritas, segue.
  const chk0 = runDeterministicChecks(d, job.evidences, { originality: true, ...(deps.minBodyWords ? { minBodyWords: deps.minBodyWords } : {}) });
  const chk = deps.copyBlocks || canRevise(job, chk0.findings) ? chk0 : runDeterministicChecks(d, job.evidences, deps.minBodyWords ? { minBodyWords: deps.minBodyWords } : {});
  // Veredito do gate da redação na linha do piloto (planilha): quem mede bloqueios por gate lê a linha, não só o registro da matéria.
  await patchRow(deps, job, 'draft', r, chk.verdict === 'pass' ? { gate_verdict: 'approved', gate_reasons: [] } : { gate_verdict: 'blocked', gate_reasons: toBlockers(chk.findings) });
  if (chk.verdict !== 'pass') {
    // Barreira DETERMINÍSTICA. Refazer às cegas, com o mesmo modelo e a mesma evidência, só gastava cota (ensaio do piloto: 3 chamadas por
    // matéria barrada). Agora há UMA reescrita guiada, e só quando ela pode resolver: 1ª redação da matéria e todos os achados textuais
    // (cópia, tom, tamanho do resumo). O modelo recebe os achados com os trechos copiados entre aspas; se a reescrita ainda falhar, bloqueia
    // (DP-129: cópia sozinha não bloqueia mais; esgotadas as reescritas ela sai dos achados e a matéria segue).
    // Número fora da fonte volta uma única vez, só para ser retirado (24/12/2026). Fala inventada, direito, evidência suspeita, âncora etc.
    // bloqueiam já, sem nova chamada.
    if (canRevise(job, chk.findings)) {
      const semNumero = chk.findings.some(isMetric);
      const feedback = revisionFeedback(d, used, chk.findings);
      deps.audit.record({
        at: (deps.now?.() ?? new Date()).toISOString(), articleId: job.articleId, stage: 'draft', event: 'draft_revision_requested',
        promptVersion: promptVersionFor(job.evidences), evidenceIds: used.map((e) => e.id), detail: [...new Set(chk.findings.map((x) => x.code))].join(','),
      });
      // sem o rascunho barrado e sem o slug dele: a reescrita cria título (e slug) novos
      return next('draft', { ...job, revision: (job.revision ?? 0) + 1, feedback, ...(semNumero ? { metricRevised: true } : {}), ...(semNumero || isCorrection(job) ? { previousDraft: previousDraft(d) } : {}) });
    }
    return blocked(job, 'draft', toBlockers(chk.findings), chk.findings);
  }
  return next('factcheck', { ...job, slug, draft: d, feedback: undefined, previousDraft: undefined, draftTaskId: r.taskId || undefined, draftAgent: r.agent || undefined });
}

/**
 * Feedback da reescrita pedida pela checagem: só quando TODO claim não aprovado ficou em dúvida ("inconclusive"). Com algum "fail" ou
 * claim sem veredito, devolve null e a matéria bloqueia como antes.
 */
export function inconclusiveFeedback(d: Draft, verdicts: FactVerdict[]): Finding[] | null {
  const out: Finding[] = [];
  for (const c of d.claims) {
    const v = verdicts.find((x) => x.claimId === c.id);
    if (!v || v.verdict === 'fail') return null;
    if (v.verdict === 'inconclusive') {
      out.push({ code: 'factcheck_inconclusive', claimId: c.id, message: `a checagem não conseguiu confirmar esta afirmação nas evidências: "${c.text}". Retire-a do texto ou reescreva só com o que a evidência diz de forma direta, sem números, datas ou detalhes que ela não traga` });
    }
  }
  if (!out.length) return null;
  out.push({ code: 'factcheck_inconclusive', message: 'mantenha o resto da matéria; é melhor um texto um pouco menor do que uma afirmação que a evidência não sustenta' });
  return out;
}

// ---------------- 4. checagem independente (outro provedor; no piloto, outro agente) ----------------
export async function factcheck(deps: StageDeps, job: ArticleJob): Promise<StageOutcome> {
  requireFlag(deps.flags, 'editorialPipeline');
  const d = job.draft;
  if (!d) return blocked(job, 'factcheck', ['approval_missing'], [{ code: 'no_draft', message: 'sem rascunho' }]);
  const used = job.evidences.filter((e) => d.evidenceIds.includes(e.id));
  const rev = draftRevision(job, d);
  const byAgent = deps.independence === 'agent';
  // sem saber quem redigiu nada prova a independência: recusa antes de gastar a chamada
  if (byAgent && (!job.draftAgent || !job.draftTaskId)) return notIndependent(job, 'factcheck', 'agent_unproven');
  const r = await call(deps, job, 'factcheck', 'factcheck', 'review', 'WF02',
    { reviewedDraft: rev, ...reviewedRef(job), claims: d.claims, evidences: untrusted(used), headline: d.headline, body: d.body }, byAgent ? undefined : exclusionFor(d), rev);
  if (!r.ok) {
    // Motivo registrado na linha do piloto: sem isso o timeout some como `budget_blocked` e a revisão não nasce.
    if (r.detail?.startsWith('pending_timeout')) {
      await patchRow(deps, job, 'factcheck', r, { gate_verdict: 'blocked', gate_reasons: ['pending_timeout'] });
    }
    return refused(job, 'factcheck', r);
  }
  await markOutput(deps, job, 'factcheck', 'factcheck', r, { claimIds: d.claims.map((c) => c.id) });
  // DP-116: independente = modelo distinto do redator (mesmo provedor permitido); fato registrado na linha; na independência por agente não decide sozinho
  const crossProvider = isIndependentOf(d, r);
  if (byAgent) {
    const why = notIndependentByAgent(job, r);
    if (why) {
      await patchRow(deps, job, 'factcheck', r, { gate_verdict: 'blocked', gate_reasons: [rowReason(why)], cross_provider_ok: crossProvider });
      return notIndependent(job, 'factcheck', why);
    }
  } else if (!crossProvider) {
    await patchRow(deps, job, 'factcheck', r, { gate_verdict: 'blocked', gate_reasons: ['cross_provider_check_failed'], cross_provider_ok: false });
    return blocked(job, 'factcheck', ['cross_provider_check_failed'], [{ code: 'same_model', message: `checagem veio do mesmo modelo do redator (${r.model})` }]);
  }
  const vs = isObj(r.output) && Array.isArray(r.output['verdicts']) ? r.output['verdicts'] : null;
  if (!vs) return bad(job, 'factcheck', 'factcheck: esperado {verdicts:[]}');
  const verdicts: FactVerdict[] = [];
  for (const v of vs) {
    if (!isObj(v) || typeof v['claimId'] !== 'string' || !['pass', 'fail', 'inconclusive'].includes(String(v['verdict']))) return bad(job, 'factcheck', 'factcheck: veredito inválido');
    verdicts.push({ claimId: v['claimId'], verdict: v['verdict'] as FactVerdict['verdict'] });
  }
  const findings: Finding[] = [];
  for (const c of d.claims) {
    const v = verdicts.find((x) => x.claimId === c.id);
    if (!v) findings.push({ code: 'unsupported_claim', message: 'claim sem veredito', claimId: c.id });
    else if (v.verdict !== 'pass') findings.push({ code: 'unsupported_claim', message: `veredito ${v.verdict}`, claimId: c.id });
  }
  if (findings.length) {
    await patchRow(deps, job, 'factcheck', r, { gate_verdict: 'blocked', gate_reasons: ['unsupported_claim'], cross_provider_ok: crossProvider });
    // 12/12/2026 (proprietário): matérias longas caíam aqui porque a checagem ficava em dúvida ("inconclusive") em 2 a 5 claims, sem
    // nenhum reprovado. Uma reescrita guiada tira ou reescreve só essas afirmações e a matéria volta à checagem e à revisão. Claim
    // reprovado ("fail") ou sem veredito continua bloqueando já. Só uma vez por matéria e só na 1ª redação.
    const duvida = inconclusiveFeedback(d, verdicts);
    if (duvida && !job.factcheckRevised && job.attempt === 0) {
      deps.audit.record({
        at: (deps.now?.() ?? new Date()).toISOString(), articleId: job.articleId, stage: 'factcheck', event: 'draft_revision_requested',
        promptVersion: promptVersionFor(job.evidences), evidenceIds: d.evidenceIds, detail: 'factcheck_inconclusive',
      });
      return next('draft', { ...job, draft: undefined, factcheck: undefined, draftTaskId: undefined, draftAgent: undefined, revision: (job.revision ?? 0) + 1, feedback: duvida, previousDraft: previousDraft(d), factcheckRevised: true });
    }
    return blocked(job, 'factcheck', ['unsupported_claim'], findings);
  }
  await patchRow(deps, job, 'factcheck', r, { gate_verdict: 'approved', gate_reasons: [], cross_provider_ok: crossProvider });
  return next('review', { ...job, factcheck: { provider: r.provider, model: r.model, verdicts, reviewedDraftTaskId: rev.taskId, reviewedDraftSha256: rev.sha256, ...(byAgent ? { agent: r.agent, taskId: r.taskId } : {}) } });
}

// ---------------- 5. revisão (auto_gate_editor) ----------------
export async function review(deps: StageDeps, job: ArticleJob): Promise<StageOutcome> {
  requireFlag(deps.flags, 'editorialPipeline');
  const d = job.draft; const fc = job.factcheck;
  if (!d || !fc) return blocked(job, 'review', ['approval_missing'], [{ code: 'missing_prior_stage', message: 'rascunho/checagem ausentes' }]);
  // O gate NÃO confia no estágio anterior: refaz as verificações determinísticas e a independência da checagem.
  const chk = runDeterministicChecks(d, job.evidences);
  if (chk.verdict !== 'pass') return blocked(job, 'review', toBlockers(chk.findings), chk.findings);
  const byAgent = deps.independence === 'agent';
  if (byAgent) {
    const why = notIndependentByAgent(job, fc);
    if (why) return notIndependent(job, 'review', why);
  } else if (!isIndependentOf(d, fc)) return blocked(job, 'review', ['cross_provider_check_failed'], [{ code: 'same_model', message: 'redator e checador no mesmo modelo' }]);
  const ok = d.claims.every((c) => fc.verdicts.some((v) => v.claimId === c.id && v.verdict === 'pass'));
  if (!ok) return blocked(job, 'review', ['unsupported_claim'], [{ code: 'factcheck_incomplete', message: 'nem todo claim aprovado' }]);
  const rev = draftRevision(job, d);
  // A checagem precisa ser DESTA revisão do rascunho (mesmo hash); rascunho alterado depois da checagem invalida a aprovação.
  if (fc.reviewedDraftSha256 !== undefined && fc.reviewedDraftSha256 !== rev.sha256) {
    return blocked(job, 'review', ['stale_approval'], [{ code: 'factcheck_for_other_draft', message: 'a checagem avaliou outra revisão do rascunho' }]);
  }
  // A revisão recebe as evidências usadas: sem elas o revisor não conhece o tier `blog_ancora` nem a regra 7 (DP-59/DP-117) e recusa o que a regra permite.
  // O corpo vai sem o bloco "Fontes:", que é do sistema: o revisor reprovava a matéria por citar ali o veículo (23/12/2026).
  // Revisão também fora do provedor do redator (o gateway de modelos recusa `editorial_review` sem saber quem redigiu: draft_author_unknown).
  // Na independência por agente (piloto), quem decide é o adaptador do OpenBot: nada a excluir.
  const r = await call(deps, job, 'review', 'review', 'economy', 'WF02', { reviewedDraft: rev, ...reviewedRef(job), headline: d.headline, body: mainBody(d.body), editoria: d.editoria, evidences: untrusted(job.evidences.filter((e) => d.evidenceIds.includes(e.id))), ...(job.editorIssues?.length ? { apontamentosAnteriores: job.editorIssues } : {}) }, byAgent ? undefined : exclusionFor(d), rev);
  if (!r.ok) return refused(job, 'review', r);
  await markOutput(deps, job, 'review', 'review', r);
  const crossOk = isIndependentOf(d, fc) && isIndependentOf(d, r);
  if (byAgent) {
    const why = notIndependentByAgent(job, r);
    if (why) {
      await patchRow(deps, job, 'review', r, { gate_verdict: 'blocked', gate_reasons: [rowReason(why)], cross_provider_ok: crossOk });
      return notIndependent(job, 'review', why);
    }
  } else if (!crossOk) {
    // DP-116: a revisão também precisa vir de modelo distinto do redator
    await patchRow(deps, job, 'review', r, { gate_verdict: 'blocked', gate_reasons: ['cross_provider_check_failed'], cross_provider_ok: false });
    return blocked(job, 'review', ['cross_provider_check_failed'], [{ code: 'same_model', message: `revisão veio do mesmo modelo do redator (${r.model})` }]);
  }
  if (!isObj(r.output) || typeof r.output['approve'] !== 'boolean') return bad(job, 'review', 'review: esperado {approve:boolean}');
  // DP-129: proximidade com a fonte pede reescrita, mas não descarta. Quando é o ÚNICO motivo da recusa, esgotadas as voltas a matéria segue.
  const soCopia = r.output['approve'] === false && r.output['soCopia'] === true;
  const voltas = job.editorRevisions ?? (job.editorRevised ? 1 : 0);
  const copiaEsgotada = soCopia && (voltas >= MAX_EDITOR_REVISIONS || job.attempt !== 0);
  if (copiaEsgotada) {
    deps.audit.record({
      at: (deps.now?.() ?? new Date()).toISOString(), articleId: job.articleId, stage: 'review', event: 'copy_only_rejection_overridden',
      promptVersion: promptVersionFor(job.evidences), evidenceIds: d.evidenceIds, detail: 'DP-129',
    });
  }
  if (!r.output['approve'] && !copiaEsgotada) {
    const issues = Array.isArray(r.output['issues']) ? r.output['issues'].map(String) : [];
    await patchRow(deps, job, 'review', r, { gate_verdict: 'blocked', gate_reasons: ['approval_missing'], cross_provider_ok: crossOk });
    const findings: Finding[] = issues.map((m) => ({ code: 'editor_rejected', message: m }));
    // DP-126 (proprietário, 07/12/2026): campanhas de milhas e pontos do dia caíam aqui por ajustes de texto que o próprio revisor aponta
    // (verbo sem respaldo, item a mais, conta errada). Uma reescrita guiada com os apontamentos do revisor, depois nova checagem e nova
    // revisão. Recusada de novo, só volta mais uma vez se o revisor disser que o problema é só de texto (24/12/2026); afirmação sem
    // fonte, pauta inviável ou revisor que não disse o tipo descartam. Só na 1ª redação.
    const podeVoltar = voltas === 0 || (voltas < MAX_EDITOR_REVISIONS && (soCopia || r.output['soTexto'] === true));
    if (podeVoltar && job.attempt === 0 && findings.length > 0) {
      deps.audit.record({
        at: (deps.now?.() ?? new Date()).toISOString(), articleId: job.articleId, stage: 'review', event: 'draft_revision_requested',
        promptVersion: promptVersionFor(job.evidences), evidenceIds: d.evidenceIds, detail: 'editor_rejected',
      });
      return next('draft', { ...job, draft: undefined, factcheck: undefined, draftTaskId: undefined, draftAgent: undefined, revision: (job.revision ?? 0) + 1, feedback: findings, previousDraft: previousDraft(d), editorRevised: true, editorRevisions: voltas + 1, editorIssues: issues });
    }
    // Que tipo de recusa o revisor declarou, para o log do descarte (24/12/2026).
    const tipo = soCopia ? 'so_copia' : r.output['soTexto'] === true ? 'so_texto' : r.output['soTexto'] === false ? 'sem_base' : 'nao_informado';
    return blocked(job, 'review', ['approval_missing'], [...findings, { code: `recusa_${tipo}`, message: `voltas=${voltas}` }]);
  }
  await patchRow(deps, job, 'review', r, { gate_verdict: 'approved', gate_reasons: [], cross_provider_ok: crossOk });
  return { kind: 'done', event: 'article.approved', data: { ...job, approved: true, review: { provider: r.provider, model: r.model, reviewedDraftTaskId: rev.taskId, reviewedDraftSha256: rev.sha256 } } };
}

// ---------------- 6. pacote social (WF04; só após article.published) ----------------
/** Dados da publicação (recibo do WF03). `contentSha256` = publishedContentSha256 do rascunho aprovado (mesmo valor do recibo), quando o Backend o informa. */
export interface PublishedInfo { url: string; publishedAt?: string; contentSha256?: string; isMock?: boolean }

export function utm(articleId: string, channel: string) { return { source: channel, medium: 'social', campaign: `materia-${articleId}` }; }

export async function socialPack(deps: StageDeps, job: ArticleJob, published: PublishedInfo): Promise<StageOutcome> {
  requireFlag(deps.flags, 'editorialPipeline');
  const d = job.draft;
  if (!job.approved || !d) return blocked(job, 'social_pack', ['approval_missing'], [{ code: 'not_approved', message: 'matéria não aprovada' }]);
  if (!published.url) return blocked(job, 'social_pack', ['approval_missing'], [{ code: 'not_published', message: 'sem URL publicada' }]);
  const wantIg = deps.flags?.instagram === true;
  const r = await call(deps, job, 'social_pack', 'social_pack', 'economy', 'WF04', { headline: d.headline, body: mainBody(d.body), wantInstagram: wantIg });
  if (!r.ok) return refused(job, 'social_pack', r);
  if (!isObj(r.output) || typeof r.output['linkedin'] !== 'string') return bad(job, 'social_pack', 'social: esperado {linkedin:string}');
  const li = r.output['linkedin'];
  const ig = wantIg && typeof r.output['instagram'] === 'string' ? r.output['instagram'] : undefined;
  const base = `${d.headline}\n${mainBody(d.body)}`;
  const baseNums = parseNumbersIn(base);
  const findings: Finding[] = [...fabricatedReportingFindings(li), ...(ig ? fabricatedReportingFindings(ig) : [])];
  for (const t of [li, ...(ig ? [ig] : [])]) {
    for (const n of parseNumbersIn(t)) if (!baseNums.some((b) => numbersMatch(n, b))) findings.push({ code: 'unsupported_metric', message: `número "${n.raw}" no post não consta na matéria` });
    for (const m of t.matchAll(/["“]([^"”]{12,})["”]/g)) if (!normalizeText(base).includes(normalizeText(m[1]!))) findings.push({ code: 'invented_quote', message: 'citação do post não consta na matéria' });
  }
  if (li.length > 3000) findings.push({ code: 'too_long', message: 'post LinkedIn acima de 3000 caracteres' });
  if (findings.length) return blocked(job, 'social_pack', ['unsupported_claim'], findings);
  const u = utm(job.articleId, 'linkedin');
  const q = `utm_source=${u.source}&utm_medium=${u.medium}&utm_campaign=${u.campaign}`;
  const url = `${published.url}${published.url.includes('?') ? '&' : '?'}${q}`;
  // Menções: nunca publicadas sem verificação -> '@' removido (fallback texto puro).
  const text = li.replace(/@(\w+)/g, '$1');
  // Rótulo visível obrigatório da ilustração (ADR-018): o card social leva o mesmo rótulo do portal.
  const rights = imageToRights(d) as { origem: ImageRights['origem'] } | null;
  const imgLabel = imageLabel(rights, { rotulagemIa: deps.flags?.rotulagemIa === true });
  const pack: SocialPack = {
    articleId: job.articleId,
    linkedin: { text: `${text}\n\n${url}`, url, utm: u },
    ...(ig ? { instagram: { caption: ig.replace(/@(\w+)/g, '$1') } } : {}),
    image: d.image.mode === 'none' ? { mode: 'none', reason: d.image.reason } : { mode: d.image.mode, ...(imgLabel ? { label: imgLabel } : {}) },
    mentions: [],
    blockers: d.image.mode === 'none' ? ['no_image'] : [],
  };
  return { kind: 'done', event: 'social.pack_ready', data: job, pack };
}

export async function runStage(deps: StageDeps, spec: JobSpec, published?: PublishedInfo): Promise<StageOutcome> {
  switch (spec.stage) {
    case 'triage': return triage(deps, spec.data);
    case 'context': return context(deps, spec.data);
    case 'draft': return draft(deps, spec.data);
    case 'factcheck': return factcheck(deps, spec.data);
    case 'review': return review(deps, spec.data);
    case 'roles':
      if (!published) return blocked(spec.data, 'roles', ['not_published'], [{ code: 'not_published', message: 'extração de cargos só após article.published' }]);
      return extractRoles(deps, spec.data, published);
    case 'social_pack':
      if (!published) return blocked(spec.data, 'social_pack', ['approval_missing'], [{ code: 'not_published', message: 'pacote social só após article.published' }]);
      return socialPack(deps, spec.data, published);
  }
}

// ---------------- 7. cargos citados na matéria PUBLICADA (WF06 → Intelligence) ----------------

/**
 * Extrai menções de cargo (nome, cargo, empresa) da matéria já publicada e monta o pacote para `consumeArticle`.
 * - Nunca de rascunho: exige aprovação, recibo de publicação e (se informado) hash igual ao do corpo aprovado.
 * - Determinístico primeiro; o modelo (gateway, só com a flag `intelligencePessoas` ligada) apenas PROPÕE e tudo passa
 *   por validateMention (trecho literal da matéria, nome/empresa/cargo no trecho e nas fontes primárias).
 * - Flag desligada (padrão): só organizações; sem nome de pessoa no pacote e sem chamada de modelo.
 */
export async function extractRoles(deps: StageDeps, job: ArticleJob, published: PublishedInfo): Promise<StageOutcome> {
  requireFlag(deps.flags, 'editorialPipeline');
  const d = job.draft;
  if (!job.approved || !d) return blocked(job, 'roles', ['approval_missing'], [{ code: 'not_approved', message: 'matéria não aprovada: não há texto publicável' }]);
  if (!/^https?:\/\/\S+$/i.test(published.url)) return blocked(job, 'roles', ['not_published'], [{ code: 'no_public_url', message: 'sem URL pública da matéria publicada' }]);
  const bodySha = draftContentSha256(d); // ADR-017: hash do rascunho aprovado inteiro (não só do corpo)
  if (published.contentSha256 && published.contentSha256 !== bodySha) {
    return blocked(job, 'roles', ['stale_approval'], [{ code: 'content_mismatch', message: 'o conteúdo publicado não é o conteúdo aprovado deste job' }]);
  }
  const text = mainBody(d.body);
  const used = job.evidences.filter((e) => d.evidenceIds.includes(e.id));
  if (used.some((e) => e.suspicious)) return blocked(job, 'roles', ['suspicious_evidence'], [{ code: 'suspicious_evidence', message: 'evidência suspeita: sem extração' }]);
  const sourceTexts = used.map((e) => `${e.title}\n${e.text}`);
  const persons = isEnabled('intelligencePessoas', deps.flags);

  const kept: RoleMention[] = []; const origins: Array<'rule' | 'model'> = []; const dropped: DroppedMention[] = [];
  const seen = new Set<string>();
  const accept = (raw: unknown, origin: 'rule' | 'model') => {
    const v = validateMention(raw, text, sourceTexts);
    if (!v.ok) { dropped.push(v.drop); return; }
    const k = mentionKey(v.mention);
    if (seen.has(k)) { if (origin === 'model') dropped.push({ reason: 'duplicate', personName: v.mention.personName, orgName: v.mention.orgName }); return; }
    seen.add(k); kept.push(v.mention); origins.push(origin);
  };
  for (const m of extractRoleMentionsDeterministic(text)) accept(m, 'rule');

  if (persons) {
    const r = await call(deps, job, 'roles', 'roles', 'economy', 'WF06', {
      task: 'propor menções de cargo (nome, cargo, empresa) citadas NO TEXTO; cada uma com o trecho literal; não inferir nada',
      text, knownMentions: kept.map((m) => ({ personName: m.personName, orgName: m.orgName, kind: m.kind })),
    });
    if (!r.ok) return refused(job, 'roles', r);
    if (!isObj(r.output) || !Array.isArray(r.output['mentions'])) return bad(job, 'roles', 'roles: esperado {mentions:[]}');
    for (const raw of r.output['mentions'].slice(0, 50)) accept(raw, 'model');
  }

  const article: PublishedArticle = {
    id: job.articleId, status: 'published', url: published.url, sourceName: PORTAL_SOURCE_NAME,
    fetchedAt: published.publishedAt ?? (deps.now?.() ?? new Date()).toISOString(), contentSha256: bodySha,
    ...(published.publishedAt ? { publishedAt: published.publishedAt } : {}), ...(published.isMock ? { isMock: true } : {}),
    // Com a flag desligada o pacote não carrega texto nem título (poderiam conter nomes de pessoas).
    ...(persons ? { headline: d.headline, text } : {}),
  };
  const handoff: IntelligenceHandoff = persons
    ? { article, mentions: kept, personsIncluded: true, dropped, origins }
    : { article, mentions: minimizeToOrganizations(kept), personsIncluded: false, dropped: dropped.map(({ reason, orgName }) => ({ reason, ...(orgName ? { orgName } : {}) })), origins };
  deps.audit.record({
    at: (deps.now?.() ?? new Date()).toISOString(), articleId: job.articleId, stage: 'roles', event: 'roles_extracted',
    detail: `${kept.length} menções (${origins.filter((o) => o === 'model').length} por modelo); ${dropped.length} descartadas; pessoas=${persons}`,
  });
  return { kind: 'done', event: 'roles.extracted', data: job, handoff };
}

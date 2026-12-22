import type { ArticleStatus } from '@ln/contracts';
import type { Claim, Draft, Evidence, Finding, TermsStatus, Source } from '../types';
import type { ArticleJob, BlockerCode, StageOutcome } from '../pipeline/jobs';
import type { CorrectionCase } from '../corrections/corrections';

/**
 * PORTA DE PERSISTÊNCIA do CMS editorial (contrato completo em docs/editorial-store-contract.md).
 * O Backend implementa sobre PostgreSQL e DEVE passar `runEditorialStoreContract` (ver `@ln/editorial/testing`).
 * `InMemoryEditorialStore` é a implementação de referência para testes; nenhum dado fictício é semeado.
 *
 * Regras de contrato (resumo):
 * - Todos os métodos são assíncronos.
 * - `get*` devolve `undefined` quando não existe. `put*` é UPSERT pela chave (substitui por inteiro, atômico).
 * - Valores são dados JSON puros (strings ISO para datas; sem Date/Map/funções). `undefined` pode ser descartado.
 * - Sem aliasing: alterar o objeto devolvido ou o objeto já entregue a `put*` NÃO altera o que está armazenado.
 * - `appendAudit` é somente-acréscimo e preserva a ordem de chegada; `listAudit` devolve tudo, em ordem.
 * - `list*` devolve todos os registros, sem duplicatas; a ordem NÃO é garantida (os handlers ordenam).
 */

export interface ReviewNote { at: string; userId: string; decision: 'confirm' | 'send_back' | 'block'; note: string }

export interface ArticleRecord {
  articleId: string;
  editoria: Draft['editoria'];
  status: ArticleStatus;
  draft?: Draft;
  evidences: Evidence[];
  factcheck?: { provider: string; model: string; verdicts: Array<{ claimId: string; verdict: 'pass' | 'fail' | 'inconclusive' }>; reviewedDraftTaskId?: string; reviewedDraftSha256?: string };
  /** Revisão final (auto_gate_editor): modelo e revisão do rascunho avaliada. */
  review?: { provider: string; model: string; reviewedDraftTaskId: string; reviewedDraftSha256: string };
  blockers: BlockerCode[];
  findings: Finding[];
  reviews: ReviewNote[];
  recheckCount: number;
  updatedAt: string;
  /** Preenchido por `applyPublication` quando o Backend publica (WF03) e devolve o recibo. */
  publication?: {
    receiptId: string; url: string;
    /** Data da PRIMEIRA publicação: nunca muda (articles.publicado_em). */
    publishedAt: string;
    contentSha256: string; slug?: string; isMock?: boolean;
    /** Última correção aplicada (quando status 'corrigido'). */
    correctedAt?: string;
    /** Versões anteriores (recibo + hash), da mais antiga para a mais nova. */
    previous?: Array<{ receiptId: string; contentSha256: string; at: string }>;
  };
  /**
   * Acervo retroativo (17/12/2026): matéria recuperada da fila de reavaliação sobre fato antigo. Publicada com `dataOriginal` (data do fato
   * na fonte) em articles.publicado_em, sem LinkedIn e sem disputar o topo da home. `origem`: 'acervo' (lote automático) ou 'reentrada'.
   */
  retroativa?: { dataOriginal: string; origem: 'acervo' | 'reentrada' };
  /** Avisos publicados no corpo (errata/resposta), em ordem. Avisos anteriores nunca saem. */
  notices?: Array<{ caseId: string; kind: 'erratum' | 'right_of_reply'; text: string; at: string }>;
}

/** Caso de correção/resposta + dados que o fluxo precisa guardar e que não pertencem à máquina de estados. */
export interface CorrectionRecord {
  case: CorrectionCase;
  /** Texto do requerente (dado NÃO confiável e pessoal): preservado sem alteração; nunca vai a modelo sem saneamento. */
  /** Slug público da matéria no momento da abertura (monta /noticia/{slug}). */
  articleSlug?: string;
  replyText?: string;
  /** Contato do requerente (dado pessoal, LGPD): usar só para o caso. */
  contact?: string;
  /** Texto corrigido proposto e claims que o sustentam (errata). */
  corrected?: string;
  claims?: Claim[];
  verification?: { by: string; at: string; method: string };
}

export interface AuditItem { at: string; userId: string | null; action: string; target: string; detail?: string }

/** Revisão humana de uma fonte (habilitação nunca é automática). */
export interface SourceReview {
  reviewer: string;
  at: string;
  termsStatus: Exclude<TermsStatus, 'pending'>;
  termsNote: string;
  urlVerified: boolean;
  robotsChecked: boolean;
  paywall: 'none' | 'login' | 'metered';
  /** Impressão digital da definição da fonte revisada (host, prefixo, URLs, termos). Muda a definição => revisão vencida. */
  fingerprint: string;
  /** DP-51: revisão IMPLÍCITA gravada pela habilitação direta do administrador (sem revisor independente); ausente = revisão formal. */
  direta?: boolean;
  /** DP-51: avisos de segurança que o administrador viu e aceitou ao habilitar (paywall/login, inacessível na pesquisa). */
  riscoAceito?: string[];
}

/** Estado mutável de uma fonte; o cadastro (seed) é imutável e `enabled` nunca vem dele. */
export interface SourceState {
  sourceId: string;
  enabled: boolean;
  termsStatus: TermsStatus;
  urlVerified: boolean;
  paywall: Source['paywall'];
  review: SourceReview | null;
  updatedAt: string;
  updatedBy: string;
}

/** Item de outbox por REFERÊNCIA (o worker relê a matéria do banco). Mesmo formato de packages/db outbox: queue, refId, idempotencyKey. */
export interface OutboxItem { queue: string; refId: string; idempotencyKey: string }

/**
 * Registro ATÔMICO de uma publicação: matéria `publicado` (com recibo), auditoria e item de outbox. Ou os três ficam
 * gravados, ou nenhum. Idempotente pela `outbox.idempotencyKey`: se a chave já existe, não faz NADA e devolve 'duplicate'.
 */
export interface PublicationCommit {
  article: ArticleRecord; audit: AuditItem; outbox: OutboxItem;
  /** Correção aplicada junto (ADR-019 §c.5): o caso avança para 'notice_published' na MESMA transação. */
  correction?: CorrectionRecord;
}
export type PublicationCommitStep = 'after_article' | 'after_audit' | 'after_outbox';

export interface EditorialStore {
  /**
   * UMA operação transacional (no PostgreSQL: uma transação): grava `commit.article` (upsert), acrescenta `commit.audit`,
   * insere `commit.outbox` e, se vier, grava `commit.correction` (upsert). A matéria pode estar `publicado` ou `corrigido`. Qualquer falha ⇒ a promessa rejeita e NADA fica gravado. Entrada inválida (matéria não
   * `publicado`, sem `publication`, campos vazios) rejeita sem efeito. Chave de outbox já existente ⇒ 'duplicate', sem efeito.
   */
  commitPublication(commit: PublicationCommit): Promise<{ outbox: 'enqueued' | 'duplicate' }>;
  listOutbox(): Promise<OutboxItem[]>;
  getArticle(id: string): Promise<ArticleRecord | undefined>;
  putArticle(r: ArticleRecord): Promise<void>;
  listArticles(): Promise<ArticleRecord[]>;
  /**
   * Só as matérias pedidas (status e/ou atualizadas a partir de um instante), filtradas no banco. Use no lugar de `listArticles` em
   * caminho automático: a tabela inteira, lida várias vezes por rodada, derrubava o worker por memória (incidente de 17/12/2026).
   * Opcional para lojas antigas: `articlesWhere` cai no filtro em memória.
   */
  listArticlesWhere?(q: ArticleQuery): Promise<ArticleRecord[]>;
  /**
   * As mesmas matérias de `listArticlesWhere`, entregues em lotes: só um lote fica na memória. Use quando a janela pedida cobre boa parte
   * da tabela (22/12/2026: 30 dias já eram 8 mil registros com texto, e a rodada passava do limite de memória do worker).
   */
  eachArticlesWhere?(q: ArticleQuery, cada: (lote: ArticleRecord[]) => void | Promise<void>): Promise<void>;
  /** Chaves de todas as evidências (id da matéria e URL canônica), sem texto. Opcional: `evidenceKeys` cai em `listArticles`. */
  listEvidenceKeys?(): Promise<Array<{ articleId: string; canonicalUrl: string }>>;
  /** Algum rascunho já usa este slug? Opcional: `slugTaken` cai em `listArticles`. */
  slugTaken?(slug: string): Promise<boolean>;
  /** Matérias cujo rascunho usa este slug (filtradas no banco). Opcional: `articlesWithSlug` cai em `listArticles`. */
  listArticlesWithSlug?(slug: string): Promise<ArticleRecord[]>;
  /**
   * Uma página da fila editorial (bloqueadas primeiro, depois as mais recentes), ordenada e cortada no banco, com o total do filtro.
   * Opcional: `queuePage` cai em `listArticles`.
   */
  listQueuePage?(q: QueueQuery): Promise<{ items: ArticleRecord[]; total: number }>;
  getCorrection(id: string): Promise<CorrectionRecord | undefined>;
  putCorrection(r: CorrectionRecord): Promise<void>;
  listCorrections(): Promise<CorrectionRecord[]>;
  getSourceState(sourceId: string): Promise<SourceState | undefined>;
  putSourceState(s: SourceState): Promise<void>;
  listSourceStates(): Promise<SourceState[]>;
  appendAudit(a: AuditItem): Promise<void>;
  listAudit(): Promise<AuditItem[]>;
  /**
   * Só as linhas das ações pedidas (e do alvo e a partir do instante, se dados), em ordem de chegada. Use no lugar de `listAudit` em
   * todo caminho que roda sozinho (rodada, leitura de fonte): a trilha inteira passa de centenas de MB (incidente de 17/12/2026).
   * Opcional para lojas antigas: `auditWhere` cai no filtro em memória.
   */
  listAuditWhere?(q: AuditQuery): Promise<AuditItem[]>;
  /**
   * Reserva uma vaga numa janela deslizante, contada na trilha (linhas com a mesma `action` e `target`). ATÔMICO entre instâncias:
   * com `max` vagas, N chamadas simultâneas nunca aprovam mais que `max`. Aprovada, grava a linha; recusada, não grava nada.
   */
  reserveRead(r: ReadReservation): Promise<{ allowed: boolean; used: number }>;
}

export interface ArticleQuery { statuses?: readonly ArticleRecord['status'][]; /** ISO 8601; inclui `updatedAt` >= isto. */ updatedSinceIso?: string }

export const matchesArticle = (a: ArticleRecord, q: ArticleQuery): boolean =>
  (!q.statuses || q.statuses.includes(a.status)) && (q.updatedSinceIso === undefined || Date.parse(a.updatedAt) >= Date.parse(q.updatedSinceIso));

export async function articlesWhere(store: EditorialStore, q: ArticleQuery): Promise<ArticleRecord[]> {
  if (q.statuses && q.statuses.length === 0) return [];
  if (store.listArticlesWhere) return store.listArticlesWhere(q);
  return (await store.listArticles()).filter((a) => matchesArticle(a, q));
}

/** Em lotes, sem segurar a lista inteira; loja sem lotes entrega um lote só. */
export async function eachArticlesWhere(store: EditorialStore, q: ArticleQuery, cada: (lote: ArticleRecord[]) => void | Promise<void>): Promise<void> {
  if (q.statuses && q.statuses.length === 0) return;
  if (store.eachArticlesWhere) return store.eachArticlesWhere(q, cada);
  await cada(await articlesWhere(store, q));
}

export async function evidenceKeys(store: EditorialStore): Promise<Array<{ articleId: string; canonicalUrl: string }>> {
  if (store.listEvidenceKeys) return store.listEvidenceKeys();
  return (await store.listArticles()).flatMap((a) => (Array.isArray(a.evidences) ? a.evidences : []).map((e) => ({ articleId: a.articleId, canonicalUrl: e.canonicalUrl })));
}

export async function slugTaken(store: EditorialStore, slug: string): Promise<boolean> {
  if (store.slugTaken) return store.slugTaken(slug);
  return (await store.listArticles()).some((a) => a.draft?.slug === slug);
}

/** Matérias com este slug no rascunho. Use no lugar de `listArticles` na publicação: a tabela inteira dentro da transação da
 *  publicação passava dos 90 s do worker e nenhuma matéria ia ao ar (21/12/2026). */
export async function articlesWithSlug(store: EditorialStore, slug: string): Promise<ArticleRecord[]> {
  if (store.listArticlesWithSlug) return store.listArticlesWithSlug(slug);
  return (await store.listArticles()).filter((a) => a.draft?.slug === slug);
}

export interface QueueQuery { status?: ArticleRecord['status']; editoria?: string; limit: number; offset: number }

const queueInMemory = (all: ArticleRecord[], q: QueueQuery): { items: ArticleRecord[]; total: number } => {
  const f = all
    .filter((r) => (!q.status || r.status === q.status) && (!q.editoria || r.editoria === q.editoria))
    .sort((x, y) => Number(y.status === 'bloqueado') - Number(x.status === 'bloqueado') || y.updatedAt.localeCompare(x.updatedAt) || x.articleId.localeCompare(y.articleId));
  return { items: f.slice(q.offset, q.offset + q.limit), total: f.length };
};

/** Página da fila do Studio. A tabela inteira (8,5 mil registros com texto) levava mais de 30 s para abrir a tela (22/12/2026). */
export async function queuePage(store: EditorialStore, q: QueueQuery): Promise<{ items: ArticleRecord[]; total: number }> {
  return store.listQueuePage ? store.listQueuePage(q) : queueInMemory(await store.listArticles(), q);
}

export interface AuditQuery { actions: readonly string[]; target?: string; /** ISO 8601 UTC; inclui linhas com `at` >= isto. */ sinceIso?: string }

export const matchesAudit = (a: AuditItem, q: AuditQuery): boolean =>
  q.actions.includes(a.action) && (q.target === undefined || a.target === q.target) && (q.sinceIso === undefined || a.at >= q.sinceIso);

/** Linhas filtradas da trilha: no banco quando a loja sabe filtrar, senão em memória. */
export async function auditWhere(store: EditorialStore, q: AuditQuery): Promise<AuditItem[]> {
  if (q.actions.length === 0) return [];
  if (store.listAuditWhere) return store.listAuditWhere(q);
  return (await store.listAudit()).filter((a) => matchesAudit(a, q));
}

export interface ReadReservation {
  action: string; target: string; atMs: number; max: number; windowMs: number;
  /** Recusa também quando há linha desta `action`, para o mesmo alvo, dentro da janela dela (pausa depois de 403/429). */
  unless?: { action: string; windowMs: number };
}

const copy = <T>(v: T): T => structuredClone(v);

const sleep0 = () => Promise.resolve();

export class InMemoryEditorialStore implements EditorialStore {
  private readonly articles = new Map<string, ArticleRecord>();
  private readonly corrections = new Map<string, CorrectionRecord>();
  private readonly sources = new Map<string, SourceState>();
  private readonly auditLog: AuditItem[] = [];
  private readonly outboxItems: OutboxItem[] = [];
  /** Só para teste: faz a PRÓXIMA commitPublication falhar no passo indicado (consome o gatilho). */
  private fault: PublicationCommitStep | null = null;
  armFault(step: PublicationCommitStep | null): void { this.fault = step; }
  private maybeFail(step: PublicationCommitStep): void {
    if (this.fault === step) { this.fault = null; throw new Error(`falha injetada em ${step}`); }
  }
  async listOutbox() { return this.outboxItems.map(copy); }
  async commitPublication(c: PublicationCommit): Promise<{ outbox: 'enqueued' | 'duplicate' }> {
    const a = c.article; const o = c.outbox;
    if (!a.articleId || (a.status !== 'publicado' && a.status !== 'corrigido') || !a.publication || !c.audit.action || !c.audit.target || !o.queue || !o.refId || !o.idempotencyKey) {
      throw new Error('commitPublication: entrada inválida');
    }
    if (c.correction && !c.correction.case.id) throw new Error('commitPublication: correção inválida');
    // Tudo é preparado em cópias; a aplicação ao estado real é UM bloco síncrono no fim (atômico).
    const article = copy(a); await sleep0(); this.maybeFail('after_article');
    const audit = copy(c.audit); await sleep0(); this.maybeFail('after_audit');
    const outbox = copy(o); await sleep0(); this.maybeFail('after_outbox');
    const correction = c.correction ? copy(c.correction) : undefined;
    if (this.outboxItems.some((i) => i.idempotencyKey === outbox.idempotencyKey)) return { outbox: 'duplicate' };
    this.articles.set(article.articleId, article);
    if (correction) this.corrections.set(correction.case.id, correction);
    this.auditLog.push(audit);
    this.outboxItems.push(outbox);
    return { outbox: 'enqueued' };
  }
  async getArticle(id: string) { const r = this.articles.get(id); return r ? copy(r) : undefined; }
  async putArticle(r: ArticleRecord) { this.articles.set(r.articleId, copy(r)); }
  async listArticles() { return [...this.articles.values()].map(copy); }
  async listArticlesWhere(q: ArticleQuery) { return [...this.articles.values()].filter((a) => matchesArticle(a, q)).map(copy); }
  async listEvidenceKeys() { return [...this.articles.values()].flatMap((a) => (Array.isArray(a.evidences) ? a.evidences : []).map((e) => ({ articleId: a.articleId, canonicalUrl: e.canonicalUrl }))); }
  async slugTaken(slug: string) { return [...this.articles.values()].some((a) => a.draft?.slug === slug); }
  async listArticlesWithSlug(slug: string) { return [...this.articles.values()].filter((a) => a.draft?.slug === slug).map(copy); }
  async listQueuePage(q: QueueQuery) { const p = queueInMemory([...this.articles.values()], q); return { items: p.items.map(copy), total: p.total }; }
  async getCorrection(id: string) { const r = this.corrections.get(id); return r ? copy(r) : undefined; }
  async putCorrection(r: CorrectionRecord) { this.corrections.set(r.case.id, copy(r)); }
  async listCorrections() { return [...this.corrections.values()].map(copy); }
  async getSourceState(id: string) { const r = this.sources.get(id); return r ? copy(r) : undefined; }
  async putSourceState(s: SourceState) { this.sources.set(s.sourceId, copy(s)); }
  async listSourceStates() { return [...this.sources.values()].map(copy); }
  async appendAudit(a: AuditItem) { this.auditLog.push(copy(a)); }
  async listAudit() { return this.auditLog.map(copy); }
  async listAuditWhere(q: AuditQuery) { return this.auditLog.filter((a) => matchesAudit(a, q)).map(copy); }
  async reserveRead(r: ReadReservation) {
    // sem await entre contar e gravar: atômico neste processo
    const recent = (action: string, windowMs: number) => this.auditLog.filter((a) => a.action === action && a.target === r.target && Date.parse(a.at) > r.atMs - windowMs).length;
    const used = recent(r.action, r.windowMs);
    if (used >= r.max || (r.unless && recent(r.unless.action, r.unless.windowMs) > 0)) return { allowed: false, used };
    this.auditLog.push({ at: new Date(r.atMs).toISOString(), userId: null, action: r.action, target: r.target });
    return { allowed: true, used: used + 1 };
  }
}

/** Aplica o resultado de um estágio do pipeline ao registro da matéria (hooks do worker do Backend). */
export async function applyOutcome(store: EditorialStore, job: ArticleJob, outcome: StageOutcome, at: string): Promise<ArticleRecord> {
  const prev = await store.getArticle(job.articleId);
  const base: ArticleRecord = prev ?? {
    articleId: job.articleId, editoria: job.editoria, status: 'rascunho', evidences: job.evidences, blockers: [], findings: [],
    reviews: [], recheckCount: 0, updatedAt: at,
  };
  const src = outcome.kind === 'next' ? outcome.next.data : outcome.kind === 'done' ? outcome.data : job;
  const rec: ArticleRecord = {
    ...base, editoria: src.editoria, evidences: src.evidences, updatedAt: at,
    ...(src.draft ? { draft: src.draft } : {}), ...(src.factcheck ? { factcheck: src.factcheck } : {}), ...(src.review ? { review: src.review } : {}),
  };
  if (outcome.kind === 'next') { rec.status = 'em_checagem'; rec.blockers = []; rec.findings = []; }
  else if (outcome.kind === 'done') { rec.status = outcome.event === 'article.approved' ? 'aprovado' : rec.status; rec.blockers = []; rec.findings = []; }
  else { rec.status = 'bloqueado'; rec.blockers = outcome.blocked.blockers; rec.findings = outcome.blocked.findings; }
  await store.putArticle(rec);
  return rec;
}

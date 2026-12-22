// EditorialStore em PostgreSQL (porta de @ln/editorial; contrato: packages/editorial/docs/editorial-store-contract.md).
// Registro inteiro em json (a porta troca o registro por inteiro; json e não jsonb para preservar a ordem das chaves); colunas escalares só para índice.
// UPSERT atômico por chave (last-writer-wins); auditoria em tabela somente-acréscimo lida por ORDER BY id.
// Limite conhecido: o PostgreSQL não guarda em json/jsonb o caractere NUL (U+0000); texto com NUL é recusado (a promessa rejeita).
import { randomUUID } from 'node:crypto';
import { asc, count, desc, sql } from 'drizzle-orm';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import {
  COLLECTOR_ROUND_ACTION, GOOD_ROUND_PREFIX,
  type ArticleQuery, type ArticleRecord, type AuditItem, type AuditQuery, type CorrectionRecord, type EditorialStore, type OutboxItem, type PublicationCommit, type PublicationCommitStep, type QueueQuery, type ReadReservation, type SourceState,
} from '@ln/editorial';

/** JSON puro: descarta undefined e garante que nada compartilhe referência com o chamador. */
// O Postgres aceita "\u0000" num campo json, mas qualquer ->> sobre a linha falha depois (22P05, "unsupported Unicode escape sequence")
// e derruba consultas da tabela inteira (slugTaken). Modelo que devolve NUL no texto (DeepSeek, 17/12/2026): o caractere sai antes de gravar.
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v).replace(/(?<!\\)\\u0000/g, '')) as T;

type Writer = Pick<Db, 'insert'>;

/** Registros por lote na leitura das chaves das evidências. */
export const EVIDENCE_KEYS_BATCH = 200;
/** O radar usa só os 400 primeiros caracteres do texto (SUMMARY_CHARS de @ln/intelligence); guardar mais é memória à toa. */
export const DIGEST_TEXT_CHARS = 400;
export interface EvidenceDigest { sourceId: string; url: string; canonicalUrl?: string; title: string; text?: string; publishedAt: string | null; fetchedAt: string }

async function upsertArticle(db: Writer, r: ArticleRecord): Promise<void> {
  const row = { articleId: r.articleId, status: r.status, editoria: r.editoria, updatedAt: new Date(r.updatedAt), record: plain(r) };
  await db.insert(schema.editorialArticle).values(row).onConflictDoUpdate({
    target: schema.editorialArticle.articleId,
    set: { status: row.status, editoria: row.editoria, updatedAt: row.updatedAt, record: row.record },
  });
}

async function upsertCorrection(db: Writer, r: CorrectionRecord): Promise<void> {
  const c = r.case;
  const row = { id: c.id, articleId: c.articleId, state: c.state, kind: c.kind, receivedAt: new Date(c.receivedAt), record: plain(r) };
  await db.insert(schema.editorialCorrection).values(row).onConflictDoUpdate({
    target: schema.editorialCorrection.id,
    set: { articleId: row.articleId, state: row.state, kind: row.kind, receivedAt: row.receivedAt, record: row.record },
  });
}

export class PgEditorialStore implements EditorialStore {
  constructor(private readonly db: Db) {}

  /** Só para teste: faz a PRÓXIMA commitPublication lançar no passo indicado, DENTRO da transação (consome o gatilho). */
  private fault: PublicationCommitStep | null = null;
  armFault(step: PublicationCommitStep | null): void {
    this.fault = step;
  }
  private maybeFail(step: PublicationCommitStep): void {
    if (this.fault === step) {
      this.fault = null;
      throw new Error(`falha injetada em ${step}`);
    }
  }

  /**
   * UMA transação: outbox (decide a idempotência), matéria publicada e auditoria. Chave de outbox já existente ⇒
   * 'duplicate' sem efeito (o INSERT ... ON CONFLICT DO NOTHING espera um commit concorrente e vê a linha dele).
   * Qualquer falha ⇒ rollback de tudo, inclusive o outbox. Entrada inválida rejeita antes de abrir a transação.
   */
  async commitPublication(c: PublicationCommit): Promise<{ outbox: 'enqueued' | 'duplicate' }> {
    const a = c.article;
    const o = c.outbox;
    if (!a.articleId || (a.status !== 'publicado' && a.status !== 'corrigido') || !a.publication || !c.audit.action || !c.audit.target || !o.queue || !o.refId || !o.idempotencyKey) {
      throw new Error('commitPublication: entrada inválida');
    }
    if (c.correction && !c.correction.case.id) throw new Error('commitPublication: correção inválida');
    return this.db.transaction(async (tx) => {
      const ins = await tx
        .insert(schema.outbox)
        .values({ id: randomUUID(), queue: o.queue, refId: o.refId, idempotencyKey: o.idempotencyKey })
        .onConflictDoNothing({ target: schema.outbox.idempotencyKey })
        .returning({ id: schema.outbox.id });
      if (ins.length === 0) return { outbox: 'duplicate' as const };
      this.maybeFail('after_outbox');
      await upsertArticle(tx, a);
      if (c.correction) await upsertCorrection(tx, c.correction); // o caso avança na MESMA transação (ADR-019 §c.5)
      this.maybeFail('after_article');
      await tx.insert(schema.editorialAudit).values({ at: c.audit.at, record: plain(c.audit) });
      this.maybeFail('after_audit');
      return { outbox: 'enqueued' as const };
    });
  }

  async listOutbox(): Promise<OutboxItem[]> {
    const rows = await this.db
      .select({ queue: schema.outbox.queue, refId: schema.outbox.refId, idempotencyKey: schema.outbox.idempotencyKey })
      .from(schema.outbox)
      .orderBy(asc(schema.outbox.createdAt), asc(schema.outbox.id));
    return rows;
  }

  async getArticle(id: string) {
    const [r] = await this.db.select({ record: schema.editorialArticle.record }).from(schema.editorialArticle).where(sql`${schema.editorialArticle.articleId} = ${id}`);
    return r ? (r.record as ArticleRecord) : undefined;
  }
  async putArticle(r: ArticleRecord) {
    await upsertArticle(this.db, r);
  }
  /** Só as matérias pedidas, filtradas pelas colunas (status, updated_at) no banco: incidente de memória de 17/12/2026. */
  async listArticlesWhere(q: ArticleQuery) {
    const t = schema.editorialArticle;
    if (q.statuses && q.statuses.length === 0) return [];
    return (await this.db.select({ record: t.record }).from(t).where(this.filtroDe(q))).map((r) => r.record as ArticleRecord);
  }
  private filtroDe(q: ArticleQuery) {
    const t = schema.editorialArticle;
    const conds = [sql`true`];
    if (q.statuses) conds.push(sql`${t.status} in (${sql.join(q.statuses.map((x) => sql`${x}`), sql`, `)})`);
    if (q.updatedSinceIso !== undefined) conds.push(sql`${t.updatedAt} >= ${new Date(q.updatedSinceIso)}`);
    return sql.join(conds, sql` and `);
  }
  /** Mesmo filtro, em lotes pela chave: só um lote de registros na memória por vez (22/12/2026). */
  async eachArticlesWhere(q: ArticleQuery, cada: (lote: ArticleRecord[]) => void | Promise<void>) {
    const t = schema.editorialArticle;
    if (q.statuses && q.statuses.length === 0) return;
    let after = '';
    for (;;) {
      const rows = await this.db.select({ id: t.articleId, record: t.record }).from(t)
        .where(sql`${this.filtroDe(q)} and ${t.articleId} > ${after}`).orderBy(asc(t.articleId)).limit(EVIDENCE_KEYS_BATCH);
      if (rows.length) await cada(rows.map((r) => r.record as ArticleRecord));
      if (rows.length < EVIDENCE_KEYS_BATCH) return;
      after = rows[rows.length - 1]!.id;
    }
  }
  /**
   * URL canônica de cada evidência, lida em lotes pela chave (só um lote de registros na memória por vez). Sem funções JSON no SQL: a
   * versão com json_array_elements falhou em produção (17/12/2026) com erro que o log não mostrava.
   */
  async listEvidenceKeys() {
    const t = schema.editorialArticle;
    const out: Array<{ articleId: string; canonicalUrl: string }> = [];
    let after = '';
    for (;;) {
      const rows = await this.db.select({ id: t.articleId, record: t.record }).from(t).where(sql`${t.articleId} > ${after}`).orderBy(asc(t.articleId)).limit(EVIDENCE_KEYS_BATCH);
      for (const r of rows) {
        const evs = (r.record as { evidences?: unknown } | null)?.evidences;
        if (Array.isArray(evs)) for (const e of evs) {
          const u = (e as { canonicalUrl?: unknown } | null)?.canonicalUrl;
          if (typeof u === 'string') out.push({ articleId: r.id, canonicalUrl: u });
        }
      }
      if (rows.length < EVIDENCE_KEYS_BATCH) return out;
      after = rows[rows.length - 1]!.id;
    }
  }
  /**
   * Só o que o radar e o monitor regulatório usam das evidências (fonte, links, título, começo do texto, datas), lido em lotes pela
   * chave. Antes liam a tabela inteira com rascunhos e textos completos a cada 15 min, por cima da rodada da Fábrica (17/12/2026).
   */
  async listEvidenceDigest(): Promise<Array<{ evidences: EvidenceDigest[] }>> {
    const t = schema.editorialArticle;
    const out: Array<{ evidences: EvidenceDigest[] }> = [];
    let after = '';
    for (;;) {
      const rows = await this.db.select({ id: t.articleId, record: t.record }).from(t).where(sql`${t.articleId} > ${after}`).orderBy(asc(t.articleId)).limit(EVIDENCE_KEYS_BATCH);
      for (const r of rows) {
        const evs = (r.record as { evidences?: unknown } | null)?.evidences;
        if (!Array.isArray(evs) || !evs.length) continue;
        out.push({ evidences: evs.filter((e): e is EvidenceDigest => !!e && typeof e === 'object').map((e) => ({
          sourceId: e.sourceId, url: e.url, ...(e.canonicalUrl !== undefined ? { canonicalUrl: e.canonicalUrl } : {}), title: e.title,
          ...(typeof e.text === 'string' ? { text: e.text.slice(0, DIGEST_TEXT_CHARS) } : {}), publishedAt: e.publishedAt, fetchedAt: e.fetchedAt,
        })) });
      }
      if (rows.length < EVIDENCE_KEYS_BATCH) return out;
      after = rows[rows.length - 1]!.id;
    }
  }
  async slugTaken(slug: string) {
    const t = schema.editorialArticle;
    // Sem `->`/`->>` no record: a coluna é `json` (texto), e um registro com \u0000 em QUALQUER linha derruba a consulta inteira
    // (22P05, acervo 17/12 15:55Z). Filtra pelo texto cru (não decodifica escapes) e confirma o draft.slug em JS.
    const rows = await this.db.select({ record: t.record }).from(t).where(sql`strpos(${t.record}::text, ${JSON.stringify(slug)}) > 0`);
    return rows.some((r) => (r.record as { draft?: { slug?: unknown } } | null)?.draft?.slug === slug);
  }
  async listArticlesWithSlug(slug: string) {
    const t = schema.editorialArticle;
    // mesmo filtro de texto cru do slugTaken (sem `->` no json: \u0000 em qualquer linha derrubaria a consulta); confirma em JS
    const rows = await this.db.select({ record: t.record }).from(t).where(sql`strpos(${t.record}::text, ${JSON.stringify(slug)}) > 0`);
    return rows.map((r) => r.record as ArticleRecord).filter((a) => a?.draft?.slug === slug);
  }
  /** Página da fila: filtro, ordem e corte pelas colunas; só os registros da página saem do banco. */
  async listQueuePage(q: QueueQuery) {
    const t = schema.editorialArticle;
    const conds = [sql`true`];
    if (q.status) conds.push(sql`${t.status} = ${q.status}`);
    if (q.editoria) conds.push(sql`${t.editoria} = ${q.editoria}`);
    const where = sql.join(conds, sql` and `);
    const [rows, [n]] = await Promise.all([
      this.db.select({ record: t.record }).from(t).where(where)
        .orderBy(sql`(${t.status} = 'bloqueado') desc`, desc(t.updatedAt), asc(t.articleId)).limit(q.limit).offset(q.offset),
      this.db.select({ n: count() }).from(t).where(where),
    ]);
    return { items: rows.map((r) => r.record as ArticleRecord), total: Number(n?.n ?? 0) };
  }
  async listArticles() {
    return (await this.db.select({ record: schema.editorialArticle.record }).from(schema.editorialArticle)).map((r) => r.record as ArticleRecord);
  }

  async getCorrection(id: string) {
    const [r] = await this.db.select({ record: schema.editorialCorrection.record }).from(schema.editorialCorrection).where(sql`${schema.editorialCorrection.id} = ${id}`);
    return r ? (r.record as CorrectionRecord) : undefined;
  }
  async putCorrection(r: CorrectionRecord) {
    await upsertCorrection(this.db, r);
  }
  async listCorrections() {
    return (await this.db.select({ record: schema.editorialCorrection.record }).from(schema.editorialCorrection)).map((r) => r.record as CorrectionRecord);
  }

  async getSourceState(sourceId: string) {
    const [r] = await this.db.select({ record: schema.editorialSourceState.record }).from(schema.editorialSourceState).where(sql`${schema.editorialSourceState.sourceId} = ${sourceId}`);
    return r ? (r.record as SourceState) : undefined;
  }
  async putSourceState(s: SourceState) {
    const row = { sourceId: s.sourceId, enabled: s.enabled, termsStatus: s.termsStatus, updatedAt: new Date(s.updatedAt), record: plain(s) };
    await this.db.insert(schema.editorialSourceState).values(row).onConflictDoUpdate({
      target: schema.editorialSourceState.sourceId,
      set: { enabled: row.enabled, termsStatus: row.termsStatus, updatedAt: row.updatedAt, record: row.record },
    });
  }
  async listSourceStates() {
    return (await this.db.select({ record: schema.editorialSourceState.record }).from(schema.editorialSourceState)).map((r) => r.record as SourceState);
  }

  /**
   * Horário da última rodada boa da coleta: uma linha, filtrada no banco (a rota pública não pode ler a trilha inteira).
   * O próprio banco cancela a consulta no prazo (`statement_timeout` só desta transação) e a conexão volta ao pool.
   */
  async lastGoodRoundAt(prazoMs = 2000): Promise<string | null> {
    const t = schema.editorialAudit;
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('statement_timeout', ${`${Math.trunc(prazoMs)}ms`}, true)`);
      const [r] = await tx.select({ at: t.at }).from(t)
        .where(sql`${t.record}->>'action' = ${COLLECTOR_ROUND_ACTION} and ${t.record}->>'userId' is null and starts_with(${t.record}->>'detail', ${GOOD_ROUND_PREFIX})`)
        .orderBy(desc(t.id)).limit(1);
      return r?.at ?? null;
    });
  }

  /**
   * Registros mais recentes das ações pedidas (do mais novo ao mais velho), feitos pelo sistema (sem usuário), com prazo no banco:
   * leitura da sonda pública da Fábrica (L-11). Só `action`, `at` e `detail` saem daqui.
   */
  async recentSystemAudit(actions: readonly string[], limit = 50, prazoMs = 2000): Promise<Array<{ action: string; at: string; detail?: string }>> {
    const t = schema.editorialAudit;
    if (actions.length === 0) return [];
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('statement_timeout', ${`${Math.trunc(prazoMs)}ms`}, true)`);
      const rows = await tx.select({ record: t.record }).from(t)
        .where(sql`${t.record}->>'action' in (${sql.join(actions.map((a) => sql`${a}`), sql`, `)}) and ${t.record}->>'userId' is null`)
        .orderBy(desc(t.id)).limit(Math.max(1, Math.min(500, Math.trunc(limit))));
      return rows.map((r) => {
        const a = r.record as AuditItem;
        return { action: a.action, at: a.at, ...(a.detail !== undefined ? { detail: a.detail } : {}) };
      });
    });
  }

  async appendAudit(a: AuditItem) {
    await this.db.insert(schema.editorialAudit).values({ at: a.at, record: plain(a) });
  }
  /**
   * Contar e gravar na mesma transação, depois de uma trava consultiva por alvo: outra instância só conta quando esta terminar.
   * Os horários são ISO 8601 em UTC (toISOString), então a comparação de texto segue a ordem do tempo.
   */
  async reserveRead(r: ReadReservation) {
    const t = schema.editorialAudit;
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${r.action}:${r.target}`}))`);
      if (r.unless) {
        const from = new Date(r.atMs - r.unless.windowMs).toISOString();
        const [stop] = await tx.select({ id: t.id }).from(t)
          .where(sql`${t.at} > ${from} and ${t.record}->>'action' = ${r.unless.action} and ${t.record}->>'target' = ${r.target}`)
          .limit(1);
        if (stop) return { allowed: false, used: 0 };
      }
      const since = new Date(r.atMs - r.windowMs).toISOString();
      const rows = await tx.select({ id: t.id }).from(t)
        .where(sql`${t.at} > ${since} and ${t.record}->>'action' = ${r.action} and ${t.record}->>'target' = ${r.target}`)
        .limit(r.max);
      if (rows.length >= r.max) return { allowed: false, used: rows.length };
      const item: AuditItem = { at: new Date(r.atMs).toISOString(), userId: null, action: r.action, target: r.target };
      await tx.insert(t).values({ at: item.at, record: plain(item) });
      return { allowed: true, used: rows.length + 1 };
    });
  }
  /** Só as linhas pedidas, filtradas no banco (a trilha inteira passa de centenas de MB: incidente de 17/12/2026). */
  async listAuditWhere(q: AuditQuery) {
    const t = schema.editorialAudit;
    if (q.actions.length === 0) return [];
    const conds = [sql`${t.record}->>'action' in (${sql.join(q.actions.map((a) => sql`${a}`), sql`, `)})`];
    if (q.target !== undefined) conds.push(sql`${t.record}->>'target' = ${q.target}`);
    if (q.sinceIso !== undefined) conds.push(sql`${t.at} >= ${q.sinceIso}`);
    return (await this.db.select({ record: t.record }).from(t).where(sql.join(conds, sql` and `)).orderBy(asc(t.id))).map((r) => r.record as AuditItem);
  }
  async listAudit() {
    return (await this.db.select({ record: schema.editorialAudit.record }).from(schema.editorialAudit).orderBy(asc(schema.editorialAudit.id))).map(
      (r) => r.record as AuditItem,
    );
  }
}

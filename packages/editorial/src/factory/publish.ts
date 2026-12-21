import type { EditorialFlagOverrides } from '../flags';
import { isEnabled } from '../flags';
import { isSimulatedContent, runDeterministicChecks } from '../rules/rules';
import { isIndependentOf } from '../rules/independence';
import { draftContentSha256 } from '../publishable';
import { publicArticleUrl } from '../api/published-lookup';
import { articlesWhere, type ArticleRecord, type EditorialStore } from '../api/store';
import { JANELA_REPETIDA_MS, materiaRepetida } from './repetida';

/**
 * Recibo → publicação pelas ROTAS OFICIAIS (a Fábrica nunca grava `articles` nem registra publicação por conta própria).
 * `PublishingPort` é implementada por quem chama as rotas (Studio/Backend); aqui só se orquestra e se confere:
 * gate refeito, hash do recibo = hash do rascunho aprovado, publicação confirmada no registro.
 * Flags: `publicacaoPortal` (publicação disparada pelo CMS/Studio); disparo por worker/agente exige TAMBÉM `publicacaoAutonoma`.
 * Desligadas (padrão): nada é emitido nem publicado; o relatório lista o que está aprovado e esperando.
 */

export type PortResult<T> = ({ ok: true } & T) | { ok: false; code: string; message: string };

export interface PublishingPort {
  /** POST /api/materias/{id}/recibos — devolve o recibo emitido sobre o rascunho aprovado do CMS editorial. */
  /** DP-116: o recibo registra o modelo que redigiu (draftModel) e os que checaram/revisaram (factcheckModel, reviewModel). */
  issueReceipt(input: { articleId: string; factcheckProvider: string | null; factcheckModel?: string | null; draftModel?: string | null; reviewModel?: string | null }): Promise<PortResult<{ receiptId: string; contentSha256: string }>>;
  /** POST /api/studio/editorial/articles/{id}/publication. */
  publish(input: { articleId: string; receiptId: string; url: string }): Promise<PortResult<{ outbox?: string }>>;
}

export interface PublishDeps {
  store: EditorialStore;
  port: PublishingPort;
  /** URL base do Portal (ex.: https://loyaltynews.example); a URL pública é `{base}/noticia/{slug}`. */
  siteBaseUrl: string;
  flags?: EditorialFlagOverrides;
  /** Quem dispara: 'studio' (pessoa com sessão) ou 'worker' (agente/worker: exige também publicacaoAutonoma). */
  trigger: 'studio' | 'worker';
  now?: () => Date;
}
export interface PublishRow { articleId: string; slug: string | null; outcome: 'published' | 'waiting_flag' | 'skipped' | 'failed'; code?: string; message?: string; receiptId?: string; url?: string }
export interface PublishReport { rows: PublishRow[]; flagsOk: boolean; haltedBy: string | null }

export async function publishApproved(deps: PublishDeps, opts: { maxArticles?: number; onlyIds?: readonly string[] } = {}): Promise<PublishReport> {
  // só as aprovadas, filtradas no banco: a tabela inteira na memória somava à rodada e ao radar e levava o worker ao vigia (17/12)
  const approved = (await articlesWhere(deps.store, { statuses: ['aprovado'] }))
    .filter((a) => !!a.draft && (!opts.onlyIds || opts.onlyIds.includes(a.articleId)))
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .slice(0, opts.maxArticles ?? Number.MAX_SAFE_INTEGER);
  const flagsOk = isEnabled('publicacaoPortal', deps.flags) && (deps.trigger === 'studio' || isEnabled('publicacaoAutonoma', deps.flags));
  const report: PublishReport = { rows: [], flagsOk, haltedBy: null };
  const agora = deps.now ? () => deps.now!().getTime() : Date.now;
  let publicadas: ArticleRecord[] | null = null;
  for (const rec of approved) {
    const draft = rec.draft!;
    const row: PublishRow = { articleId: rec.articleId, slug: draft.slug ?? null, outcome: 'skipped' };
    report.rows.push(row);
    if (!flagsOk) { row.outcome = 'waiting_flag'; row.message = deps.trigger === 'worker' ? 'exige publicacaoPortal e publicacaoAutonoma' : 'exige publicacaoPortal'; continue; }
    if (report.haltedBy) { row.message = `rodada interrompida: ${report.haltedBy}`; continue; }
    // conteúdo de ensaio (modelo simulado) nunca chega à porta: nem recibo, nem publicação
    if (isSimulatedContent(draft)) { row.outcome = 'failed'; row.code = 'simulated_content'; row.message = 'conteúdo SIMULADO não é publicável'; continue; }
    // gate refeito: o que foi aprovado ontem precisa continuar aprovável hoje (rascunho adulterado, checagem sem provedor distinto...)
    const chk = runDeterministicChecks(draft, rec.evidences, { notices: rec.notices?.map((n) => n.text) ?? [] });
    const fc = rec.factcheck;
    // DP-116: checagem (e revisão, quando registrada) de MODELO distinto do redator
    const independent = isIndependentOf(draft, fc) && (!rec.review || isIndependentOf(draft, rec.review));
    const allPass = !!fc && draft.claims.length > 0 && draft.claims.every((c) => fc.verdicts.some((v) => v.claimId === c.id && v.verdict === 'pass'));
    if (chk.verdict !== 'pass' || !independent || !allPass) {
      row.outcome = 'failed'; row.code = 'gate_failed'; row.message = chk.findings.map((f) => f.code).join(',') || 'checagem de fatos incompleta ou do mesmo modelo do redator';
      continue;
    }
    // notícia repetida (21/12/2026): a mesma pauta por outra fonte, dias depois, saía como matéria nova (TIM/GOL/LATAM, 15 e 16/12).
    // Só trava o automático; o que uma pessoa manda publicar no Studio sai
    if (deps.trigger === 'worker') {
      publicadas ??= await articlesWhere(deps.store, { statuses: ['publicado', 'corrigido'], updatedSinceIso: new Date(agora() - JANELA_REPETIDA_MS).toISOString() });
      const igual = publicadas.find((p) => p.articleId !== rec.articleId && materiaRepetida(rec, p));
      if (igual) {
        const message = `mesma notícia já publicada: ${igual.draft?.headline ?? igual.articleId}`;
        await deps.store.putArticle({ ...rec, status: 'bloqueado', blockers: ['duplicate'], findings: [...rec.findings, { code: 'duplicate', message }], updatedAt: new Date(agora()).toISOString() });
        row.outcome = 'failed'; row.code = 'duplicate'; row.message = message;
        continue;
      }
    }
    const expected = draftContentSha256(rec);
    const url = publicArticleUrl(deps.siteBaseUrl, draft.slug);
    const receipt = await deps.port.issueReceipt({
      articleId: rec.articleId, factcheckProvider: fc?.provider ?? null, factcheckModel: fc?.model ?? null, draftModel: draft.modelId ?? null, reviewModel: rec.review?.model ?? null,
    });
    if (!receipt.ok) { row.outcome = 'failed'; row.code = receipt.code; row.message = receipt.message; if (receipt.code === 'FEATURE_DISABLED') report.haltedBy = receipt.code; continue; }
    if (receipt.contentSha256 !== expected) {
      row.outcome = 'failed'; row.code = 'receipt_hash_mismatch'; row.message = 'o recibo emitido não cobre o rascunho aprovado (hash diferente)';
      report.haltedBy = 'receipt_hash_mismatch'; // sinal de projeção divergente: para a rodada em vez de publicar
      continue;
    }
    row.receiptId = receipt.receiptId; row.url = url;
    const pub = await deps.port.publish({ articleId: rec.articleId, receiptId: receipt.receiptId, url });
    if (!pub.ok) { row.outcome = 'failed'; row.code = pub.code; row.message = pub.message; if (pub.code === 'FEATURE_DISABLED') report.haltedBy = pub.code; continue; }
    // confirmação no registro editorial: só vale se a matéria realmente virou publicada com o MESMO hash
    const after = await deps.store.getArticle(rec.articleId);
    if (after?.status !== 'publicado' || after.publication?.contentSha256 !== expected) {
      row.outcome = 'failed'; row.code = 'not_confirmed'; row.message = 'a rota respondeu ok, mas o registro editorial não mostra a publicação esperada';
      report.haltedBy = 'not_confirmed';
      continue;
    }
    row.outcome = 'published';
  }
  return report;
}

// ------------------------------------------------------------------------------------------------------------------
// Cliente HTTP das rotas oficiais. O transporte (fetch com a sessão/credencial do operador) é injetado: este pacote não
// faz rede e não guarda credenciais.

export interface HttpRequest { method: 'GET' | 'POST'; path: string; body?: unknown }
export interface HttpResponse { status: number; body: unknown }
export type HttpTransport = (req: HttpRequest) => Promise<HttpResponse>;

const errOf = (r: HttpResponse): { code: string; message: string } => {
  const e = (r.body as { error?: { code?: string; message?: string } } | null)?.error;
  return { code: e?.code ?? `HTTP_${r.status}`, message: e?.message ?? `resposta ${r.status}` };
};

/** Caminhos das duas rotas (recibo e publicação). Padrão: as rotas oficiais do Studio, com sessão humana. */
export interface PublishingPaths { receipt(articleId: string): string; publication(articleId: string): string }
export const STUDIO_PUBLISHING_PATHS: PublishingPaths = {
  receipt: (id) => `/api/materias/${encodeURIComponent(id)}/recibos`,
  publication: (id) => `/api/studio/editorial/articles/${encodeURIComponent(id)}/publication`,
};
/**
 * Rotas de SERVIÇO da Fábrica autônoma (worker, sem pessoa): mesmo corpo e mesma lógica de recibo/publicação das oficiais, autenticadas por
 * segredo de servidor e limitadas a matéria da Fábrica, com publicacaoPortal E publicacaoAutonoma ligadas no servidor
 * (apps/web/app/api/servico/fabrica). Não passam pela sessão do Studio nem a afrouxam.
 */
export const SERVICE_PUBLISHING_PATHS: PublishingPaths = {
  receipt: (id) => `/api/servico/fabrica/materias/${encodeURIComponent(id)}/recibos`,
  publication: (id) => `/api/servico/fabrica/materias/${encodeURIComponent(id)}/publicacao`,
};

export function createServicePublishingPort(transport: HttpTransport): PublishingPort {
  return createHttpPublishingPort(transport, SERVICE_PUBLISHING_PATHS);
}

export function createHttpPublishingPort(transport: HttpTransport, paths: PublishingPaths = STUDIO_PUBLISHING_PATHS): PublishingPort {
  return {
    async issueReceipt({ articleId, factcheckProvider, factcheckModel, draftModel, reviewModel }) {
      const checker = factcheckModel ?? factcheckProvider;
      const redator = draftModel ? { redatorModelo: draftModel } : {};
      const checagens = [
        { tipo: 'fatos', resultado: 'aprovado', ...(checker ? { autorModelo: checker } : {}), ...redator },
        { tipo: 'direitos', resultado: 'aprovado' }, { tipo: 'editor', resultado: 'aprovado', ...(reviewModel ? { autorModelo: reviewModel, ...redator } : {}) }, { tipo: 'originalidade', resultado: 'aprovado' }, { tipo: 'classe_de_dado', resultado: 'aprovado' },
      ];
      const r = await transport({ method: 'POST', path: paths.receipt(articleId), body: { checagens } });
      if (r.status !== 200 && r.status !== 201) return { ok: false, ...errOf(r) };
      const data = (r.body as { data?: { id?: string; conteudoSha256?: string } } | null)?.data;
      if (!data?.id || !data.conteudoSha256) return { ok: false, code: 'bad_receipt_response', message: 'resposta de recibo sem id ou hash' };
      return { ok: true, receiptId: data.id, contentSha256: data.conteudoSha256 };
    },
    async publish({ articleId, receiptId, url }) {
      const r = await transport({ method: 'POST', path: paths.publication(articleId), body: { receiptId, url } });
      if (r.status !== 200 && r.status !== 201) return { ok: false, ...errOf(r) };
      return { ok: true };
    },
  };
}

import { createHash } from 'node:crypto';
import { ILLUSTRATION_CREDIT, ILLUSTRATION_LABEL, ILLUSTRATION_LABEL_AI, ImageRights } from '@ln/contracts';
import type { ImageDecision } from '../types';
import { makeIllustration } from '../publishable';
import { rasterInfo } from './image-size';
import type { RasterMime } from './image-size';
import { DEFAULT_ILLUSTRATION_MODEL } from './openrouter-image';
import type { IllustrationModel, ImageModelClient } from './openrouter-image';
import { buildIllustrationAlt, buildIllustrationPrompt, ILLUSTRATION_PROMPT_VERSION } from './prompt';
import type { IllustrationStorage } from './storage';

/**
 * Ilustração conceitual automática da matéria da fábrica (ADR-018): prompt seguro → orçamento (BudgetGate de @ln/modelops, teto de
 * US$ 50/mês) → modelo de imagem pela OpenRouter → biblioteca de mídia (Blob S3). Qualquer recusa ou falha devolve `null` e o Portal
 * mantém a placa da marca (imagemDoCard): a imagem NUNCA bloqueia a publicação e esta função nunca lança.
 */

/** O que a função lê da matéria. O `Draft` editorial encaixa (headline, editoria, tipoConteudo, slug). */
export interface IllustrationArticle {
  articleId?: string;
  slug?: string | null;
  headline: string;
  editoria: string;
  tipoConteudo?: string;
}

/**
 * Porta de orçamento: subconjunto estrutural do `BudgetGate` de @ln/modelops (o pacote editorial não importa modelops; a composição
 * em apps/workers passa o gate real, o mesmo ledger da fábrica). Tarefa `concept_image` do catálogo (rota image_fast, classe premium,
 * trilha image).
 */
export interface IllustrationBudget {
  reserve(input: {
    taskId: string; taskClass: 'premium'; lane: 'image'; route?: string; provider: string; model: string; escalation: boolean;
    amountUsd: number | null; at: Date; idempotencyKey?: string;
  }): Promise<{ ok: true; reservationId: string; amountMicro: number } | { ok: false; reason: string; detail: string }>;
  commit(reservationId: string, actualUsd: number, at: Date, generationId?: string): Promise<{ ok: boolean; detail: string }>;
  release(reservationId: string, reason: string, at: Date): Promise<{ ok: boolean; detail: string }>;
  markPending(reservationId: string, reason: string, at: Date): Promise<{ ok: boolean; detail: string }>;
}

export interface IllustrationDeps {
  images: ImageModelClient;
  budget: IllustrationBudget;
  storage: IllustrationStorage;
  now?: () => Date;
  /** Padrão: DEFAULT_ILLUSTRATION_MODEL (black-forest-labs/flux.2-klein-4b, ~US$ 0.014/imagem; reserva US$ 0.03). */
  model?: IllustrationModel;
  /** Provedor na conta do orçamento. Padrão: o prefixo do id do modelo (ex.: `black-forest-labs`). */
  budgetProvider?: string;
  /** Limite de bytes aceito pela biblioteca de mídia (5 MB). */
  maxBytes?: number;
  /** Observabilidade: um evento por tentativa (nunca leva chave, prompt ou bytes). */
  onOutcome?: (o: IllustrationOutcome) => void;
}

export const ILLUSTRATION_TASK = { taskId: 'concept_image', taskClass: 'premium', lane: 'image', route: 'image_fast' } as const;
/** Crédito exibível pedido: rótulo com menção a IA + crédito institucional. Ver nota em ArticleIllustration.credit. */
export const ILLUSTRATION_CREDIT_LINE = `${ILLUSTRATION_LABEL_AI} · ${ILLUSTRATION_CREDIT}` as const;
/** Tipos que recebem ilustração (o mesmo parecer editorial das placas do Portal, TIPOS_COM_ILUSTRACAO). */
export const ILLUSTRATED_CONTENT_TYPES: readonly string[] = ['noticia', 'flash', 'estudo'];
const MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<RasterMime, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export interface ArticleIllustration {
  url: string;
  width: number;
  height: number;
  mime: RasterMime;
  sha256: string;
  /** "Ilustração conceitual: …" em português, sem citar IA/ferramenta (D09; o gate checkImage confere). */
  alt: string;
  /**
   * Linha de crédito pedida: "Ilustração conceitual gerada por IA · Loyalty News". O CAMPO PERSISTIDO (`rights.credito`) é
   * `Loyalty News`: o contrato ImageRights exige o crédito institucional para ilustração gerada (ADR-018, D09). O Portal monta esta
   * mesma linha com o rótulo `imageLabel(img, { rotulagemIa: true })` + crédito quando a flag `rotulagemIa` estiver ligada.
   */
  credit: typeof ILLUSTRATION_CREDIT_LINE;
  /** Marca de imagem gerada: `rights.origem = 'ilustracao_gerada'` é o que faz o Portal mostrar o rótulo. */
  aiGenerated: true;
  /** Rótulo visível que o Portal mostra (imageLabel). */
  label: typeof ILLUSTRATION_LABEL;
  /** `imagem` da matéria (ImageRights validado): origem ilustracao_gerada, base gerada_ia, crédito Loyalty News. */
  rights: ImageRights;
  /** `Draft.image` (registro interno com generatedBy/promptVersion/promptSha256; nasce sem revisão humana). */
  decision: Extract<ImageDecision, { mode: 'conceptual' }>;
  model: string;
  costUsd: number;
  mediaId: string | null;
}

export type IllustrationOutcome =
  | { ok: true; illustration: ArticleIllustration }
  | { ok: false; reason: 'content_type_excluded' | 'budget_refused' | 'generation_failed' | 'invalid_image' | 'storage_failed' | 'internal_error'; detail: string };

const sha256 = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');

/** Chave de idempotência por matéria: a mesma matéria não é cobrada duas vezes (o gate recusa `duplicate_execution`). */
export function illustrationIdempotencyKey(a: IllustrationArticle): string {
  const base = a.articleId?.trim() || a.slug?.trim() || sha256(`${a.editoria}\n${a.headline}`).slice(0, 32);
  return `illustration:${base.replace(/~/g, '-')}`;
}

export async function generateArticleIllustration(article: IllustrationArticle, deps: IllustrationDeps): Promise<ArticleIllustration | null> {
  const o = await tryGenerateArticleIllustration(article, deps);
  return o.ok ? o.illustration : null;
}

/** Hook para a fábrica injetar: `illustrate(article)` → ilustração ou null (placa da marca). */
export function createIllustrateHook(deps: IllustrationDeps): (article: IllustrationArticle) => Promise<ArticleIllustration | null> {
  return (article) => generateArticleIllustration(article, deps);
}

export async function tryGenerateArticleIllustration(article: IllustrationArticle, deps: IllustrationDeps): Promise<IllustrationOutcome> {
  let out: IllustrationOutcome;
  try {
    out = await run(article, deps);
  } catch (e) {
    out = { ok: false, reason: 'internal_error', detail: e instanceof Error ? e.message.slice(0, 200) : 'erro' };
  }
  try { deps.onOutcome?.(out); } catch { /* observabilidade nunca derruba */ }
  return out;
}

async function run(article: IllustrationArticle, deps: IllustrationDeps): Promise<IllustrationOutcome> {
  const fail = (reason: Exclude<IllustrationOutcome, { ok: true }>['reason'], detail: string): IllustrationOutcome => ({ ok: false, reason, detail });
  const tipo = article.tipoConteudo ?? 'noticia';
  if (!ILLUSTRATED_CONTENT_TYPES.includes(tipo)) return fail('content_type_excluded', `tipo ${tipo} fica sem ilustração gerada`);
  if (!article.headline?.trim()) return fail('internal_error', 'matéria sem manchete');

  const now = deps.now ?? (() => new Date());
  const model = deps.model ?? DEFAULT_ILLUSTRATION_MODEL;
  const provider = deps.budgetProvider ?? model.id.split('/')[0] ?? model.id;
  const prompt = buildIllustrationPrompt(article);
  const alt = buildIllustrationAlt(article);

  // 1. orçamento ANTES da chamada: recusa ⇒ sem gasto, sem imagem
  const res = await deps.budget.reserve({
    taskId: ILLUSTRATION_TASK.taskId, taskClass: ILLUSTRATION_TASK.taskClass, lane: ILLUSTRATION_TASK.lane, route: ILLUSTRATION_TASK.route,
    provider, model: model.id, escalation: false, amountUsd: model.maxUsdPerImage, at: now(), idempotencyKey: illustrationIdempotencyKey(article),
  });
  if (!res.ok) return fail('budget_refused', `${res.reason}: ${res.detail}`);

  // 2. geração; conciliação conforme o que se sabe da cobrança
  const gen = await deps.images.generate({ prompt, model: model.id });
  if (!gen.ok) {
    if (gen.kind === 'no_charge') await deps.budget.release(res.reservationId, `recusa sem cobrança: ${gen.detail}`, now());
    else if (gen.kind === 'invalid_output') await deps.budget.commit(res.reservationId, gen.costUsd ?? model.maxUsdPerImage, now(), gen.generationId ?? undefined);
    else await deps.budget.markPending(res.reservationId, `resultado incerto: ${gen.detail}`, now());
    return fail('generation_failed', `${gen.kind}: ${gen.detail}`);
  }
  // custo real informado pela OpenRouter; sem ele, concilia pelo teto reservado (conservador: conta no limite de US$ 50)
  const costUsd = gen.costUsd ?? model.maxUsdPerImage;
  await deps.budget.commit(res.reservationId, costUsd, now(), gen.generationId ?? undefined);

  // 3. confere o arquivo pelo conteúdo (tipo e dimensões do cabeçalho, nunca do provedor)
  const info = rasterInfo(gen.bytes);
  if (!info) return fail('invalid_image', 'conteúdo não é PNG, JPEG ou WebP reconhecível');
  if (gen.bytes.length > (deps.maxBytes ?? MAX_BYTES)) return fail('invalid_image', `imagem com ${gen.bytes.length} bytes acima do limite do acervo`);
  const digest = sha256(gen.bytes);

  // 4. acervo de mídia (Blob S3); nome de arquivo sem dado de geração (D09)
  let stored;
  try {
    stored = await deps.storage.store({ bytes: gen.bytes, mime: info.mime, sha256: digest, filename: `ilustracao-${digest.slice(0, 16)}.${EXT[info.mime]}`, alt });
  } catch (e) {
    return fail('storage_failed', e instanceof Error ? e.message.slice(0, 200) : 'erro');
  }

  const decision = makeIllustration({ url: stored.url, alt, generatedBy: gen.model, promptVersion: ILLUSTRATION_PROMPT_VERSION, prompt });
  const rights = ImageRights.safeParse({ url: stored.url, origem: 'ilustracao_gerada', credito: ILLUSTRATION_CREDIT, baseDeDireito: 'gerada_ia', edicoes: [], textoAlternativo: alt });
  if (!rights.success) return fail('internal_error', `ImageRights inválido: ${rights.error.issues[0]?.message ?? ''}`);

  return {
    ok: true,
    illustration: {
      url: stored.url, width: info.width, height: info.height, mime: info.mime, sha256: digest, alt,
      credit: ILLUSTRATION_CREDIT_LINE, aiGenerated: true, label: ILLUSTRATION_LABEL,
      rights: rights.data, decision, model: gen.model, costUsd, mediaId: stored.mediaId,
    },
  };
}

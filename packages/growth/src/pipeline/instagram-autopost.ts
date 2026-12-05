import { createHash, randomUUID } from 'node:crypto';
import { EDITORIAS, ILLUSTRATION_CREDIT, resolveFlags, type FlagState } from '@ln/contracts';
import { MAX_HASHTAGS, SIGNATURE, validateCopy } from '../copy/engine';
import { CreativeRefusal } from '../creative/post';
import { renderSocialCard, type AutoralFormat, type SocialCardInput } from '../creative/social-cards';
import { growthFlagsFrom } from '../flags';
import { DraftMappingError, type UploadedMedia } from '../mlabs/create-post-draft';
import { instagramScheduledMapper } from '../mlabs/create-post-instagram';
import { WriteRefused } from '../mlabs/errors';
import { LIVE_ACK, LiveAdapterRefused, type McpTransport } from '../mlabs/live';
import { buildMcpHttpTransport } from '../mlabs/mcp-http-core.internal';
import type { PublishReceipt } from '../mlabs/port';
import { createSocialPublisher, PUBLISHER_SOCIAL, PublishRefused } from '../publisher/publisher';
import type { Article, CreativeAsset, Fact } from '../types';
import type { PipelineArticleRecord } from './linkedin-draft';
import { MediaUploadError, type PutBytes, type RasterizerPort, type UploadLedger } from './raster-upload';

// Auto-post no Instagram via mLabs quando uma matéria é PUBLICADA no portal (gancho `onPublished` da Fábrica), SEM aprovação humana.
// Fluxo: elegibilidade (flag `instagram`, pausa, patrocinado, correção, fonte real, link canônico) → card da marca 1080×1080
// (`renderSocialCard`, brandkit `approved`) → limite diário → reserva idempotente por matéria → PNG (rasterizador) → mídia ao mLabs
// (`publisher.uploadMedia`, canal instagram) → `create_post` AGENDADO para daqui a poucos minutos (o esquema do mLabs não tem
// "publicar agora": `scheduled` exige `scheduledAt` futuro) → registro do resultado.
// A escrita passa pelo ÚNICO caminho de publicação (`createSocialPublisher`, identidade `publisher_social`, flag lida a cada operação).
// Persistência: o mesmo `UploadLedger` durável do envio de mídia (tabela `growth_media_uploads`, `PgUploadLedger` em apps/workers),
// com chaves próprias `igpost:*` / `igpost-dia:*` (só hash da matéria, id opaco do mLabs e código de motivo; nada pessoal).
// NUNCA lança para o chamador (o caminho de publicação da matéria não pode quebrar por causa da rede social).

export const SITE_ORIGIN = 'https://www.loyaltynews.com.br';
const SITE_HOSTS = new Set(['www.loyaltynews.com.br', 'loyaltynews.com.br']);
export const DEFAULT_SOCIAL_MAX_DAILY = 3;
/** Atraso do agendamento: cobre as tentativas (backoff) sem a data virar passado no mLabs. */
export const DEFAULT_SCHEDULE_DELAY_MS = 10 * 60_000;
export const DEFAULT_RETRY_BACKOFF_MS: readonly number[] = [2_000, 8_000, 30_000];
const DAY_TIMEZONE = 'America/Sao_Paulo';

/** Matéria da Fábrica no momento da publicação (estrutural; um `ArticleRecord` de @ln/editorial é atribuível, conferido no teste). */
export type AutoPostArticle = Omit<PipelineArticleRecord, 'draft' | 'publication'> & {
  draft?: NonNullable<PipelineArticleRecord['draft']> & { slug?: string; autoral?: { formato: AutoralFormat } };
  publication?: NonNullable<PipelineArticleRecord['publication']> & { slug?: string; correctedAt?: string; previous?: unknown[] };
  /** Evidências coletadas: a "fonte real" de cada fato aprovado. */
  evidences?: { id: string; url: string; canonicalUrl?: string; suspicious?: boolean }[];
  /** Erratas/direito de resposta publicados: matéria com aviso não vai ao Instagram. */
  notices?: { kind: string }[];
};

export type AutoPostSkip =
  | 'pausado' | 'flags_invalidas' | 'flag_instagram_desligada' | 'materia_nao_publicada' | 'correcao' | 'patrocinado' | 'mock'
  | 'sem_fonte_real' | 'sem_rascunho' | 'sem_link_canonico' | 'regra_de_copy' | 'regra_de_criativo' | 'brandkit_nao_aprovado'
  | 'mlabs_nao_configurado' | 'duplicado' | 'limite_diario';

export type AutoPostResult =
  | { status: 'posted'; articleId: string; receipt: PublishReceipt; scheduledAt: string; attempts: number; caption: string }
  | { status: 'skipped'; articleId: string; reason: AutoPostSkip; detail?: string[] }
  | { status: 'failed'; articleId: string; reason: string; attempts: number };

/** Configuração do mLabs real. O transporte é entregue ao publicador e não sai dele. */
export interface AutoPostLive {
  transport: McpTransport;
  /** Perfil do mLabs (`ext_…`) com o canal Instagram conectado. */
  profileId: string;
  /** SVG → PNG (`rasterizeCreative` de `@ln/growth/raster`). */
  rasterizer: RasterizerPort;
  /** PUT dos bytes: só testes injetam; o padrão usa `fetch`. */
  putBytes?: PutBytes;
}

export interface AutoPostDeps {
  /** Registro DURÁVEL (produção: `PgUploadLedger`, tabela growth_media_uploads). Idempotência, limite diário, resultado e mídia. */
  ledger: UploadLedger;
  /** Sem `live`, nada é enviado: resultado `skipped/mlabs_nao_configurado`. */
  live?: AutoPostLive;
  /** Ambiente: LN_SOCIAL_PAUSED, LN_SOCIAL_MAX_DAILY, APP_ENV/LN_FLAGS_ON (flags). Padrão `process.env`. */
  env?: Record<string, string | undefined>;
  /** Estado das flags de produto. Padrão: `resolveFlags(env).state` (ADR-022), lido a cada operação. */
  flags?: () => FlagState;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  /** Espera entre tentativas (até 3 novas tentativas). */
  retryBackoffMs?: readonly number[];
  scheduleDelayMs?: number;
  /** Observador do resultado (log estruturado). Erro nele é ignorado. */
  onResult?: (r: AutoPostResult) => void;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Fatos aprovados (checagem `pass`) cujas evidências existem, têm URL http(s) pública e não são suspeitas. */
export function factsWithRealSource(rec: AutoPostArticle): Fact[] {
  const d = rec.draft;
  if (!d) return [];
  const ev = new Map((rec.evidences ?? []).map((e) => [e.id, e]));
  const verdict = new Map((rec.factcheck?.verdicts ?? []).map((v) => [v.claimId, v.verdict]));
  const out: Fact[] = [];
  for (const c of d.claims) {
    if (!['fact', 'number', 'date'].includes(c.kind) || verdict.get(c.id) !== 'pass') continue;
    const urls = c.evidenceIds.map((id) => ev.get(id)).filter((e) => e && !e.suspicious).map((e) => e!.canonicalUrl || e!.url).filter(isPublicUrl);
    if (urls.length) out.push({ text: c.text, source: urls[0]! });
  }
  return out;
}

function isPublicUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    const h = u.hostname.toLowerCase();
    return (u.protocol === 'https:' || u.protocol === 'http:') && h.includes('.') && !/\.(invalid|example|test|localhost|local|internal)$/.test(h) && !/^example\.(com|org|net)$/.test(h);
  } catch {
    return false;
  }
}

/** Link canônico da matéria no portal de produção (`/noticia/{slug}`). */
export function canonicalArticleUrl(rec: AutoPostArticle): string | null {
  const slug = rec.publication?.slug ?? rec.draft?.slug;
  if (slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 200) return `${SITE_ORIGIN}/noticia/${slug}`;
  try {
    const u = new URL(rec.publication?.url ?? '');
    if (u.protocol === 'https:' && SITE_HOSTS.has(u.hostname)) return `${SITE_ORIGIN}${u.pathname}`;
  } catch {
    /* sem URL */
  }
  return null;
}

/** 1 ou 2 frases do resumo da própria matéria (nenhuma palavra acrescentada; nunca corta no meio da frase). */
export function summaryLines(resumo: string, maxChars = 240): string {
  const t = resumo.replace(/\s+/g, ' ').trim();
  const sentences = t.split(/(?<=[.!?])\s+/).filter(Boolean);
  let out = sentences[0] ?? '';
  if (sentences[1] && out.length + 1 + sentences[1].length <= maxChars) out = `${out} ${sentences[1]}`;
  return out;
}

const TAGS_BY_EDITORIA: Record<string, string[]> = {
  mercado: ['#Fidelidade', '#Mercado'],
  programas: ['#ProgramasDeFidelidade', '#Fidelidade'],
  pontos: ['#Milhas', '#Pontos'],
  bancos: ['#Cartões', '#Fidelidade'],
  varejo: ['#Varejo', '#Cashback'],
  travel: ['#Viagens', '#Fidelidade'],
  tech: ['#LoyaltyTech', '#IA'],
  crm: ['#CRM', '#CX'],
  global: ['#Loyalty', '#Global'],
  regulacao: ['#Regulação', '#Dados'],
};

/** 3 hashtags (o motor de copy limita a `MAX_HASHTAGS`): as da editoria + #LoyaltyNews. */
export function hashtagsFor(editoriaSlug: string): string[] {
  return [...new Set([...(TAGS_BY_EDITORIA[editoriaSlug] ?? ['#Fidelidade']), '#LoyaltyNews'])].slice(0, MAX_HASHTAGS);
}

/**
 * Legenda em português: manchete, resumo (1–2 frases da própria matéria), editoria, link do portal com aviso de "link na bio"
 * (link na legenda do Instagram não é clicável), assinatura e hashtags. Validada pelo motor de copy (números só com fato com fonte,
 * gancho ≤ 210, ≤ 3 hashtags, sem autoria inventada).
 */
export function buildInstagramAutoCaption(input: { title: string; resumo: string; editoriaNome: string; editoriaSlug: string; url: string }): string {
  const lines = [input.title.trim(), ''];
  const summary = summaryLines(input.resumo);
  if (summary) lines.push(summary, '');
  lines.push(`Editoria: ${input.editoriaNome}`, `Leia a matéria completa em ${input.url} (link na bio)`, '', `${SIGNATURE} · ${hashtagsFor(input.editoriaSlug).join(' ')}`);
  return lines.join('\n');
}

interface Prepared {
  article: Article;
  card: CreativeAsset;
  imageRef: string;
  caption: string;
}

type Prep = { ok: true; value: Prepared } | { ok: false; reason: AutoPostSkip; detail?: string[] };

function prepare(rec: AutoPostArticle): Prep {
  const d = rec.draft;
  if (rec.status === 'corrigido' || rec.publication?.correctedAt || (rec.publication?.previous?.length ?? 0) > 0 || (rec.notices?.length ?? 0) > 0) {
    return { ok: false, reason: 'correcao' };
  }
  if (rec.status !== 'publicado' || !rec.publication?.receiptId) return { ok: false, reason: 'materia_nao_publicada', detail: [`status ${rec.status}`] };
  if (!d) return { ok: false, reason: 'sem_rascunho' };
  if (d.patrocinado || d.tipoConteudo === 'patrocinado' || d.rotuloPublieditorial?.trim()) return { ok: false, reason: 'patrocinado' };
  if (rec.publication.isMock) return { ok: false, reason: 'mock' };
  const facts = factsWithRealSource(rec);
  if (facts.length === 0) return { ok: false, reason: 'sem_fonte_real' };
  const url = canonicalArticleUrl(rec);
  if (!url) return { ok: false, reason: 'sem_link_canonico' };

  const editoriaNome = EDITORIAS.find((e) => e.slug === d.editoria)?.nome ?? d.editoria;
  const autoral = d.autoral?.formato ?? (d.tipoConteudo === 'analise' ? 'analise' : undefined);
  const base: SocialCardInput = {
    id: rec.articleId, title: d.headline, deck: d.subtitulo ?? d.resumo, editoria: editoriaNome, url, facts,
    gatesPassed: true, mock: false, ...(autoral ? { autoral: { formato: autoral } } : {}),
  };
  let card: CreativeAsset;
  try {
    card = renderSocialCard(base, { format: 'square' });
  } catch (e) {
    if (e instanceof CreativeRefusal) return { ok: false, reason: 'regra_de_criativo', detail: [e.rule] };
    throw e;
  }
  if (card.brandStatus !== 'approved') return { ok: false, reason: 'brandkit_nao_aprovado', detail: [`brandkit_${card.brandStatus}`] };
  const imageRef = `creative://${rec.articleId}/${sha(card.svg).slice(0, 16)}`;
  // O card é arte da própria marca (ilustração conceitual do brandkit): crédito "Loyalty News", que a assinatura já contém.
  const article: Article = { ...base, approvedImage: { ref: imageRef, credit: ILLUSTRATION_CREDIT } };
  const caption = buildInstagramAutoCaption({ title: d.headline, resumo: d.resumo, editoriaNome, editoriaSlug: d.editoria, url });
  const violations = validateCopy(caption, article, [], { requireLink: false });
  if (caption.length > 2200) violations.push({ rule: 'texto_longo', detail: `${caption.length} > 2200` });
  if (violations.length) return { ok: false, reason: 'regra_de_copy', detail: violations.map((v) => v.rule) };
  return { ok: true, value: { article, card, imageRef, caption } };
}

/** Erros determinísticos (regra, flag, identidade, resposta fora do esperado): repetir não muda nada. Usado também pelo auto-post do LinkedIn. */
function isPermanent(e: unknown): boolean {
  if (e instanceof PublishRefused || e instanceof LiveAdapterRefused || e instanceof WriteRefused || e instanceof DraftMappingError) return true;
  if (e instanceof MediaUploadError) return ['criativo_mock', 'raster_invalido', 'tamanho_acima_do_limite'].includes(e.reason);
  return e instanceof Error && e.name === 'RasterRefusal';
}

/** Código curto do motivo de uma falha (sem mensagem livre, sem segredo). Usado também pelo auto-post do LinkedIn. */
function reasonOf(e: unknown): string {
  if (e instanceof PublishRefused) return `recusado:${e.reason}`;
  if (e instanceof LiveAdapterRefused || e instanceof WriteRefused || e instanceof DraftMappingError || e instanceof MediaUploadError) return `${e.name}:${e.reason}`;
  if (e instanceof Error && 'reason' in e && typeof (e as { reason: unknown }).reason === 'string') return `${e.name}:${(e as { reason: string }).reason}`;
  return e instanceof Error ? e.name : 'erro';
}

export { isPermanent as autoPostIsPermanent, reasonOf as autoPostReasonOf };

/** Dia civil em São Paulo (AAAA-MM-DD): a janela do limite diário. */
export function saoPauloDay(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: DAY_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function maxDailyFrom(env: Record<string, string | undefined>): number {
  const raw = env.LN_SOCIAL_MAX_DAILY?.trim();
  if (!raw || !/^\d{1,3}$/.test(raw)) return DEFAULT_SOCIAL_MAX_DAILY;
  return Number(raw);
}

/**
 * Cria o post do Instagram de UMA matéria recém-publicada. Idempotente por id da matéria (registro durável), com limite diário
 * (`LN_SOCIAL_MAX_DAILY`, padrão 3), pausa (`LN_SOCIAL_PAUSED=1`) e a flag de produto `instagram` (contracts). Falha do mLabs:
 * até 3 novas tentativas com espera crescente; depois registra a falha. NUNCA lança.
 */
export async function postPublishedArticle(rec: AutoPostArticle, deps: AutoPostDeps): Promise<AutoPostResult> {
  const articleId = typeof rec?.articleId === 'string' ? rec.articleId : '';
  let result: AutoPostResult;
  try {
    result = await run(rec, deps);
  } catch (e) {
    result = { status: 'failed', articleId, reason: `erro_interno:${reasonOf(e)}`, attempts: 0 };
  }
  try {
    deps.onResult?.(result);
  } catch {
    /* observador não interfere */
  }
  return result;
}

async function run(rec: AutoPostArticle, deps: AutoPostDeps): Promise<AutoPostResult> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => new Date());
  const articleId = rec.articleId;
  const skip = (reason: AutoPostSkip, detail?: string[]): AutoPostResult => ({ status: 'skipped', articleId, reason, ...(detail?.length ? { detail } : {}) });

  if (env.LN_SOCIAL_PAUSED?.trim() === '1') return skip('pausado');
  const flagState = deps.flags ?? (() => resolveFlags(env).state);
  let state: FlagState;
  try {
    state = flagState();
  } catch {
    return skip('flags_invalidas');
  }
  if (!state.instagram) return skip('flag_instagram_desligada');

  const prep = prepare(rec);
  if (!prep.ok) return skip(prep.reason, prep.detail);
  const { article, card, imageRef, caption } = prep.value;
  const live = deps.live;
  if (!live) return skip('mlabs_nao_configurado');

  const ledger = deps.ledger;
  const h = sha(articleId).slice(0, 40);
  const claimKey = `igpost:${h}`;
  if (await ledger.get(claimKey)) return skip('duplicado');

  // Limite diário: uma vaga por matéria (`igpost-dia:<dia>:<n>`); a primeira gravação vence, então execuções paralelas não passam do teto.
  const max = maxDailyFrom(env);
  const at = now().toISOString();
  const day = saoPauloDay(now());
  let slotKey: string | null = null;
  let slotIsNew = false;
  for (let n = 1; n <= max && !slotKey; n++) {
    const key = `igpost-dia:${day}:${n}`;
    const kept = await ledger.putIfAbsent(key, { imageId: h, at });
    if (kept.imageId === h) {
      slotKey = key;
      slotIsNew = kept.at === at;
    }
  }
  if (!slotKey) return skip('limite_diario', [`${max}/dia`]);

  // Reserva da matéria: só quem gravou o próprio token segue (a reserva fica para sempre: a matéria nunca é postada duas vezes).
  const token = `reservado-${randomUUID()}`;
  const claimed = await ledger.putIfAbsent(claimKey, { imageId: token, at });
  if (claimed.imageId !== token) {
    if (slotIsNew) await ledger.delete(slotKey);
    return skip('duplicado');
  }

  const scheduledAt = new Date(now().getTime() + (deps.scheduleDelayMs ?? DEFAULT_SCHEDULE_DELAY_MS)).toISOString();
  const uploads: Record<string, UploadedMedia> = {};
  const growthFlags = () => growthFlagsFrom(flagState());
  const publisher = createSocialPublisher({
    mode: 'live',
    transport: live.transport,
    liveAck: LIVE_ACK,
    actor: PUBLISHER_SOCIAL,
    flags: growthFlags,
    payloadMapper: instagramScheduledMapper({ profileId: live.profileId, uploads, scheduledAt, now: () => now().toISOString() }),
    media: { rasterizer: live.rasterizer, putBytes: live.putBytes, ledger },
    now: () => now().toISOString(),
  });

  const backoff = deps.retryBackoffMs ?? DEFAULT_RETRY_BACKOFF_MS;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const idempotencyKey = `${articleId}:instagram:auto:v1`;
  let lastReason = 'erro';
  let attempts = 0;
  for (let i = 0; i <= Math.min(3, backoff.length); i++) {
    if (i > 0) await sleep(backoff[i - 1]!);
    attempts += 1;
    try {
      // a kill switch e a flag valem também entre tentativas
      if ((deps.env ?? process.env).LN_SOCIAL_PAUSED?.trim() === '1') {
        lastReason = 'pausado_durante_envio';
        break;
      }
      if (!uploads[imageRef]) uploads[imageRef] = await publisher.uploadMedia(PUBLISHER_SOCIAL, card, imageRef, 'instagram');
      const receipt = await publisher.publish(PUBLISHER_SOCIAL, { article, channel: 'instagram', text: caption, mentions: [], idempotencyKey, imageRef, scheduleAt: scheduledAt });
      await ledger.putIfAbsent(`${claimKey}:ok`, { imageId: receipt.id.slice(0, 200), at: now().toISOString() });
      return { status: 'posted', articleId, receipt, scheduledAt, attempts, caption };
    } catch (e) {
      lastReason = reasonOf(e);
      if (isPermanent(e)) break;
    }
  }
  await ledger.putIfAbsent(`${claimKey}:falha`, { imageId: lastReason.slice(0, 200), at: now().toISOString() }).catch(() => undefined);
  return { status: 'failed', articleId, reason: lastReason, attempts };
}

/** Gancho para a Fábrica: `onPublished(article)`. Nunca rejeita. */
export function createInstagramAutoPostHook(deps: AutoPostDeps): (article: AutoPostArticle) => Promise<void> {
  return async (article) => {
    await postPublishedArticle(article, deps);
  };
}

export const MLABS_MCP_DEFAULT_URL = 'https://mcp.mlabs.io/mcp';

export interface AutoPostEnvOptions {
  ledger: UploadLedger;
  /** Padrão: `rasterizeCreative` de `@ln/growth/raster` (sharp), carregado só no primeiro uso. */
  rasterizer?: RasterizerPort;
  onResult?: (r: AutoPostResult) => void;
  /** Só testes. */
  fetchImpl?: typeof fetch;
}

/**
 * Gancho pronto a partir do ambiente: `MLABS_MCP_TOKEN` (segredo), `MLABS_MCP_URL` (opcional, HTTPS), `MLABS_INSTAGRAM_PROFILE_ID`
 * (ou `MLABS_PROFILE_ID`), `LN_SOCIAL_MAX_DAILY`, `LN_SOCIAL_PAUSED`, flags de produto por `resolveFlags`. Sem token ou perfil, o gancho
 * existe mas não envia nada (`mlabs_nao_configurado`). O transporte com escrita fica dentro do gancho (nunca é devolvido).
 */
export function createInstagramAutoPostFromEnv(env: Record<string, string | undefined>, opts: AutoPostEnvOptions): (article: AutoPostArticle) => Promise<void> {
  const token = env.MLABS_MCP_TOKEN?.trim();
  const profileId = (env.MLABS_INSTAGRAM_PROFILE_ID || env.MLABS_PROFILE_ID || '').trim();
  let live: AutoPostLive | undefined;
  if (token && profileId) {
    try {
      const transport = buildMcpHttpTransport({ url: env.MLABS_MCP_URL || MLABS_MCP_DEFAULT_URL, token, ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}) }, 'ln-growth-instagram-autopost');
      const rasterizer: RasterizerPort = opts.rasterizer ?? { rasterize: async (a) => (await import('../creative/raster')).rasterizeCreative(a) };
      live = { transport, profileId, rasterizer };
    } catch {
      live = undefined; // configuração inválida (URL não HTTPS etc.): não envia
    }
  }
  return createInstagramAutoPostHook({ ledger: opts.ledger, live, env, onResult: opts.onResult });
}

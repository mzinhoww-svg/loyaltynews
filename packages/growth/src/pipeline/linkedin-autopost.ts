import { createHash, randomUUID } from 'node:crypto';
import { EDITORIAS, ILLUSTRATION_CREDIT, resolveFlags, type FlagState } from '@ln/contracts';
import { SIGNATURE, validateCopy, withUtm } from '../copy/engine';
import type { GrowthFlags } from '../flags';
import { LIVE_ACK, type McpTransport } from '../mlabs/live';
import { buildMcpHttpTransport } from '../mlabs/mcp-http-core.internal';
import {
  ChannelNotAllowed, isAllowedLinkedInChannel, linkedinOnlyTransport, linkedinScheduledLinkMapper, type LinkedInLinkPreview,
} from '../mlabs/create-post-linkedin';
import type { PublishReceipt } from '../mlabs/port';
import { createSocialPublisher, PUBLISHER_SOCIAL } from '../publisher/publisher';
import type { Article, Fact } from '../types';
import {
  autoPostIsPermanent, autoPostReasonOf, canonicalArticleUrl, DEFAULT_RETRY_BACKOFF_MS, DEFAULT_SCHEDULE_DELAY_MS, factsWithRealSource,
  hashtagsFor, maxDailyFrom, MLABS_MCP_DEFAULT_URL, saoPauloDay, summaryLines, type AutoPostArticle,
} from './instagram-autopost';
import type { UploadLedger } from './raster-upload';

// Auto-post na página LinkedIn "Loyalty News" via mLabs quando uma matéria é PUBLICADA no portal (gancho `onPublished` da Fábrica), SEM
// aprovação humana (DP-115; canal social = LinkedIn por decisão do Founder em 05/12/2026).
// Fluxo: elegibilidade (flag `linkedin`, pausa, patrocinado, correção, simulado, fonte real, link canônico, imagem aprovada) → texto em
// português (manchete, resumo de 1–2 frases da própria matéria, crédito da fonte, link com UTM, assinatura) → termos proibidos → limite diário →
// reserva idempotente (`${articleId}:linkedin:auto:v1`) → `create_post` AGENDADO para daqui a 10 min, com PREVIEW DE LINK (`urlData` = URL
// canônica) e SEM mídia (no LinkedIn `urlData` e mídia são exclusivos) e `labels: []` → registro do resultado.
//
// CANAL ÚNICO: o perfil do mLabs ("Novo Perfil") também guarda Instagram, Facebook, YouTube e TikTok do app Revela (OUTRA empresa).
// Só `channels: ['linkedin']` pode sair: allowlist no mapeador, conferência do argumento final e `linkedinOnlyTransport` na fronteira da
// rede (só `create_post`, só o canal linkedin, só o perfil permitido, sem mídia). O perfil também é allowlist: só o da página Loyalty News;
// trocar de perfil exige mudança de código revisada (nunca os perfis "Visto Com Maz" ou "economia").
// A escrita passa pelo ÚNICO caminho de publicação (`createSocialPublisher`, identidade `publisher_social`, flag lida a cada operação); o
// publicador deste gancho só tem o canal linkedin ligado (Instagram e The Loyal ficam desligados nele, mesmo que as flags deles estejam on).
// Persistência: o mesmo `UploadLedger` durável (tabela `growth_media_uploads`, `PgUploadLedger` em apps/workers), chaves `lipost:*` /
// `lipost-dia:*` (só hash da chave de idempotência, id opaco do mLabs e código de motivo; nada pessoal).
// NUNCA lança para o chamador (a publicação da matéria não pode quebrar nem ser desfeita por causa da rede social).

/** Página LinkedIn "Loyalty News": canal `ext_Nzc4NTQ1Nw.U0AzdPX7MozJsDgEH6QpAx` (key `linkedin`) no perfil abaixo (verificado em 05/12/2026). */
export const LOYALTY_NEWS_LINKEDIN_PROFILE_ID = 'ext_ODYzMTI2NA.I6v-jezzftWp5_p1DsTt6C';
/** Perfis do mLabs em que o auto-post pode criar post. Outro perfil = recusa (`perfil_nao_permitido`). */
export const LINKEDIN_AUTOPOST_PROFILE_IDS: readonly string[] = Object.freeze([LOYALTY_NEWS_LINKEDIN_PROFILE_ID]);
/**
 * Termos que NUNCA aparecem no post público (decisão do Founder, 05/12/2026): nenhuma menção a IA, a geração automática, nem a modelo ou
 * provedor. Palavra inteira com fronteira Unicode ("Itália" ou "média" não contam como "IA"), sem diferenciar maiúsculas. Texto com
 * qualquer um deles não vai (`termo_proibido`). URLs ficam de fora da busca (slug não é texto lido), mas o UTM do post usa o slug da
 * editoria (`tech`), nunca o nome ("LoyaltyTech & IA").
 */
export const LINKEDIN_FORBIDDEN_TERMS: readonly RegExp[] = Object.freeze([
  word('IA'), word('AI'), word('intelig[eê]ncia\\s+artificial'), word('artificial\\s+intelligence'), word('gerad[oa]s?'),
  word('anthropic|claude|openai|open\\s*ai|chat\\s*gpt|gpt(?:-?\\d+(?:\\.\\d+)?)?|openrouter|gemini|bard|llama|mistral|deepseek|copilot|perplexity|grok|xai|cohere|llms?|modelo de linguagem'),
]);

/** Termos proibidos encontrados no texto, fora de URLs (vazio = pode publicar). */
export function forbiddenTermsIn(text: string): string[] {
  const readable = text.replace(/https?:\/\/\S+/g, ' ');
  return LINKEDIN_FORBIDDEN_TERMS.filter((re) => re.test(readable)).map((re) => re.source);
}

function word(src: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`, 'iu');
}
const LINKEDIN_MAX = 3000;

export type LinkedInAutoPostSkip =
  | 'pausado' | 'flags_invalidas' | 'flag_linkedin_desligada' | 'materia_nao_publicada' | 'correcao' | 'patrocinado' | 'mock'
  | 'sem_fonte_real' | 'sem_rascunho' | 'sem_link_canonico' | 'sem_imagem_aprovada' | 'regra_de_copy' | 'mlabs_nao_configurado'
  | 'termo_proibido' | 'canal_nao_permitido' | 'perfil_nao_permitido' | 'duplicado' | 'limite_diario';

export type LinkedInAutoPostResult =
  | { status: 'posted'; articleId: string; receipt: PublishReceipt; scheduledAt: string; attempts: number; text: string; idempotencyKey: string }
  | { status: 'skipped'; articleId: string; reason: LinkedInAutoPostSkip; detail?: string[] }
  | { status: 'failed'; articleId: string; reason: string; attempts: number };

/** Configuração do mLabs real. O transporte é embrulhado por `linkedinOnlyTransport` e entregue ao publicador; não sai dele. */
export interface LinkedInAutoPostLive {
  transport: McpTransport;
  /** Perfil do mLabs (`ext_…`). Só os de `LINKEDIN_AUTOPOST_PROFILE_IDS`. */
  profileId: string;
  /** Chave do canal (padrão `linkedin`). Qualquer outra = recusa `canal_nao_permitido`. */
  channel?: string;
}

export interface LinkedInAutoPostDeps {
  /** Registro DURÁVEL (produção: `PgUploadLedger`). Idempotência, limite diário e resultado. */
  ledger: UploadLedger;
  /** Sem `live`, nada é enviado: `skipped/mlabs_nao_configurado`. */
  live?: LinkedInAutoPostLive;
  /** Ambiente: LN_SOCIAL_PAUSED, LN_SOCIAL_MAX_DAILY, APP_ENV/LN_FLAGS_ON (flags). Padrão `process.env`. */
  env?: Record<string, string | undefined>;
  /** Estado das flags de produto. Padrão: `resolveFlags(env).state` (ADR-022), lido a cada operação. */
  flags?: () => FlagState;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  retryBackoffMs?: readonly number[];
  scheduleDelayMs?: number;
  /** Observador do resultado (log estruturado). Erro nele é ignorado. */
  onResult?: (r: LinkedInAutoPostResult) => void;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Chave de idempotência do post automático do LinkedIn (o `requestId` do mLabs e a chave do registro derivam dela). */
export const linkedinAutoPostKey = (articleId: string): string => `${articleId}:linkedin:auto:v1`;

/** Crédito da fonte: domínios das fontes reais (até 2). Domínio com dígito vai como URL (não é número de afirmação para o motor de copy). */
export function sourceCreditLine(facts: Fact[]): string {
  const hosts: string[] = [];
  for (const f of facts) {
    try {
      const h = new URL(f.source).hostname.toLowerCase().replace(/^www\./, '');
      if (h && !hosts.includes(h)) hosts.push(h);
    } catch {
      /* fonte sem URL: não entra no crédito */
    }
  }
  return `Fonte: ${hosts.slice(0, 2).map((h) => (/\d/.test(h) ? `https://${h}` : h)).join(', ')}`;
}

/**
 * Texto do post em português: manchete, resumo (1–2 frases da própria matéria), crédito da fonte, crédito da imagem (quando de terceiro),
 * link do portal com UTM, assinatura e hashtags (sem nenhuma que cite IA). O preview do link vai em `urlData` (URL canônica).
 */
export function buildLinkedInAutoPost(input: { title: string; resumo: string; sourceLine: string; link: string; editoriaSlug: string; imageCredit?: string }): string {
  const lines = [input.title.trim(), ''];
  const summary = summaryLines(input.resumo);
  if (summary) lines.push(summary, '');
  lines.push(input.sourceLine);
  if (input.imageCredit && input.imageCredit !== ILLUSTRATION_CREDIT) lines.push(`Imagem: ${input.imageCredit}`);
  const tags = hashtagsFor(input.editoriaSlug).filter((t) => forbiddenTermsIn(t.replace(/^#/, '')).length === 0);
  lines.push('', `Leia a matéria completa: ${input.link}`, '', `${SIGNATURE} · ${(tags.length ? tags : ['#LoyaltyNews']).join(' ')}`);
  return lines.join('\n');
}

interface Prepared {
  article: Article;
  text: string;
  preview: LinkedInLinkPreview;
  imageRef: string;
}

type Prep = { ok: true; value: Prepared } | { ok: false; reason: LinkedInAutoPostSkip; detail?: string[] };

/** Imagem que o preview mostra (og:image da matéria; sem imagem própria, a da editoria, que é da marca). */
function approvedImageOf(rec: AutoPostArticle, url: string): Article['approvedImage'] | null {
  const img = rec.draft?.image;
  if (!img || img.mode === 'none') return { ref: `${url}#og-editoria`, credit: ILLUSTRATION_CREDIT };
  if (img.mode === 'conceptual') return { ref: img.url, credit: ILLUSTRATION_CREDIT };
  if (img.mode === 'source_image' && img.basis && img.credit?.trim()) return { ref: img.url, credit: img.credit.trim(), creditUrl: img.creditLink };
  return null; // imagem de terceiro sem base de direito: não vai
}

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
  const approvedImage = approvedImageOf(rec, url);
  if (!approvedImage) return { ok: false, reason: 'sem_imagem_aprovada' };

  const editoriaNome = EDITORIAS.find((e) => e.slug === d.editoria)?.nome ?? d.editoria;
  const article: Article = { id: rec.articleId, title: d.headline, deck: d.subtitulo ?? d.resumo, editoria: editoriaNome, url, facts, approvedImage, gatesPassed: true, mock: false };
  const text = buildLinkedInAutoPost({
    title: d.headline, resumo: d.resumo, sourceLine: sourceCreditLine(facts), link: withUtm(url, 'linkedin', { id: rec.articleId, editoria: d.editoria }), editoriaSlug: d.editoria, imageCredit: approvedImage.credit,
  });
  const violations = validateCopy(text, article, [], { requireLink: true });
  if (text.length > LINKEDIN_MAX && !violations.some((v) => v.rule === 'texto_longo')) violations.push({ rule: 'texto_longo', detail: `${text.length} > ${LINKEDIN_MAX}` });
  if (violations.length) return { ok: false, reason: 'regra_de_copy', detail: violations.map((v) => v.rule) };
  const preview: LinkedInLinkPreview = { url, title: d.headline, description: summaryLines(d.resumo) || undefined };
  const forbidden = forbiddenTermsIn([text, preview.title ?? '', preview.description ?? ''].join('\n'));
  if (forbidden.length) return { ok: false, reason: 'termo_proibido', detail: forbidden };
  return { ok: true, value: { article, text, preview, imageRef: `linkpreview:${sha(url).slice(0, 24)}` } };
}

/**
 * Cria o post do LinkedIn de UMA matéria recém-publicada. Idempotente por matéria (registro durável), com limite diário
 * (`LN_SOCIAL_MAX_DAILY`, padrão 3, contado à parte do Instagram), pausa (`LN_SOCIAL_PAUSED=1`) e a flag de produto `linkedin`. Falha do
 * mLabs: até 3 novas tentativas com espera crescente e o mesmo `requestId`; depois registra a falha. NUNCA lança.
 */
export async function postPublishedArticleLinkedIn(rec: AutoPostArticle, deps: LinkedInAutoPostDeps): Promise<LinkedInAutoPostResult> {
  const articleId = typeof rec?.articleId === 'string' ? rec.articleId : '';
  let result: LinkedInAutoPostResult;
  try {
    result = await run(rec, deps);
  } catch (e) {
    result = { status: 'failed', articleId, reason: `erro_interno:${autoPostReasonOf(e)}`, attempts: 0 };
  }
  try {
    deps.onResult?.(result);
  } catch {
    /* observador não interfere */
  }
  return result;
}

async function run(rec: AutoPostArticle, deps: LinkedInAutoPostDeps): Promise<LinkedInAutoPostResult> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => new Date());
  const articleId = rec.articleId;
  const skip = (reason: LinkedInAutoPostSkip, detail?: string[]): LinkedInAutoPostResult => ({ status: 'skipped', articleId, reason, ...(detail?.length ? { detail } : {}) });

  if (env.LN_SOCIAL_PAUSED?.trim() === '1') return skip('pausado');
  const flagState = deps.flags ?? (() => resolveFlags(env).state);
  let state: FlagState;
  try {
    state = flagState();
  } catch {
    return skip('flags_invalidas');
  }
  if (!state.linkedin) return skip('flag_linkedin_desligada');

  const prep = prepare(rec);
  if (!prep.ok) return skip(prep.reason, prep.detail);
  const { article, text, preview, imageRef } = prep.value;
  const live = deps.live;
  if (!live) return skip('mlabs_nao_configurado');
  const channel = live.channel ?? 'linkedin';
  if (!isAllowedLinkedInChannel(channel)) return skip('canal_nao_permitido');
  if (!LINKEDIN_AUTOPOST_PROFILE_IDS.includes(live.profileId)) return skip('perfil_nao_permitido');

  const ledger = deps.ledger;
  const idempotencyKey = linkedinAutoPostKey(articleId);
  const h = sha(idempotencyKey).slice(0, 40);
  const claimKey = `lipost:${h}`;
  if (await ledger.get(claimKey)) return skip('duplicado');

  // Limite diário: uma vaga por matéria (`lipost-dia:<dia>:<n>`); a primeira gravação vence, então execuções paralelas não passam do teto.
  const max = maxDailyFrom(env);
  const at = now().toISOString();
  const day = saoPauloDay(now());
  let slotKey: string | null = null;
  let slotIsNew = false;
  for (let n = 1; n <= max && !slotKey; n++) {
    const key = `lipost-dia:${day}:${n}`;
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
  // Publicador SÓ com o canal linkedin: a flag `linkedin` (DP-115) é a única que liga a escrita aqui; Instagram/The Loyal desligados.
  const growthFlags = (): GrowthFlags => ({ growth_linkedin_live: flagState().linkedin === true, growth_instagram_enabled: false, growth_the_loyal_enabled: false });
  const publisher = createSocialPublisher({
    mode: 'live',
    transport: linkedinOnlyTransport(live.transport, live.profileId),
    liveAck: LIVE_ACK,
    actor: PUBLISHER_SOCIAL,
    flags: growthFlags,
    payloadMapper: linkedinScheduledLinkMapper({ profileId: live.profileId, channel, previews: { [imageRef]: preview }, scheduledAt, now: () => now().toISOString() }),
    now: () => now().toISOString(),
  });

  const backoff = deps.retryBackoffMs ?? DEFAULT_RETRY_BACKOFF_MS;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let lastReason = 'erro';
  let attempts = 0;
  for (let i = 0; i <= Math.min(3, backoff.length); i++) {
    if (i > 0) await sleep(backoff[i - 1]!);
    attempts += 1;
    try {
      if ((deps.env ?? process.env).LN_SOCIAL_PAUSED?.trim() === '1') {
        lastReason = 'pausado_durante_envio';
        break;
      }
      const receipt = await publisher.publish(PUBLISHER_SOCIAL, { article, channel: 'linkedin', text, mentions: [], idempotencyKey, imageRef, scheduleAt: scheduledAt });
      await ledger.putIfAbsent(`${claimKey}:ok`, { imageId: receipt.id.slice(0, 200), at: now().toISOString() });
      return { status: 'posted', articleId, receipt, scheduledAt, attempts, text, idempotencyKey };
    } catch (e) {
      if (e instanceof ChannelNotAllowed) {
        lastReason = `ChannelNotAllowed:${e.reason}`;
        break;
      }
      lastReason = autoPostReasonOf(e);
      if (autoPostIsPermanent(e)) break;
    }
  }
  await ledger.putIfAbsent(`${claimKey}:falha`, { imageId: lastReason.slice(0, 200), at: now().toISOString() }).catch(() => undefined);
  return { status: 'failed', articleId, reason: lastReason, attempts };
}

/** Gancho para a Fábrica: `onPublished(article)`. Nunca rejeita. */
export function createLinkedInAutoPostHook(deps: LinkedInAutoPostDeps): (article: AutoPostArticle) => Promise<void> {
  return async (article) => {
    await postPublishedArticleLinkedIn(article, deps);
  };
}

export interface LinkedInAutoPostEnvOptions {
  ledger: UploadLedger;
  onResult?: (r: LinkedInAutoPostResult) => void;
  /** Só testes. */
  fetchImpl?: typeof fetch;
}

/**
 * Gancho pronto a partir do ambiente: `MLABS_MCP_TOKEN` (segredo, obrigatório), `MLABS_MCP_URL` (opcional, HTTPS),
 * `MLABS_LINKEDIN_PROFILE_ID` (padrão: o perfil da página Loyalty News; outro valor é recusado), `MLABS_LINKEDIN_CHANNEL` (padrão
 * `linkedin`; outro valor é recusado), `LN_SOCIAL_MAX_DAILY`, `LN_SOCIAL_PAUSED`, flags de produto por `resolveFlags` (flag `linkedin`).
 * Sem token, o gancho existe mas não envia nada (`mlabs_nao_configurado`). O transporte com escrita fica dentro do gancho.
 */
export function createLinkedInAutoPostFromEnv(env: Record<string, string | undefined>, opts: LinkedInAutoPostEnvOptions): (article: AutoPostArticle) => Promise<void> {
  const token = env.MLABS_MCP_TOKEN?.trim();
  const profileId = (env.MLABS_LINKEDIN_PROFILE_ID?.trim() || LOYALTY_NEWS_LINKEDIN_PROFILE_ID);
  const channel = env.MLABS_LINKEDIN_CHANNEL?.trim() || 'linkedin';
  let live: LinkedInAutoPostLive | undefined;
  if (token) {
    try {
      const transport = buildMcpHttpTransport({ url: env.MLABS_MCP_URL || MLABS_MCP_DEFAULT_URL, token, ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}) }, 'ln-growth-linkedin-autopost');
      live = { transport, profileId, channel };
    } catch {
      live = undefined; // configuração inválida (URL não HTTPS etc.): não envia
    }
  }
  return createLinkedInAutoPostHook({ ledger: opts.ledger, live, env, onResult: opts.onResult });
}

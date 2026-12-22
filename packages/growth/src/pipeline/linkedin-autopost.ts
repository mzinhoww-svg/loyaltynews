import { createHash, randomUUID } from 'node:crypto';
import { EDITORIAS, ILLUSTRATION_CREDIT, resolveFlags, type FlagState } from '@ln/contracts';
import { SIGNATURE, validateCopy, withUtm } from '../copy/engine';
import { renderNewsGradientCard, t01EditoriaLabel, type T01Photo } from '../creative/news-gradient';
import { CreativeRefusal } from '../creative/post';
import type { GrowthFlags } from '../flags';
import type { UploadedMedia } from '../mlabs/create-post-draft';
import { LIVE_ACK, type McpTransport } from '../mlabs/live';
import { buildMcpHttpTransport } from '../mlabs/mcp-http-core.internal';
import {
  ChannelNotAllowed, isAllowedLinkedInChannel, linkedinOnlyTransport, linkedinScheduledLinkMapper, type LinkedInLinkPreview,
} from '../mlabs/create-post-linkedin';
import { McpHttpError } from '../mlabs/mcp-http-types';
import type { PublishReceipt } from '../mlabs/port';
import { createSocialPublisher, PUBLISHER_SOCIAL, PublishRefused } from '../publisher/publisher';
import type { Article, CreativeAsset, Fact } from '../types';
import {
  autoPostIsPermanent, autoPostReasonOf, canonicalArticleUrl, DEFAULT_RETRY_BACKOFF_MS, DEFAULT_SCHEDULE_DELAY_MS, factsWithRealSource,
  hashtagsFor, maxDailyFrom, MLABS_MCP_DEFAULT_URL, saoPauloDay, summaryLines, type AutoPostArticle,
} from './instagram-autopost';
import { MediaUploadError, type PutBytes, type RasterizerPort, type UploadLedger } from './raster-upload';
import { createImagePost, LinkedInApiError, linkedinDirectFromEnv, tokenDaysLeft, uploadCardImage, type LinkedInDirectConfig } from '../linkedin-api/client';
import { buildPostizContent, createPostizPost, PostizError, postizFromEnv, resolvePostizChannel, uploadPostizImage, type PostizConfig } from '../linkedin-api/postiz';
import { buildCommentary } from '../linkedin-api/mentions';

// Auto-post na página LinkedIn "Loyalty News" via mLabs quando uma matéria é PUBLICADA no portal (gancho `onPublished` da Fábrica), SEM
// aprovação humana (DP-115; canal social = LinkedIn por decisão do Founder em 05/12/2026).
// Fluxo: elegibilidade (flag `linkedin`, pausa, patrocinado, correção, simulado, fonte real, link canônico, imagem aprovada) → texto em
// português (manchete, resumo de 1–2 frases da própria matéria, crédito da fonte, link com UTM, assinatura) → termos proibidos → limite diário →
// reserva idempotente (`${articleId}:linkedin:auto:v1`) → card T01 "News gradient" (foto oficial da matéria com base de direito e
// crédito, ou ilustração de contexto da marca) → PNG → `prepare_media_upload` (canal linkedin) → `create_post` AGENDADO para daqui a
// 10 min como POST DE IMAGEM (`imageIds`, o link canônico com UTM vai no texto) e `labels: []` → registro do resultado.
// Se o card não puder ser feito ou enviado (foto recusada → ilustração; card recusado, rasterizador ausente, envio falhou → PREVIEW DE
// LINK `urlData` como antes), o post sai mesmo assim e o motivo vai no resultado (`imageFallback`) e no registro (`lipost:*:formato`).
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
  | 'termo_proibido' | 'canal_nao_permitido' | 'perfil_nao_permitido' | 'duplicado' | 'limite_diario' | 'sem_imagem';

/** Forma do post: `imagem` = card T01 em `imageIds`; `link` = preview de link (`urlData`). */
export type LinkedInPostFormat = 'imagem' | 'link';

export type LinkedInAutoPostResult =
  | {
      status: 'posted'; articleId: string; receipt: PublishReceipt; scheduledAt: string; attempts: number; text: string; idempotencyKey: string;
      format: LinkedInPostFormat;
      /** Só no post de imagem: a foto do card é a da matéria (`fonte`) ou a ilustração da marca (`ilustracao`). */
      photo?: 'fonte' | 'ilustracao';
      /** Por que o card não saiu como pedido (foto trocada pela ilustração, ou imagem trocada pelo preview de link). Código curto, sem segredo. */
      imageFallback?: string;
      /** Caminho do post: `api` = direto pela API do LinkedIn (com menções); `postiz` = Postiz Cloud (com menções); `mlabs` = agendado pela mLabs (sem menções). */
      via?: 'api' | 'postiz' | 'mlabs';
      /** Quantas páginas de empresa foram marcadas (só `via: 'api'` ou `'postiz'`). */
      mentions?: number;
      /** Por que a API direta não foi usada e o post caiu na mLabs. Código curto. */
      directFallback?: string;
      /** Dias até o token da API vencer, quando faltam 7 ou menos. */
      tokenDaysLeft?: number;
    }
  | { status: 'skipped'; articleId: string; reason: LinkedInAutoPostSkip; detail?: string[] }
  | { status: 'failed'; articleId: string; reason: string; attempts: number };

/** Configuração do mLabs real. O transporte é embrulhado por `linkedinOnlyTransport` e entregue ao publicador; não sai dele. */
export interface LinkedInAutoPostLive {
  transport: McpTransport;
  /** Perfil do mLabs (`ext_…`). Só os de `LINKEDIN_AUTOPOST_PROFILE_IDS`. */
  profileId: string;
  /** Chave do canal (padrão `linkedin`). Qualquer outra = recusa `canal_nao_permitido`. */
  channel?: string;
  /** SVG → PNG do card T01 (`rasterizeCreative` de `@ln/growth/raster`). Sem ele, o post sai como preview de link. */
  rasterizer?: RasterizerPort;
  /** PUT dos bytes: só testes injetam; o padrão usa `fetch`. */
  putBytes?: PutBytes;
  /** Busca + recorte da foto oficial da matéria (`loadArticlePhoto`, só Node). Sem ele, o card usa a ilustração da marca. */
  loadPhoto?: (url: string, credit: string) => Promise<T01Photo>;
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
  /**
   * Publicação direta pela API do LinkedIn (com menções a empresas). Sem ela, ou se falhar ANTES de publicar, o post segue pela mLabs
   * como antes. Falha incerta no envio do post (rede/5xx) NÃO cai na mLabs, para não sair duplicado.
   */
  direct?: LinkedInDirectConfig | null;
  /**
   * Postiz Cloud (menções a empresas pelo app aprovado do Postiz), tentado quando a API direta não está configurada ou recusou antes de
   * publicar. Mesma regra: falha antes de publicar cai na mLabs; falha incerta no post NÃO cai (sem duplicar).
   */
  postiz?: PostizConfig | null;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Chave de idempotência do post automático do LinkedIn (o `requestId` do mLabs e a chave do registro derivam dela). */
export const linkedinAutoPostKey = (articleId: string): string => `${articleId}:linkedin:auto:v1`;
/** Reserva durável da matéria no registro: existe = já foi postada ou tentada; nunca sai um segundo post. */
export const linkedinClaimKey = (articleId: string): string => `lipost:${sha(linkedinAutoPostKey(articleId)).slice(0, 40)}`;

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
 * Texto do post em português: manchete, resumo (1–2 frases da própria matéria), link do portal com UTM, assinatura e hashtags (sem nenhuma que cite IA). O preview do link vai em `urlData` (URL canônica).
 */
export function buildLinkedInAutoPost(input: { title: string; resumo: string; sourceLine: string; link: string; editoriaSlug: string; imageCredit?: string }): string {
  const lines = [input.title.trim(), ''];
  const summary = summaryLines(input.resumo);
  if (summary) lines.push(summary, '');
  // DP-128 (proprietário, 07/12/2026): o post fala com a voz do LN, sem "Fonte:" nem "Imagem:" no texto. O crédito da foto fica
  // discreto sobre a própria foto do card T01; o crédito da fonte fica no bloco "Fontes" da matéria no portal.
  const tags = hashtagsFor(input.editoriaSlug).filter((t) => forbiddenTermsIn(t.replace(/^#/, '')).length === 0);
  lines.push('', `Leia a matéria completa: ${input.link}`, '', `${SIGNATURE} · ${(tags.length ? tags : ['#LoyaltyNews']).join(' ')}`);
  return lines.join('\n');
}

interface Prepared {
  article: Article;
  text: string;
  preview: LinkedInLinkPreview;
  imageRef: string;
  /** Peças do card T01. */
  headline: string;
  deck: string;
  /** Foto da matéria que PODE ir no card (fonte oficial com base de direito e crédito). */
  photoSource?: { url: string; credit: string };
  /** Texto + artigo quando o card cai na ilustração da marca (sem o crédito de imagem de terceiro); null = mesmo do principal. */
  illustration: { article: Article; text: string } | null;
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
  const compose = (img: NonNullable<Article['approvedImage']>) => {
    const article: Article = { id: rec.articleId, title: d.headline, deck: d.subtitulo ?? d.resumo, editoria: editoriaNome, url, facts, approvedImage: img, gatesPassed: true, mock: false };
    const text = buildLinkedInAutoPost({
      title: d.headline, resumo: d.resumo, sourceLine: sourceCreditLine(facts), link: withUtm(url, 'linkedin', { id: rec.articleId, editoria: d.editoria }), editoriaSlug: d.editoria, imageCredit: img.credit,
    });
    const violations = validateCopy(text, article, [], { requireLink: true, imageCreditOnMedia: true });
    if (text.length > LINKEDIN_MAX && !violations.some((v) => v.rule === 'texto_longo')) violations.push({ rule: 'texto_longo', detail: `${text.length} > ${LINKEDIN_MAX}` });
    return { article, text, violations };
  };
  const { article, text, violations } = compose(approvedImage);
  if (violations.length) return { ok: false, reason: 'regra_de_copy', detail: violations.map((v) => v.rule) };
  const deck = summaryLines(d.resumo);
  const preview: LinkedInLinkPreview = { url, title: d.headline, description: deck || undefined };
  const forbidden = forbiddenTermsIn([text, preview.title ?? '', preview.description ?? ''].join('\n'));
  if (forbidden.length) return { ok: false, reason: 'termo_proibido', detail: forbidden };
  const img = d.image;
  const photoSource = img?.mode === 'source_image' && img.basis && img.credit?.trim() && approvedImage.credit !== ILLUSTRATION_CREDIT ? { url: img.url, credit: approvedImage.credit } : undefined;
  let illustration: Prepared['illustration'] = null;
  if (photoSource) {
    const alt = compose({ ref: `${url}#card-ilustracao`, credit: ILLUSTRATION_CREDIT });
    illustration = alt.violations.length || forbiddenTermsIn(alt.text).length ? null : { article: alt.article, text: alt.text };
  }
  return { ok: true, value: { article, text, preview, imageRef: `linkpreview:${sha(url).slice(0, 24)}`, headline: d.headline, deck, ...(photoSource ? { photoSource } : {}), illustration } };
}

/** DP-126: o preview de link no lugar do card T01 fica desligado (só post com a foto da matéria). `LN_LINKEDIN_LINK_FALLBACK=1` volta ao antigo. */
export const linkFallbackOn = (env: Record<string, string | undefined>): boolean => env.LN_LINKEDIN_LINK_FALLBACK?.trim() === '1';

interface CardPlan {
  card: CreativeAsset;
  ref: string;
  article: Article;
  text: string;
  photo: 'fonte' | 'ilustracao';
  photoFallback?: string;
}

/** Código curto do motivo (sem mensagem livre, sem URL). */
function codeOf(e: unknown): string {
  if (e instanceof CreativeRefusal) return `card:${e.rule}`;
  if (e instanceof Error && 'reason' in e && typeof (e as { reason: unknown }).reason === 'string') return `${e.name}:${(e as { reason: string }).reason}`;
  return e instanceof Error ? e.name : 'erro';
}

/**
 * Card T01 da matéria. Foto oficial (com base de direito e crédito) quando o carregador a entrega; qualquer recusa da foto cai na
 * ilustração da marca no MESMO layout (e o texto deixa de creditar uma imagem que não aparece). Lança se nem o card com ilustração sair.
 */
async function planCard(p: Prepared, rec: AutoPostArticle, live: LinkedInAutoPostLive): Promise<CardPlan> {
  const opts = { headline: p.headline, deck: p.deck };
  const label = t01EditoriaLabel(p.article.editoria);
  if (forbiddenTermsIn(label).length) throw new CreativeRefusal('termo_proibido', 'editoria');
  const make = (card: CreativeAsset, photo: CardPlan['photo'], photoFallback?: string): CardPlan => {
    if (card.brandStatus !== 'approved') throw new CreativeRefusal('brandkit_nao_aprovado', card.brandStatus);
    const alt = photo === 'ilustracao' && p.illustration ? p.illustration : { article: p.article, text: p.text };
    if (photo === 'ilustracao' && p.photoSource && !p.illustration) throw new CreativeRefusal('regra_de_copy', 'texto sem crédito de terceiro');
    const ref = `creative://${rec.articleId}/${sha(card.svg).slice(0, 16)}`;
    return { card, ref, article: { ...alt.article, approvedImage: { ...alt.article.approvedImage!, ref } }, text: alt.text, photo, ...(photoFallback ? { photoFallback } : {}) };
  };
  let photoFallback: string | undefined;
  if (p.photoSource) {
    if (!live.loadPhoto) photoFallback = 'foto:sem_carregador';
    else {
      try {
        const photo = await live.loadPhoto(p.photoSource.url, p.photoSource.credit);
        return make(renderNewsGradientCard(p.article, { ...opts, photo }), 'fonte');
      } catch (e) {
        photoFallback = `foto:${codeOf(e)}`;
      }
    }
  }
  return make(renderNewsGradientCard(p.article, opts), 'ilustracao', photoFallback);
}

/** Recusa explícita (antes da rede ou pelo próprio mLabs) do post de imagem: nada foi criado, então o preview de link pode sair. */
function imagePostRefused(e: unknown): boolean {
  return e instanceof ChannelNotAllowed || e instanceof PublishRefused || (e instanceof McpHttpError && e.reason === 'ferramenta_recusou') || (e instanceof Error && e.name === 'SimulatedSchemaError');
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
  const claimKey = linkedinClaimKey(articleId);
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

  // Card T01 (post de imagem). Sem rasterizador, desligado por LN_LINKEDIN_IMAGE_POST=0 ou recusado: preview de link, como antes.
  let plan: CardPlan | null = null;
  let imageFallback: string | undefined;
  if ((deps.env ?? process.env).LN_LINKEDIN_IMAGE_POST?.trim() === '0') imageFallback = 'imagem_desligada';
  else if (!live.rasterizer) imageFallback = 'sem_rasterizador';
  else {
    try {
      plan = await planCard(prep.value, rec, live);
      imageFallback = plan.photoFallback;
    } catch (e) {
      imageFallback = codeOf(e);
    }
  }
  // DP-126 (proprietário, 07/12/2026): no LinkedIn só sai post com o card T01 e a FOTO da matéria. Sem card, ou com o card caindo na
  // ilustração da marca, não posta (nada de preview de link): a vaga do dia e a reserva da matéria são devolvidas.
  const strictPhoto = !linkFallbackOn(env);
  if (strictPhoto && (!plan || plan.photo !== 'fonte')) {
    await ledger.delete(claimKey).catch(() => undefined);
    if (slotIsNew) await ledger.delete(slotKey).catch(() => undefined);
    return skip('sem_imagem', [imageFallback ?? (plan ? `foto:${plan.photo}` : 'sem_card')]);
  }

  // API direta do LinkedIn (menções a empresas). Só com o card T01 pronto. Recusa ou falha ANTES de publicar: segue pela mLabs (abaixo).
  let directFallback: string | undefined;
  const daysLeft = deps.direct ? tokenDaysLeft(env, now()) : null;
  const tokenWarn = daysLeft !== null && daysLeft <= 7 ? { tokenDaysLeft: daysLeft } : {};
  if (deps.direct && plan && live.rasterizer && env.LN_SOCIAL_PAUSED?.trim() !== '1') {
    try {
      const { commentary, mentioned } = buildCommentary(plan.text);
      if (forbiddenTermsIn(commentary).length) throw new LinkedInApiError('post', null, true);
      const png = (await live.rasterizer.rasterize(plan.card)).png;
      const imageUrn = await uploadCardImage(deps.direct, png);
      const postUrn = await createImagePost(deps.direct, commentary, imageUrn, `Card da matéria: ${prep.value.headline}`);
      const at2 = now().toISOString();
      await ledger.putIfAbsent(`${claimKey}:ok`, { imageId: postUrn.slice(0, 200), at: at2 });
      await ledger.putIfAbsent(`${claimKey}:formato`, { imageId: `imagem:${plan.photo}:api`, at: at2 }).catch(() => undefined);
      const receipt: PublishReceipt = { id: postUrn, channel: 'linkedin', mode: 'live', simulated: false, createdAt: at2, status: 'published', idempotencyKey };
      return {
        status: 'posted', articleId, receipt, scheduledAt: at2, attempts: 1, text: commentary, idempotencyKey, format: 'imagem', photo: plan.photo,
        via: 'api', mentions: mentioned.length, ...(imageFallback ? { imageFallback } : {}), ...tokenWarn,
      };
    } catch (e) {
      if (e instanceof LinkedInApiError && !e.certainNotPublished) {
        // pode ter sido publicado: não repetir pela mLabs (post duplicado é pior que um post a menos)
        await ledger.putIfAbsent(`${claimKey}:falha`, { imageId: `api_incerto:${e.reason}`.slice(0, 200), at: now().toISOString() }).catch(() => undefined);
        return { status: 'failed', articleId, reason: `api_incerto:${e.reason}`, attempts: 1 };
      }
      directFallback = e instanceof LinkedInApiError ? e.reason : codeOf(e);
    }
  } else if (deps.direct && !plan) directFallback = 'sem_card';

  // Postiz Cloud (pedido do proprietário, 17/12/2026): menções enquanto o app próprio não tem a API aprovada. Mesmas regras da API direta.
  if (deps.postiz && plan && live.rasterizer && env.LN_SOCIAL_PAUSED?.trim() !== '1') {
    try {
      const { html, mentioned } = buildPostizContent(plan.text);
      if (forbiddenTermsIn(html).length) throw new PostizError('post', null, true, 'termo_proibido');
      const channelId = await resolvePostizChannel(deps.postiz);
      const png = (await live.rasterizer.rasterize(plan.card)).png;
      const image = await uploadPostizImage(deps.postiz, png);
      const postId = await createPostizPost(deps.postiz, channelId, html, image, now());
      const at2 = now().toISOString();
      await ledger.putIfAbsent(`${claimKey}:ok`, { imageId: postId.slice(0, 200), at: at2 });
      await ledger.putIfAbsent(`${claimKey}:formato`, { imageId: `imagem:${plan.photo}:postiz`, at: at2 }).catch(() => undefined);
      const receipt: PublishReceipt = { id: postId, channel: 'linkedin', mode: 'live', simulated: false, createdAt: at2, status: 'published', idempotencyKey };
      return {
        status: 'posted', articleId, receipt, scheduledAt: at2, attempts: 1, text: plan.text, idempotencyKey, format: 'imagem', photo: plan.photo,
        via: 'postiz', mentions: mentioned.length, ...(imageFallback ? { imageFallback } : {}), ...(directFallback ? { directFallback } : {}),
      };
    } catch (e) {
      if (e instanceof PostizError && !e.certainNotPublished) {
        await ledger.putIfAbsent(`${claimKey}:falha`, { imageId: `postiz_incerto:${e.reason}`.slice(0, 200), at: now().toISOString() }).catch(() => undefined);
        return { status: 'failed', articleId, reason: `postiz_incerto:${e.reason}`, attempts: 1 };
      }
      const why = e instanceof PostizError ? e.reason : `postiz:${codeOf(e)}`;
      directFallback = directFallback ? `${directFallback};${why}` : why;
    }
  } else if (deps.postiz && !plan) directFallback = directFallback ?? 'sem_card';

  // Publicador SÓ com o canal linkedin: a flag `linkedin` (DP-115) é a única que liga a escrita aqui; Instagram/The Loyal desligados.
  const growthFlags = (): GrowthFlags => ({ growth_linkedin_live: flagState().linkedin === true, growth_instagram_enabled: false, growth_the_loyal_enabled: false });
  const uploads: Record<string, UploadedMedia> = {};
  const publisher = createSocialPublisher({
    mode: 'live',
    transport: linkedinOnlyTransport(live.transport, live.profileId),
    liveAck: LIVE_ACK,
    actor: PUBLISHER_SOCIAL,
    flags: growthFlags,
    payloadMapper: linkedinScheduledLinkMapper({ profileId: live.profileId, channel, previews: { [imageRef]: preview }, uploads, scheduledAt, now: () => now().toISOString() }),
    ...(live.rasterizer ? { media: { rasterizer: live.rasterizer, putBytes: live.putBytes, ledger } } : {}),
    now: () => now().toISOString(),
  });

  const backoff = deps.retryBackoffMs ?? DEFAULT_RETRY_BACKOFF_MS;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let lastReason = 'erro';
  let attempts = 0;
  let key = idempotencyKey;
  let retryNow = false;
  for (let i = 0; i <= Math.min(3, backoff.length); i++) {
    if (i > 0 && !retryNow) await sleep(backoff[i - 1]!);
    if (retryNow) i -= 1; // a troca imagem → link não gasta tentativa nem espera
    retryNow = false;
    attempts += 1;
    try {
      if ((deps.env ?? process.env).LN_SOCIAL_PAUSED?.trim() === '1') {
        lastReason = 'pausado_durante_envio';
        break;
      }
      if (plan && !uploads[plan.ref]) {
        try {
          uploads[plan.ref] = await publisher.uploadMedia(PUBLISHER_SOCIAL, plan.card, plan.ref, 'linkedin');
        } catch (e) {
          // nenhum create_post saiu com esta chave: o preview de link usa a MESMA chave (sem risco de post duplicado)
          // DP-126: sem a imagem não há post (nunca preview de link)
          imageFallback = `envio:${e instanceof MediaUploadError ? e.reason : codeOf(e)}`;
          if (strictPhoto) {
            lastReason = `sem_imagem:${imageFallback}`;
            if (e instanceof MediaUploadError) break;
            continue;
          }
          plan = null;
        }
      }
      const req = plan
        ? { article: plan.article, text: plan.text, imageRef: plan.ref }
        : { article, text, imageRef };
      const receipt = await publisher.publish(PUBLISHER_SOCIAL, { ...req, channel: 'linkedin', mentions: [], idempotencyKey: key, scheduleAt: scheduledAt });
      await ledger.putIfAbsent(`${claimKey}:ok`, { imageId: receipt.id.slice(0, 200), at: now().toISOString() });
      await ledger.putIfAbsent(`${claimKey}:formato`, { imageId: (plan ? `imagem:${plan.photo}` : `link:${imageFallback ?? '-'}`).slice(0, 200), at: now().toISOString() }).catch(() => undefined);
      return {
        status: 'posted', articleId, receipt, scheduledAt, attempts, text: req.text, idempotencyKey: key,
        format: plan ? 'imagem' : 'link', ...(plan ? { photo: plan.photo } : {}), ...(imageFallback ? { imageFallback } : {}),
        via: 'mlabs', ...(directFallback ? { directFallback } : {}), ...tokenWarn,
      };
    } catch (e) {
      if (plan && imagePostRefused(e) && strictPhoto) {
        lastReason = `sem_imagem:post_imagem:${codeOf(e)}`;
        break;
      }
      if (plan && imagePostRefused(e)) {
        // o post de imagem foi recusado explicitamente (nada criado): sai o preview de link. Recusa do próprio mLabs fica guardada no
        // requestId da chave original, então o link usa uma chave derivada.
        imageFallback = `post_imagem:${codeOf(e)}`;
        if (!(e instanceof ChannelNotAllowed) && !(e instanceof PublishRefused)) key = `${idempotencyKey}:link`;
        plan = null;
        retryNow = true;
        continue;
      }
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
  /** Padrão: `rasterizeCreative` de `@ln/growth/raster` (sharp), carregado só no primeiro uso. */
  rasterizer?: RasterizerPort;
  /** Padrão: `loadArticlePhoto` (busca anti-SSRF + recorte), carregado só no primeiro uso. */
  loadPhoto?: (url: string, credit: string) => Promise<T01Photo>;
  onResult?: (r: LinkedInAutoPostResult) => void;
  /** Só testes. */
  fetchImpl?: typeof fetch;
}

/**
 * Gancho pronto a partir do ambiente: `MLABS_MCP_TOKEN` (segredo, obrigatório), `MLABS_MCP_URL` (opcional, HTTPS),
 * `MLABS_LINKEDIN_PROFILE_ID` (padrão: o perfil da página Loyalty News; outro valor é recusado), `MLABS_LINKEDIN_CHANNEL` (padrão
 * `linkedin`; outro valor é recusado), `LN_SOCIAL_MAX_DAILY`, `LN_SOCIAL_PAUSED`, `LN_LINKEDIN_IMAGE_POST` (`0` = volta ao preview de link),
 * flags de produto por `resolveFlags` (flag `linkedin`).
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
      const rasterizer: RasterizerPort = opts.rasterizer ?? { rasterize: async (a) => (await import('../creative/raster')).rasterizeCreative(a) };
      const loadPhoto = opts.loadPhoto ?? (async (url: string, credit: string) => (await import('./article-photo')).loadArticlePhoto(url, credit));
      live = { transport, profileId, channel, rasterizer, loadPhoto };
    } catch {
      live = undefined; // configuração inválida (URL não HTTPS etc.): não envia
    }
  }
  const direct = live ? linkedinDirectFromEnv(env, opts.fetchImpl) : null;
  const postiz = live ? postizFromEnv(env, opts.fetchImpl) : null;
  return createLinkedInAutoPostHook({ ledger: opts.ledger, live, env, onResult: opts.onResult, direct, postiz });
}

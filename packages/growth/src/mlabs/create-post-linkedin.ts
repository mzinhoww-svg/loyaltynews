import type { LiveOptions, McpTransport } from './live';
import type { PostPayload, PublishReceipt } from './port';
import { DraftMappingError, requestIdFor, type UploadedMedia } from './create-post-draft';
import { findScheduleId } from './schedule-id';

// Mapeamento de `PostPayload` (canal linkedin) para `create_post` do mLabs, AGENDADO: post de IMAGEM (card T01 enviado antes por
// `prepare_media_upload`, em `imageIds`) ou, sem card, PREVIEW DE LINK (`urlData`, sem mídia).
// Esquema da ferramenta relido em 05/12/2026 (nenhuma chamada feita): obrigatórios `profileId`, `content`, `channels`; `status: 'scheduled'`
// exige `scheduledAt` ISO 8601 FUTURO; `requestId` 16–128 `[a-zA-Z0-9_-]` (reutilizado nas tentativas: o mLabs devolve o mesmo resultado);
// `urlData: { url, urlTitle?, urlDescription?, urlImage? }` só em canais com "insert link"; no linkedin `urlData` e mídia são EXCLUSIVOS (XOR):
// o post de imagem leva só `imageIds` (1 card), o de link só `urlData`; nunca `videoIds`/`documentIds`/`mediaUrls`. `labels: []` impede que o perfil aplique as etiquetas padrão dele.
//
// CANAL ÚNICO (allowlist): o perfil do mLabs da página "Loyalty News" também guarda Instagram, Facebook, YouTube e TikTok de OUTRA empresa.
// Nada além de `channels: ['linkedin']` pode sair daqui: o mapeador recusa na criação, recusa payload de outro canal, confere o argumento
// final e, por fim, `linkedinOnlyTransport` confere de novo na fronteira da rede (só `create_post` e o envio do card, só `['linkedin']`,
// só o perfil configurado, link XOR 1 imagem).
// NÃO verificado em conta real: o formato da resposta (procura `scheduleId`, como os demais mapeadores; sem ele, recusa).

/** Os ÚNICOS canais que o auto-post do LinkedIn pode enviar ao mLabs. */
export const LINKEDIN_AUTOPOST_CHANNELS = Object.freeze(['linkedin'] as const);
export type LinkedInAutoPostChannel = (typeof LINKEDIN_AUTOPOST_CHANNELS)[number];

/** Recusa do canal: qualquer coisa que não seja exatamente `['linkedin']`. Nada chegou ao transporte. */
export class ChannelNotAllowed extends Error {
  readonly reason = 'canal_nao_permitido' as const;
  constructor(detail: string) {
    super(`canal fora da allowlist do auto-post do LinkedIn: ${detail}`);
    this.name = 'ChannelNotAllowed';
  }
}

export function isAllowedLinkedInChannel(c: unknown): c is LinkedInAutoPostChannel {
  return typeof c === 'string' && (LINKEDIN_AUTOPOST_CHANNELS as readonly string[]).includes(c);
}

/** Lança `ChannelNotAllowed` se `channels` não for exatamente uma lista com só `linkedin`. */
export function assertLinkedInOnlyChannels(channels: unknown): asserts channels is ['linkedin'] {
  if (!Array.isArray(channels) || channels.length !== 1 || !isAllowedLinkedInChannel(channels[0])) {
    const shown = Array.isArray(channels) ? channels.map((c) => (typeof c === 'string' && /^[a-z_]{1,40}$/.test(c) ? c : '?')).join(',') : typeof channels;
    throw new ChannelNotAllowed(`[${shown}]`);
  }
}

const MEDIA_KEYS = ['imageIds', 'videoIds', 'documentIds', 'mediaUrls', 'imageObjects', 'videoObjects'] as const;
const PREPARE_KEYS = new Set(['filename', 'mimeType', 'sizeBytes', 'sha256', 'channels']);
const ID_RE = /^[A-Za-z0-9._:-]{1,200}$/;

/**
 * Transporte de fronteira do auto-post do LinkedIn. Só deixa passar:
 * - `create_post` com canal exatamente `['linkedin']` e o perfil configurado, em UMA de duas formas (no LinkedIn link e mídia são XOR):
 *   preview de link (`urlData`, sem nenhuma mídia) OU post de imagem (`imageIds` com 1 id, sem `urlData` e sem outra mídia);
 * - `prepare_media_upload` do card PNG (só `filename`, `mimeType: image/png`, `sizeBytes`, `sha256`, `channels: ['linkedin']`);
 * - `get_media_upload` (só `uploadId`).
 * Qualquer outra ferramenta (edição, exclusão, leituras, outro canal) ou argumento lança ANTES de tocar a rede.
 */
export function linkedinOnlyTransport(inner: McpTransport, profileId: string): McpTransport {
  const profile = profileId.trim();
  if (!profile) throw new DraftMappingError('perfil_ausente', 'profileId obrigatório');
  return {
    async call(tool, args) {
      if (tool === 'prepare_media_upload') {
        if (Object.keys(args).some((k) => !PREPARE_KEYS.has(k))) throw new ChannelNotAllowed('prepare_media_upload com campo fora do esperado');
        if (args.mimeType !== 'image/png') throw new ChannelNotAllowed('prepare_media_upload só aceita o card PNG');
        assertLinkedInOnlyChannels(args.channels);
        return inner.call(tool, args);
      }
      if (tool === 'get_media_upload') {
        if (Object.keys(args).length !== 1 || typeof args.uploadId !== 'string' || !ID_RE.test(args.uploadId)) throw new ChannelNotAllowed('get_media_upload só com uploadId');
        return inner.call(tool, args);
      }
      if (tool !== 'create_post') throw new ChannelNotAllowed(`ferramenta ${/^[a-z_]{1,40}$/.test(tool) ? tool : '?'} não permitida`);
      assertLinkedInOnlyChannels(args.channels);
      if (args.profileId !== profile) throw new ChannelNotAllowed('perfil diferente do configurado');
      const hasLink = args.urlData !== undefined;
      const otherMedia = MEDIA_KEYS.filter((k) => k !== 'imageIds').some((k) => args[k] !== undefined);
      if (otherMedia) throw new ChannelNotAllowed('mídia não permitida (só o card em imageIds)');
      if (args.imageIds !== undefined) {
        if (hasLink) throw new ChannelNotAllowed('urlData e mídia são exclusivos no LinkedIn');
        const ids = args.imageIds;
        if (!Array.isArray(ids) || ids.length !== 1 || typeof ids[0] !== 'string' || !ID_RE.test(ids[0])) throw new ChannelNotAllowed('imageIds deve ter exatamente 1 id');
        return inner.call(tool, args);
      }
      if (typeof args.urlData !== 'object' || args.urlData === null) throw new ChannelNotAllowed('urlData obrigatório');
      return inner.call(tool, args);
    },
  };
}

export interface LinkedInLinkPreview {
  /** URL canônica da matéria no portal. */
  url: string;
  title?: string;
  description?: string;
}

export interface LinkedInAutoMapperOptions {
  /** Id opaco do perfil (`ext_…`, de list_profiles) que tem a página LinkedIn conectada. */
  profileId: string;
  /** Chave do canal. Só `linkedin` é aceita (allowlist); qualquer outro valor lança na criação. */
  channel?: string;
  /** Preview por artigo (chave = `imageRef` do payload, que o auto-post define). */
  previews: Record<string, LinkedInLinkPreview>;
  /**
   * Card de imagem já enviado ao mLabs (chave = `imageRef`). Quando o payload aponta para um card enviado, o post vai como IMAGEM
   * (`imageIds`, sem `urlData`); senão, como preview de link. O link canônico com UTM continua no texto do post.
   */
  uploads?: Record<string, UploadedMedia>;
  /** Instante de publicação (ISO 8601 com fuso), FUTURO. Fixo por operação: as tentativas repetem os mesmos argumentos. */
  scheduledAt: string;
  now?: () => string;
}

export function linkedinScheduledLinkMapper(opts: LinkedInAutoMapperOptions): NonNullable<LiveOptions['payloadMapper']> {
  if (!opts.profileId.trim()) throw new DraftMappingError('perfil_ausente', 'profileId obrigatório');
  const channel = opts.channel ?? 'linkedin';
  assertLinkedInOnlyChannels([channel]);
  if (!Number.isFinite(Date.parse(opts.scheduledAt))) throw new RangeError('scheduledAt inválido');
  const now = opts.now ?? (() => new Date().toISOString());
  return {
    create(payload: PostPayload, idempotencyKey: string) {
      if (payload.channel !== 'linkedin') throw new ChannelNotAllowed(`payload do canal ${payload.channel}`);
      if (payload.mentions.length > 0) throw new DraftMappingError('mencao_linkedin_nao_suportada', 'create_post não tem menção para LinkedIn; use texto puro');
      const base = { profileId: opts.profileId, content: payload.text, channels: ['linkedin'], status: 'scheduled', scheduledAt: opts.scheduledAt };
      const media = opts.uploads?.[payload.imageRef];
      let args: Record<string, unknown>;
      if (media) {
        const ids = media.imageIds ?? [];
        if (ids.length !== 1 || !ids[0]) throw new DraftMappingError('midia_nao_enviada', 'o post de imagem do LinkedIn leva exatamente 1 card');
        args = { ...base, imageIds: [ids[0]], labels: [], requestId: requestIdFor(idempotencyKey) };
      } else {
        const preview = opts.previews[payload.imageRef];
        if (!preview?.url) throw new DraftMappingError('resposta_inesperada', 'preview de link ausente para o post do LinkedIn');
        const urlData: Record<string, string> = { url: preview.url };
        if (preview.title?.trim()) urlData.urlTitle = preview.title.trim();
        if (preview.description?.trim()) urlData.urlDescription = preview.description.trim();
        args = { ...base, urlData, labels: [], requestId: requestIdFor(idempotencyKey) };
      }
      assertLinkedInOnlyChannels(args.channels); // conferência final do argumento que vai ao transporte
      return { tool: 'create_post', args };
    },

    toReceipt(raw: unknown, payload: PostPayload, idempotencyKey: string): PublishReceipt {
      const id = findScheduleId(raw);
      if (!id) throw new DraftMappingError('resposta_inesperada', 'a resposta de create_post não trouxe scheduleId');
      return { id, channel: payload.channel, mode: 'live', simulated: false, createdAt: now(), status: 'scheduled', idempotencyKey };
    },
  };
}

import type { LiveOptions, McpTransport } from './live';
import type { PostPayload, PublishReceipt } from './port';
import { DraftMappingError, requestIdFor } from './create-post-draft';

// Mapeamento de `PostPayload` (canal linkedin) para `create_post` do mLabs, AGENDADO, com PREVIEW DE LINK (`urlData`) e SEM mídia.
// Esquema da ferramenta relido em 05/12/2026 (nenhuma chamada feita): obrigatórios `profileId`, `content`, `channels`; `status: 'scheduled'`
// exige `scheduledAt` ISO 8601 FUTURO; `requestId` 16–128 `[a-zA-Z0-9_-]` (reutilizado nas tentativas: o mLabs devolve o mesmo resultado);
// `urlData: { url, urlTitle?, urlDescription?, urlImage? }` só em canais com "insert link"; no linkedin `urlData` e mídia são EXCLUSIVOS (XOR):
// aqui nunca há `imageIds`/`videoIds`/`documentIds`/`mediaUrls`. `labels: []` impede que o perfil aplique as etiquetas padrão dele.
//
// CANAL ÚNICO (allowlist): o perfil do mLabs da página "Loyalty News" também guarda Instagram, Facebook, YouTube e TikTok de OUTRA empresa.
// Nada além de `channels: ['linkedin']` pode sair daqui: o mapeador recusa na criação, recusa payload de outro canal, confere o argumento
// final e, por fim, `linkedinOnlyTransport` confere de novo na fronteira da rede (só `create_post`, só `['linkedin']`, só o perfil
// configurado, nunca mídia).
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

/**
 * Transporte que só deixa passar `create_post` do LinkedIn: canal exatamente `['linkedin']`, o perfil configurado, com `urlData` e sem
 * mídia. Qualquer outra ferramenta (inclusive upload de mídia e leituras) ou argumento lança ANTES de tocar a rede.
 */
export function linkedinOnlyTransport(inner: McpTransport, profileId: string): McpTransport {
  const profile = profileId.trim();
  if (!profile) throw new DraftMappingError('perfil_ausente', 'profileId obrigatório');
  return {
    async call(tool, args) {
      if (tool !== 'create_post') throw new ChannelNotAllowed(`ferramenta ${/^[a-z_]{1,40}$/.test(tool) ? tool : '?'} não permitida`);
      assertLinkedInOnlyChannels(args.channels);
      if (args.profileId !== profile) throw new ChannelNotAllowed('perfil diferente do configurado');
      if (MEDIA_KEYS.some((k) => args[k] !== undefined)) throw new ChannelNotAllowed('mídia não permitida (urlData XOR mídia)');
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
      const preview = opts.previews[payload.imageRef];
      if (!preview?.url) throw new DraftMappingError('resposta_inesperada', 'preview de link ausente para o post do LinkedIn');
      const urlData: Record<string, string> = { url: preview.url };
      if (preview.title?.trim()) urlData.urlTitle = preview.title.trim();
      if (preview.description?.trim()) urlData.urlDescription = preview.description.trim();
      const args: Record<string, unknown> = {
        profileId: opts.profileId,
        content: payload.text,
        channels: ['linkedin'],
        status: 'scheduled',
        scheduledAt: opts.scheduledAt,
        urlData,
        labels: [],
        requestId: requestIdFor(idempotencyKey),
      };
      assertLinkedInOnlyChannels(args.channels); // conferência final do argumento que vai ao transporte
      return { tool: 'create_post', args };
    },

    toReceipt(raw: unknown, payload: PostPayload, idempotencyKey: string): PublishReceipt {
      const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
      const cands = [o.scheduleId, (o.schedule as Record<string, unknown> | undefined)?.id, (o.data as Record<string, unknown> | undefined)?.scheduleId];
      const id = cands.find((c): c is string => typeof c === 'string' && c.length > 0 && c.length <= 200);
      if (!id) throw new DraftMappingError('resposta_inesperada', 'a resposta de create_post não trouxe scheduleId');
      return { id, channel: payload.channel, mode: 'live', simulated: false, createdAt: now(), status: 'scheduled', idempotencyKey };
    },
  };
}

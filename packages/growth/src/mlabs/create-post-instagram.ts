import type { LiveOptions } from './live';
import type { PostPayload, PublishReceipt } from './port';
import { DraftMappingError, requestIdFor, type UploadedMedia } from './create-post-draft';

// Mapeamento de `PostPayload` (canal instagram) para `create_post` do mLabs, AGENDADO (publicação automática, sem aprovação humana).
// Campos conferidos contra o esquema da ferramenta (lido de novo em 05/12/2026; nenhuma chamada feita): `profileId`, `content`,
// `channels: ['instagram']`, `status: 'scheduled'` + `scheduledAt` ISO 8601 FUTURO (o esquema não tem "publicar agora": `scheduled`
// exige data futura), `imageIds` (só depois de `get_media_upload` = completed) e `requestId` (16–128 `[a-zA-Z0-9_-]`, reutilizado nas
// tentativas: o mLabs devolve o mesmo resultado em vez de criar outro post). Não manda `mentions`, `collabs`, `firstComment`,
// `locations` nem `labels`: o perfil pode aplicar padrões dele, mas nada é inventado aqui.
// NÃO verificado em conta real: o formato da resposta (procura `scheduleId`, como o mapeador de rascunho; sem ele, recusa).

export interface InstagramMapperOptions {
  /** Id opaco do perfil (`ext_…`, de list_profiles) que tem o canal Instagram conectado. */
  profileId: string;
  /** Uploads concluídos, por `imageRef`. Sem upload, recusa (Instagram exige imagem). */
  uploads: Record<string, UploadedMedia>;
  /** Instante de publicação (ISO 8601 com fuso), FUTURO. Fixo por operação: as tentativas repetem os mesmos argumentos. */
  scheduledAt: string;
  now?: () => string;
}

export function instagramScheduledMapper(opts: InstagramMapperOptions): NonNullable<LiveOptions['payloadMapper']> {
  if (!opts.profileId.trim()) throw new DraftMappingError('perfil_ausente', 'profileId obrigatório');
  if (!Number.isFinite(Date.parse(opts.scheduledAt))) throw new RangeError('scheduledAt inválido');
  const now = opts.now ?? (() => new Date().toISOString());
  return {
    create(payload: PostPayload, idempotencyKey: string) {
      if (payload.channel !== 'instagram') throw new RangeError(`mapeador do Instagram recebeu o canal ${payload.channel}`);
      const media = opts.uploads[payload.imageRef];
      if (!media?.imageIds?.length) {
        throw new DraftMappingError('midia_nao_enviada', `mídia de ${payload.imageRef} ainda não foi enviada ao mLabs (prepare_media_upload)`);
      }
      // Marcação de pessoas no Instagram exige userId de search_social_users: o publicador já manda `mentions: []` (texto puro).
      const args: Record<string, unknown> = {
        profileId: opts.profileId,
        content: payload.text,
        channels: ['instagram'],
        status: 'scheduled',
        scheduledAt: opts.scheduledAt,
        imageIds: media.imageIds,
        requestId: requestIdFor(idempotencyKey),
      };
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

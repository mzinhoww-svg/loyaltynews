import { ILLUSTRATION_CREDIT } from '@ln/contracts';

/**
 * Onde a ilustração fica guardada: a BIBLIOTECA DE MÍDIA existente (POST /api/midia/arquivo, multipart `arquivo` + `metadados`),
 * que confere tipo e sha256 pelo conteúdo, grava no Blob S3 da Vertra em `midia/<sha256>.<ext>` (com o prefixo do ambiente) e
 * devolve o registro com `direitos.url` = `{site}/api/midia/{id}/arquivo`. As leituras públicas trocam essa URL por
 * `/api/publico/midia/{id}` quando a matéria é publicada (midia.ts, `publicImagesOf`). Nada de armazenamento paralelo.
 *
 * O transporte (sessão/credencial do operador da fábrica, como em `createHttpPublishingPort`) é injetado: sem rede aqui.
 */

export interface StoreIllustrationInput {
  bytes: Uint8Array;
  mime: string;
  sha256: string;
  filename: string;
  /** texto alternativo já com o prefixo "Ilustração conceitual: " */
  alt: string;
}
export interface StoredIllustration { url: string; mediaId: string | null }

export interface IllustrationStorage {
  store(input: StoreIllustrationInput): Promise<StoredIllustration>;
}

export type MultipartPost = (req: { method: 'POST'; path: string; form: FormData }) => Promise<{ status: number; body: unknown }>;

export const MEDIA_UPLOAD_PATH = '/api/midia/arquivo';

/** Metadados do upload da ilustração: base `gerada_ia`, crédito institucional fixo (ADR-018) e nenhum dado de geração (D09). */
export function illustrationUploadMeta(alt: string) {
  return { direitos: { origem: 'ilustracao_gerada', credito: ILLUSTRATION_CREDIT, baseDeDireito: 'gerada_ia', edicoes: [], textoAlternativo: alt } } as const;
}

export function createMediaLibraryStorage(post: MultipartPost): IllustrationStorage {
  return {
    async store({ bytes, mime, filename, alt }) {
      const form = new FormData();
      form.set('arquivo', new Blob([bytes as BlobPart], { type: mime }), filename);
      form.set('metadados', JSON.stringify(illustrationUploadMeta(alt)));
      const r = await post({ method: 'POST', path: MEDIA_UPLOAD_PATH, form });
      if (r.status !== 200 && r.status !== 201) {
        const code = (r.body as { error?: { code?: string } } | null)?.error?.code ?? `HTTP_${r.status}`;
        throw new Error(`biblioteca de mídia recusou o upload: ${code}`);
      }
      const data = (r.body as { data?: { id?: unknown; direitos?: { url?: unknown; origem?: unknown } } } | null)?.data;
      const url = data?.direitos?.url;
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) throw new Error('resposta do upload sem URL do arquivo');
      // conteúdo idêntico já no acervo com OUTRA base de direito (deduplicação por sha256): não reaproveita como ilustração
      if (data?.direitos?.origem !== 'ilustracao_gerada') throw new Error('o acervo já tem este conteúdo com outra origem');
      return { url, mediaId: typeof data.id === 'string' ? data.id : null };
    },
  };
}

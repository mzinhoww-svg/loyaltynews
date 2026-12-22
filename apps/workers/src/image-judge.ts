// Juiz de relevância da foto da matéria (pedido do proprietário, 17/12/2026): o modelo de TRIAGEM (Haiku) olha a foto e a manchete.
// Mesmo portão de orçamento da Fábrica (BudgetGate: teto mensal, parada, idempotência). Custo ~US$ 0,0002 por foto.
// Qualquer falha (sem chave, orçamento, provedor não abre a imagem, resposta ilegível) = null = sem veredito: a foto fica e nada trava.
// Desligar: LN_IMAGE_JUDGE=off.
import { callAnthropic, DEFAULT_TRIAGE_MODEL, type AnthropicDeps } from '@ln/modelops';
import { IMAGE_RELEVANCE_PROMPT_VERSION, IMAGE_RELEVANCE_SYSTEM, imageRelevanceUser, parseImageVerdict, type ImageJudge } from '@ln/editorial';
import { createHash } from 'node:crypto';

/** Chaves novas para repetir a pergunta quando a execução já consta como feita (reinício ou segunda passagem na mesma foto). */
const REPETIR = 9;

export interface ImageJudgeOptions {
  deps: AnthropicDeps;
  model?: string;
  /** Baixa a foto e devolve a miniatura JPEG; sem ela, ou se falhar, vai o endereço da foto. */
  baixar?: (url: string) => Promise<Uint8Array>;
  now?: () => Date;
  log?: (l: string) => void;
}

export function createImageJudge(o: ImageJudgeOptions): ImageJudge {
  const now = o.now ?? (() => new Date());
  const log = o.log ?? ((l: string) => console.log(l));
  return async (img, article) => {
    try {
      const key = createHash('sha256').update(`${IMAGE_RELEVANCE_PROMPT_VERSION}|${article.articleId}|${img.url}`).digest('hex').slice(0, 32);
      const user = imageRelevanceUser(article, img);
      let foto: Uint8Array | null = null;
      try { foto = o.baixar ? await o.baixar(img.url) : null; } catch { foto = null; }
      const perguntar = (chave: string) => callAnthropic(o.deps, {
        task: 'classification', model: o.model ?? DEFAULT_TRIAGE_MODEL,
        system: IMAGE_RELEVANCE_SYSTEM, user,
        ...(foto ? { imageData: { mediaType: 'image/jpeg' as const, base64: Buffer.from(foto).toString('base64') } } : { imageUrl: img.url }),
        // imagem ~1.600 tokens + texto; saída curta (JSON) com folga para o pensamento adaptativo
        promptTokens: 2_500 + Math.ceil((IMAGE_RELEVANCE_SYSTEM.length + user.length) / 3), maxOutputTokens: 2_000,
        effort: 'low', stream: false, idempotencyKey: `img-relevancia:${chave}`, now: now(),
      });
      // "execução repetida" não é "sem veredito": a resposta anterior não fica guardada, e tratar como nulo deixava passar foto já RECUSADA
      // (22/12/2026: fotos de outro aeroporto e de caixas de entrega aceitas na segunda passagem)
      let out = await perguntar(key);
      for (let n = 1; n <= REPETIR && out.status === 'blocked' && out.reason === 'budget_duplicate_execution'; n++) out = await perguntar(`${key}:r${n}`);
      if (out.status !== 'ok') { log(`[workers] relevância da imagem: sem veredito para ${article.articleId} (${out.reason}: ${out.detail.slice(0, 160)}); foto mantida`); return null; }
      const v = parseImageVerdict(out.text);
      if (!v) log(`[workers] relevância da imagem: resposta ilegível para ${article.articleId}; foto mantida`);
      return v;
    } catch (e) {
      log(`[workers] relevância da imagem: falhou para ${article.articleId} (${e instanceof Error ? e.message : String(e)}); foto mantida`);
      return null;
    }
  };
}

/** LN_IMAGE_JUDGE=off desliga; qualquer outro valor (ou ausente) liga, se houver composição de modelos. */
export const imageJudgeEnabled = (env: Record<string, string | undefined>): boolean => (env['LN_IMAGE_JUDGE'] ?? '').trim().toLowerCase() !== 'off';

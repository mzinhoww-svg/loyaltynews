// Redes sociais depois da publicação (gancho `onPublished` da Fábrica autônoma). Dono: Frente 02 — LN Backend Engineer.
// Canal ATIVO: LinkedIn, página "Loyalty News" via mLabs (DP-115; canal social escolhido pelo Founder em 05/12/2026), só `channels: ['linkedin']`.
// Instagram: DESLIGADO aqui, a menos que `MLABS_INSTAGRAM_PROFILE_ID` esteja definida (o atalho `MLABS_PROFILE_ID` NÃO liga o Instagram:
// o perfil do mLabs da página LinkedIn também guarda o Instagram de outra empresa).
// Cada gancho já nunca lança; mesmo assim, cada um roda isolado: falha é só registrada e NUNCA bloqueia nem desfaz a publicação.
// Ambiente: MLABS_MCP_TOKEN (segredo), MLABS_MCP_URL (opcional), MLABS_LINKEDIN_PROFILE_ID (padrão: o da página Loyalty News; outro valor
// é recusado), MLABS_LINKEDIN_CHANNEL (padrão linkedin; outro valor é recusado), LN_SOCIAL_MAX_DAILY, LN_SOCIAL_PAUSED,
// LN_LINKEDIN_IMAGE_POST (0 = preview de link no lugar do card T01); flag `linkedin`.
import type { ArticleRecord } from '@ln/editorial';
import {
  createInstagramAutoPostFromEnv, createLinkedInAutoPostFromEnv, type AutoPostArticle, type AutoPostResult, type LinkedInAutoPostResult, type UploadLedger,
} from '@ln/growth';

type Env = Record<string, string | undefined>;
export type SocialHook = { channel: 'linkedin' | 'instagram'; run: (article: AutoPostArticle) => Promise<void> };

/** Linha de log do resultado: só id da matéria, canal, estado e código de motivo (sem texto do post, sem segredo). */
export function socialResultLine(channel: string, r: LinkedInAutoPostResult | AutoPostResult): string {
  let why = r.status === 'posted' ? `agendado=${r.scheduledAt} recibo=${r.receipt.id}` : `motivo=${r.reason}`;
  // LinkedIn: forma do post (card T01 ou preview de link) e, se o card não saiu como pedido, o código do motivo
  if (r.status === 'posted' && 'format' in r) why += ` formato=${r.format}${r.photo ? `/${r.photo}` : ''}${r.imageFallback ? ` plano_b=${r.imageFallback}` : ''}`;
  return `[workers] social ${channel}: ${r.articleId || '-'} ${r.status} ${why}`;
}

/** Roda os ganchos em sequência, cada um isolado: erro vira linha de log, nunca exceção para a Fábrica. */
export function composeOnPublished(hooks: readonly SocialHook[], log: (line: string) => void): (article: ArticleRecord) => Promise<void> {
  return async (article) => {
    for (const h of hooks) {
      try {
        await h.run(article);
      } catch (e) {
        log(`[workers] social ${h.channel}: falhou para ${article?.articleId ?? '-'}: ${e instanceof Error ? e.name : 'erro'}`);
      }
    }
  };
}

export interface SocialAutoPostOptions {
  ledger: UploadLedger;
  log?: (line: string) => void;
  /** Só testes. */
  fetchImpl?: typeof fetch;
}

/** Ganchos sociais a partir do ambiente. LinkedIn sempre (sem token, não envia nada); Instagram só com MLABS_INSTAGRAM_PROFILE_ID. */
export function socialHooksFromEnv(env: Env, o: SocialAutoPostOptions): SocialHook[] {
  const log = o.log ?? ((l: string) => console.log(l));
  const extra = o.fetchImpl ? { fetchImpl: o.fetchImpl } : {};
  const hooks: SocialHook[] = [
    { channel: 'linkedin', run: createLinkedInAutoPostFromEnv(env, { ledger: o.ledger, onResult: (r) => log(socialResultLine('linkedin', r)), ...extra }) },
  ];
  if (env.MLABS_INSTAGRAM_PROFILE_ID?.trim()) {
    const igEnv: Env = { ...env, MLABS_PROFILE_ID: undefined };
    hooks.push({ channel: 'instagram', run: createInstagramAutoPostFromEnv(igEnv, { ledger: o.ledger, onResult: (r) => log(socialResultLine('instagram', r)), ...extra }) });
  }
  return hooks;
}

export function socialOnPublishedFromEnv(env: Env, o: SocialAutoPostOptions): { channels: SocialHook['channel'][]; onPublished: (article: ArticleRecord) => Promise<void> } {
  const hooks = socialHooksFromEnv(env, o);
  return { channels: hooks.map((h) => h.channel), onPublished: composeOnPublished(hooks, o.log ?? ((l: string) => console.log(l))) };
}

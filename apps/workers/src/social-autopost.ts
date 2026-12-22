// Redes sociais depois da publicação (gancho `onPublished` da Fábrica autônoma). Dono: Frente 02 — LN Backend Engineer.
// Canal ATIVO: LinkedIn, página "Loyalty News" via mLabs (DP-115; canal social escolhido pelo Founder em 05/12/2026), só `channels: ['linkedin']`.
// Instagram: DESLIGADO aqui, a menos que `MLABS_INSTAGRAM_PROFILE_ID` esteja definida (o atalho `MLABS_PROFILE_ID` NÃO liga o Instagram:
// o perfil do mLabs da página LinkedIn também guarda o Instagram de outra empresa).
// Cada gancho já nunca lança; mesmo assim, cada um roda isolado: falha é só registrada e NUNCA bloqueia nem desfaz a publicação.
// Ambiente: MLABS_MCP_TOKEN (segredo), MLABS_MCP_URL (opcional), MLABS_LINKEDIN_PROFILE_ID (padrão: o da página Loyalty News; outro valor
// é recusado), MLABS_LINKEDIN_CHANNEL (padrão linkedin; outro valor é recusado), LN_SOCIAL_MAX_DAILY, LN_SOCIAL_PAUSED,
// LN_LINKEDIN_IMAGE_POST (0 = preview de link no lugar do card T01); flag `linkedin`.
import type { ArticleRecord } from '@ln/editorial';
import { SEED_SOURCES, SourceRegistry, sourcePriority } from '@ln/editorial';
import {
  createInstagramAutoPostFromEnv, createLinkedInAutoPostFromEnv, type AutoPostArticle, type AutoPostResult, type LinkedInAutoPostResult, type UploadLedger,
} from '@ln/growth';

import { guardarMotivo, motivoDe } from './linkedin-pendencias';

type Env = Record<string, string | undefined>;
export type SocialHook = { channel: 'linkedin' | 'instagram'; run: (article: AutoPostArticle) => Promise<void> };

/** Linha de log do resultado: só id da matéria, canal, estado e código de motivo (sem texto do post, sem segredo). */
export function socialResultLine(channel: string, r: LinkedInAutoPostResult | AutoPostResult): string {
  let why = r.status === 'posted' ? `agendado=${r.scheduledAt} recibo=${r.receipt.id}` : `motivo=${r.reason}${'detail' in r && Array.isArray(r.detail) && r.detail.length ? ` (${[...new Set(r.detail)].slice(0, 4).join(', ').slice(0, 160)})` : ''}`;
  // LinkedIn: forma do post (card T01 ou preview de link) e, se o card não saiu como pedido, o código do motivo
  if (r.status === 'posted' && 'format' in r) why += ` formato=${r.format}${r.photo ? `/${r.photo}` : ''}${r.imageFallback ? ` plano_b=${r.imageFallback}` : ''}${'via' in r && r.via ? ` via=${r.via}` : ''}${'mentions' in r && r.mentions ? ` mencoes=${r.mentions}` : ''}${'directFallback' in r && r.directFallback ? ` reserva=${r.directFallback}` : ''}`;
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

/**
 * DP-126 (proprietário, 07/12/2026): LinkedIn sem teto numérico, mas só com as PRINCIPAIS do dia, para não virar spam. Principal =
 * (a) a notícia mais replicada entre os portais: a mesma história trazida por pelo menos REPLICA_MIN_PORTAIS fontes distintas (a de origem
 * e as réplicas que a coleta descartou como repetição); (b) fonte oficial ou do setor (prioridade 1 ou 2: programa, sala de imprensa,
 * RI, associação, regulador); (c) editorial próprio (conteúdo autoral). O resto fica só no site.
 */
export const REPLICA_MIN_PORTAIS = 2;
export function isPrincipal(
  article: Pick<ArticleRecord, 'evidences'> & { draft?: { autoral?: unknown } },
  registry: Pick<SourceRegistry, 'get'> = new SourceRegistry(SEED_SOURCES),
  portais = 1,
): boolean {
  if (article.draft?.autoral) return true;
  if (portais >= REPLICA_MIN_PORTAIS) return true;
  const src = article.evidences?.[0]?.sourceId ? registry.get(article.evidences[0].sourceId) : undefined;
  return sourcePriority(src) <= 2;
}

/** Réplicas por matéria no registro durável: chave `replicas:<matéria>`, valor = ids das fontes distintas (sem a de origem). */
const replicaKey = (articleId: string) => `replicas:${articleId}`;
async function readReplicas(ledger: UploadLedger, articleId: string): Promise<string[]> {
  const e = await ledger.get(replicaKey(articleId)).catch(() => null);
  return e?.imageId ? e.imageId.split(',').filter(Boolean) : [];
}
/** Quantos portais trazem a mesma história (origem + réplicas). */
export async function portaisDa(ledger: UploadLedger, article: Pick<ArticleRecord, 'articleId' | 'evidences'>): Promise<number> {
  const origem = article.evidences?.[0]?.sourceId;
  return 1 + (await readReplicas(ledger, article.articleId)).filter((s) => s !== origem).length;
}
/**
 * Grava as réplicas da rodada (repetição vinda de OUTRA fonte: mesmo texto, texto parecido ou a mesma URL já conhecida) e devolve as
 * matérias que passaram a ter REPLICA_MIN_PORTAIS portais nesta gravação.
 */
export async function registrarReplicas(ledger: UploadLedger, dups: ReadonlyArray<{ of: string; sourceId?: string; reason: string }>, origemDe: (articleId: string) => Promise<string | undefined>): Promise<string[]> {
  const porMateria = new Map<string, Set<string>>();
  for (const d of dups) if (d.sourceId) (porMateria.get(d.of) ?? porMateria.set(d.of, new Set()).get(d.of)!).add(d.sourceId);
  const cruzaram: string[] = [];
  for (const [of, fontes] of porMateria) {
    const origem = await origemDe(of);
    const antes = new Set((await readReplicas(ledger, of)).filter((s) => s !== origem));
    const depois = new Set(antes);
    for (const f of fontes) if (f !== origem) depois.add(f);
    if (depois.size === antes.size) continue;
    await ledger.delete(replicaKey(of)).catch(() => undefined);
    await ledger.putIfAbsent(replicaKey(of), { imageId: [...depois].join(',').slice(0, 1000), at: new Date().toISOString() });
    if (1 + antes.size < REPLICA_MIN_PORTAIS && 1 + depois.size >= REPLICA_MIN_PORTAIS) cruzaram.push(of);
  }
  return cruzaram;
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
    { channel: 'linkedin', run: onlyPrincipal(createLinkedInAutoPostFromEnv(env, { ledger: o.ledger, onResult: (r) => { log(socialResultLine('linkedin', r)); void guardarMotivo(o.ledger, r.articleId, motivoDe(r)); }, ...extra }), o.ledger, log, sprintAte(env)) },
  ];
  if (env.MLABS_INSTAGRAM_PROFILE_ID?.trim()) {
    const igEnv: Env = { ...env, MLABS_PROFILE_ID: undefined };
    hooks.push({ channel: 'instagram', run: createInstagramAutoPostFromEnv(igEnv, { ledger: o.ledger, onResult: (r) => log(socialResultLine('instagram', r)), ...extra }) });
  }
  return hooks;
}

/**
 * Sprint de publicação (dono, 17/12/2026: "publicar o máximo possível nos próximos 15 dias ... no LinkedIn com marcações"):
 * `LN_LINKEDIN_SPRINT_ATE=AAAA-MM-DD` faz TODA matéria publicada ir ao LinkedIn até essa data (inclusive, horário de Brasília), sem o
 * filtro de principais do dia. Depois da data, ou sem a variável, volta a regra da DP-126. Data inválida = sem sprint.
 */
export function sprintAte(env: Env): string | null {
  const v = env.LN_LINKEDIN_SPRINT_ATE?.trim();
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
export function emSprint(ate: string | null, now: Date = new Date()): boolean {
  if (!ate) return false;
  const hojeBrt = new Date(now.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  return hojeBrt <= ate;
}

/** LinkedIn só com as principais do dia (DP-126); as demais ficam só no site e saem no log com motivo próprio. */
function onlyPrincipal(run: (article: AutoPostArticle) => Promise<void>, ledger: UploadLedger, log: (l: string) => void, sprint: string | null = null): (article: AutoPostArticle) => Promise<void> {
  const registry = new SourceRegistry(SEED_SOURCES);
  return async (article) => {
    const rec = article as unknown as Pick<ArticleRecord, 'evidences' | 'articleId'> & { draft?: { autoral?: unknown } };
    const portais = await portaisDa(ledger, rec);
    if (emSprint(sprint) && !isPrincipal(rec, registry, portais)) {
      log(`[workers] social linkedin: ${rec.articleId ?? '-'} sprint=${sprint} portais=${portais}`);
      await run(article);
      return;
    }
    if (!isPrincipal(rec, registry, portais)) { log(`[workers] social linkedin: ${rec.articleId ?? '-'} skipped motivo=nao_principal portais=${portais}`); if (rec.articleId) await guardarMotivo(ledger, rec.articleId, 'nao_principal'); return; }
    await run(article);
  };
}

export function socialOnPublishedFromEnv(env: Env, o: SocialAutoPostOptions): {
  channels: SocialHook['channel'][];
  onPublished: (article: ArticleRecord) => Promise<void>;
  /** Réplicas da rodada; devolve as matérias que passaram a ser das mais replicadas (para o LinkedIn reavaliar). */
  onDuplicates: (dups: ReadonlyArray<{ of: string; sourceId?: string; reason: string }>, origemDe: (articleId: string) => Promise<string | undefined>) => Promise<string[]>;
} {
  const hooks = socialHooksFromEnv(env, o);
  return {
    channels: hooks.map((h) => h.channel),
    onPublished: composeOnPublished(hooks, o.log ?? ((l: string) => console.log(l))),
    onDuplicates: (dups, origemDe) => registrarReplicas(o.ledger, dups, origemDe),
  };
}

// Publicação na página Loyalty News pelo Postiz Cloud (API pública v1), escolhido pelo proprietário em 17/12/2026 para ter as menções a
// empresas enquanto o app próprio do LinkedIn não tem a Community Management API aprovada. O Postiz usa o app aprovado dele: a menção
// sai como `<span data-mention-id="<id da página>">` no HTML do post e o Postiz converte em `@[Nome](urn:li:organization:<id>)`,
// escapando o resto do texto. Só o canal `linkedin-page` (página de empresa); perfil pessoal é recusado.
// Chave só como env `LN_POSTIZ_API_KEY` no worker (repo público).

import { findCompanies, MENTION_LINE_PREFIX, type CompanyPage, LINKEDIN_COMPANY_PAGES } from './mentions';
import type { OrgMention } from './little-text';

export const POSTIZ_API_BASE_DEFAULT = 'https://api.postiz.com/public/v1';
export const POSTIZ_LINKEDIN_PAGE = 'linkedin-page';

export interface PostizConfig {
  apiKey: string;
  baseUrl: string;
  /** Canal do Postiz (id da integração). Vazio: o único canal `linkedin-page` ativo da conta. */
  integrationId?: string;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}

/** `certainNotPublished`: nada foi publicado (pode cair na mLabs). Falso: o post pode ter saído. */
export class PostizError extends Error {
  constructor(
    readonly stage: 'canal' | 'imagem' | 'post',
    readonly status: number | null,
    readonly certainNotPublished: boolean,
    readonly detail?: string,
  ) {
    super(`postiz:${stage}:${status ?? 'rede'}${detail ? `:${detail}` : ''}`);
    this.name = 'PostizError';
  }
  get reason(): string {
    return `postiz_${this.stage}:${this.status ?? 'rede'}${this.detail ? `:${this.detail}` : ''}`;
  }
}

async function call(cfg: PostizConfig, path: string, init: RequestInit): Promise<Response> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), cfg.timeoutMs);
  try {
    return await cfg.fetchImpl(`${cfg.baseUrl}${path}`, { ...init, headers: { Authorization: cfg.apiKey, ...(init.headers ?? {}) }, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}

interface PostizIntegration { id: string; identifier: string; disabled?: boolean; name?: string }

/** Id do canal LinkedIn Page. Qualquer falha aqui = nada publicado. */
export async function resolvePostizChannel(cfg: PostizConfig): Promise<string> {
  let res: Response;
  try {
    res = await call(cfg, '/integrations', { method: 'GET' });
  } catch {
    throw new PostizError('canal', null, true);
  }
  if (!res.ok) throw new PostizError('canal', res.status, true);
  const list = (await res.json().catch(() => null)) as PostizIntegration[] | null;
  if (!Array.isArray(list)) throw new PostizError('canal', res.status, true, 'resposta');
  const pages = list.filter((i) => i && i.identifier === POSTIZ_LINKEDIN_PAGE && !i.disabled);
  if (cfg.integrationId) {
    if (!pages.some((p) => p.id === cfg.integrationId)) throw new PostizError('canal', res.status, true, 'canal_nao_e_pagina');
    return cfg.integrationId;
  }
  if (pages.length !== 1) throw new PostizError('canal', res.status, true, pages.length ? 'varios_canais' : 'sem_canal');
  return pages[0]!.id;
}

/** Sobe o PNG do card. Qualquer falha aqui = nada publicado. */
export async function uploadPostizImage(cfg: PostizConfig, png: Uint8Array): Promise<{ id: string; path: string }> {
  const form = new FormData();
  form.append('file', new Blob([png as unknown as BlobPart], { type: 'image/png' }), 'card-loyalty-news.png');
  let res: Response;
  try {
    res = await call(cfg, '/upload', { method: 'POST', body: form });
  } catch {
    throw new PostizError('imagem', null, true);
  }
  if (!res.ok) throw new PostizError('imagem', res.status, true);
  const body = (await res.json().catch(() => null)) as { id?: unknown; path?: unknown } | null;
  if (!body || typeof body.id !== 'string' || typeof body.path !== 'string' || !/^https:\/\//.test(body.path)) {
    throw new PostizError('imagem', res.status, true, 'resposta');
  }
  return { id: body.id, path: body.path };
}

/** Publica agora. 4xx = recusado (nada publicado); rede/5xx = incerto. Devolve o id do post no Postiz. */
export async function createPostizPost(cfg: PostizConfig, channelId: string, html: string, image: { id: string; path: string }, now: Date): Promise<string> {
  const payload = {
    type: 'now',
    date: now.toISOString(),
    shortLink: false,
    tags: [],
    posts: [{ integration: { id: channelId }, value: [{ content: html, image: [image] }], settings: { __type: POSTIZ_LINKEDIN_PAGE } }],
  };
  let res: Response;
  try {
    res = await call(cfg, '/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  } catch {
    throw new PostizError('post', null, false);
  }
  if (res.status >= 400 && res.status < 500) throw new PostizError('post', res.status, true);
  if (!res.ok) throw new PostizError('post', res.status, false);
  const body = (await res.json().catch(() => null)) as Array<{ postId?: unknown }> | null;
  const id = Array.isArray(body) && typeof body[0]?.postId === 'string' ? body[0].postId : null;
  return `postiz:${id ?? 'sem_id'}`;
}

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function mentionSpan(c: OrgMention): string {
  if (!/^\d{1,20}$/.test(c.orgId)) throw new Error('org_id_invalido');
  const label = escHtml(c.name);
  return `<span data-mention-id="${c.orgId}" data-mention-label="${label}">@${label}</span>`;
}

export interface PostizContent {
  /** HTML do post (um `<p>` por linha), como o editor do Postiz grava. */
  html: string;
  mentioned: OrgMention[];
}

/**
 * Mesmo texto do post da mLabs, em HTML do Postiz, com a linha "Na matéria: @Empresa, …" antes da linha do link (mesma regra de
 * `buildCommentary`). O texto NÃO é escapado em little text: o Postiz faz isso e preserva só as menções.
 */
export function buildPostizContent(text: string, pages: readonly CompanyPage[] = LINKEDIN_COMPANY_PAGES): PostizContent {
  const companies = findCompanies(text, pages);
  let lines = text.replace(/\n+$/, '').split('\n').map((l) => escHtml(l));
  if (companies.length) {
    const raw = text.replace(/\n+$/, '').split('\n');
    let at = raw.findIndex((l) => /https?:\/\//.test(l));
    if (at < 0) at = raw.length;
    const head = lines.slice(0, at);
    while (head.length && !head[head.length - 1]!.trim()) head.pop();
    const tail = lines.slice(at);
    const mention = `${MENTION_LINE_PREFIX} ${companies.map(mentionSpan).join(', ')}`;
    lines = tail.length ? [...head, '', mention, '', ...tail] : [...head, '', mention];
  }
  const html = lines.map((l) => `<p>${l}</p>`).join('');
  return { html, mentioned: companies.map((c) => ({ name: c.name, orgId: c.orgId })) };
}

/**
 * Configuração pelo ambiente. Liga só com `LN_POSTIZ_API_KEY` E `LN_POSTIZ=1` (a chave sozinha não publica: o proprietário vê um post
 * de exemplo antes de ligar). Nulo também com `LN_POSTIZ_URL` que não seja HTTPS. `LN_POSTIZ_INTEGRATION_ID` fixa o canal.
 */
export function postizFromEnv(env: Record<string, string | undefined>, fetchImpl?: typeof fetch): PostizConfig | null {
  const apiKey = env.LN_POSTIZ_API_KEY?.trim();
  if (!apiKey || env.LN_POSTIZ?.trim() !== '1') return null;
  const baseUrl = (env.LN_POSTIZ_URL?.trim() || POSTIZ_API_BASE_DEFAULT).replace(/\/+$/, '');
  if (!/^https:\/\//.test(baseUrl)) return null;
  const integrationId = env.LN_POSTIZ_INTEGRATION_ID?.trim() || undefined;
  return { apiKey, baseUrl, ...(integrationId ? { integrationId } : {}), fetchImpl: fetchImpl ?? fetch, timeoutMs: 60_000 };
}

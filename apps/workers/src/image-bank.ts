// Banco de imagens próprio sobre o PostgreSQL (tabela image_bank, migração 0039). Dono: Frente 02 — LN Backend Engineer.
// Pedido do proprietário (07/12/2026): toda matéria vai ao ar com foto real, nunca ilustração abstrata, e a etapa de imagem NUNCA trava a
// publicação. Ordem: og:image da página da fonte (decideImage) → foto do BANCO por etiquetas (aqui) → imagem padrão da editoria (Portal).
//  - povoar: na subida do worker, as fotos já publicadas (registro editorial da Fábrica + matérias do Portal, inclusive as do Studio);
//    depois, cada matéria publicada com foto entra sozinha (`collect`, no onPublished);
//  - usar: antes de publicar, matéria aprovada SEM imagem recebe a foto do banco que melhor casa com as etiquetas (`illustrate`, pelo
//    illustrateSafely da Fábrica: falha ou gate reprovado volta o registro ao que era e a publicação segue).
// Só endereço, crédito, link e base de direito da imagem; nenhum dado pessoal.
import { createHash } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import {
  bankEntryFromDecision, bankEntryFromPortal, bankImageDecision, imageTagsFor, pickBankImage,
  type ArticleRecord, type BankImage, type EditorialStore, type ImageRightsBasis, type NewBankImage,
} from '@ln/editorial';

export const bankImageId = (url: string): string => createHash('sha256').update(url).digest('hex');

export interface ImageBankRepo {
  /** Primeira gravação vence (ON CONFLICT DO NOTHING). Devolve true se entrou. */
  add(entry: NewBankImage): Promise<boolean>;
  /** Fotos ativas com ao menos uma etiqueta em comum. */
  candidates(tags: readonly string[]): Promise<BankImage[]>;
  markUsed(id: string, at: Date): Promise<void>;
}

export class PgImageBank implements ImageBankRepo {
  constructor(private readonly db: Db) {}

  async add(e: NewBankImage): Promise<boolean> {
    const r = await this.db.insert(schema.imageBank).values({
      id: e.id, url: e.url, credit: e.credit.slice(0, 300), creditLink: e.creditLink, basis: e.basis, alt: e.alt, tags: e.tags,
      editoria: e.editoria, sourceId: e.sourceId, origin: e.origin, firstArticleId: e.firstArticleId,
    }).onConflictDoNothing({ target: schema.imageBank.id }).returning({ id: schema.imageBank.id });
    return r.length > 0;
  }

  async candidates(tags: readonly string[]): Promise<BankImage[]> {
    if (!tags.length) return [];
    const rows = await this.db.select().from(schema.imageBank)
      .where(and(eq(schema.imageBank.active, true), sql`${schema.imageBank.tags} && ${sql.param([...tags])}::text[]`))
      .limit(500);
    return rows.map((r) => ({
      id: r.id, url: r.url, credit: r.credit, creditLink: r.creditLink, basis: r.basis as ImageRightsBasis, alt: r.alt, tags: r.tags,
      editoria: r.editoria, sourceId: r.sourceId, useCount: r.useCount, lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
    }));
  }

  async markUsed(id: string, at: Date): Promise<void> {
    await this.db.update(schema.imageBank)
      .set({ useCount: sql`${schema.imageBank.useCount} + 1`, lastUsedAt: at })
      .where(eq(schema.imageBank.id, id));
  }
}

/** Hosts do próprio portal (a imagem padrão da editoria nunca entra no banco). */
export function ownHostsFrom(env: Record<string, string | undefined>): string[] {
  const hosts = ['loyaltynews.com.br'];
  for (const k of ['NEXT_PUBLIC_SITE_URL', 'LN_SITE_URL']) {
    try { if (env[k]) hosts.push(new URL(env[k]!).hostname.replace(/^www\./, '')); } catch { /* endereço inválido: ignora */ }
  }
  return [...new Set(hosts)];
}

const isPublished = (s: string) => s === 'publicado' || s === 'corrigido';

export interface BackfillReport { lidas: number; novas: number }

/** Povoa o banco com as fotos já publicadas. Idempotente (a mesma foto não entra duas vezes); roda na subida do worker. */
export async function backfillImageBank(o: { db: Db; store: EditorialStore; bank?: ImageBankRepo; ownHosts?: readonly string[] }): Promise<BackfillReport> {
  const bank = o.bank ?? new PgImageBank(o.db);
  const hosts = o.ownHosts ?? ['loyaltynews.com.br'];
  const entries: NewBankImage[] = [];
  for (const rec of await o.store.listArticles()) {
    if (!isPublished(rec.status) || !rec.draft) continue;
    const e = bankEntryFromDecision({ articleId: rec.articleId, editoria: rec.editoria, headline: rec.draft.headline, subtitulo: rec.draft.subtitulo ?? null, resumo: rec.draft.resumo, image: rec.draft.image }, bankImageId, hosts);
    if (e) entries.push(e);
  }
  const portal = await o.db.select({
    id: schema.articles.id, slug: schema.articles.slug, editoria: schema.articles.editoria, titulo: schema.articles.titulo,
    subtitulo: schema.articles.subtitulo, resumo: schema.articles.resumo, imagem: schema.articles.imagem,
  }).from(schema.articles).where(inArray(schema.articles.status, ['publicado', 'corrigido']));
  for (const a of portal) {
    const e = bankEntryFromPortal(a, bankImageId, hosts);
    if (e) entries.push(e);
  }
  let novas = 0;
  for (const e of entries) if (await bank.add(e)) novas++;
  return { lidas: entries.length, novas };
}

export interface ImageBankHooks {
  /** Gancho `illustrate` da Fábrica: matéria aprovada sem imagem recebe a foto do banco. Sem foto que case, não mexe em nada. */
  illustrate(rec: ArticleRecord): Promise<void>;
  /** Depois da publicação: a foto da matéria entra no banco (se ainda não estiver). Erro só é registrado. */
  collect(rec: ArticleRecord): Promise<void>;
}

export function createImageBankHooks(o: { store: EditorialStore; bank: ImageBankRepo; ownHosts?: readonly string[]; log?: (l: string) => void; now?: () => Date }): ImageBankHooks {
  const log = o.log ?? ((l: string) => console.log(l));
  const now = o.now ?? (() => new Date());
  const hosts = o.ownHosts ?? ['loyaltynews.com.br'];
  return {
    async illustrate(rec) {
      const d = rec.draft;
      if (!d || d.image.mode !== 'none') return;
      const tags = imageTagsFor({ editoria: rec.editoria, headline: d.headline, subtitulo: d.subtitulo ?? null, resumo: d.resumo, sourceId: rec.evidences[0]?.sourceId ?? null });
      const pick = pickBankImage(await o.bank.candidates(tags), tags, now());
      if (!pick) { log(`[workers] banco de imagens: nenhuma foto casa com ${rec.articleId} (${tags.filter((t) => !t.startsWith('fonte:')).join(',') || 'sem etiquetas'}); segue com a imagem da editoria`); return; }
      await o.store.putArticle({ ...rec, draft: { ...d, image: bankImageDecision(pick.image) } });
      await o.bank.markUsed(pick.image.id, now());
      log(`[workers] banco de imagens: ${rec.articleId} recebeu a foto ${pick.image.id.slice(0, 12)} (${pick.matched.join(',')})`);
    },
    async collect(rec) {
      const d = rec.draft;
      if (!d) return;
      const e = bankEntryFromDecision({ articleId: rec.articleId, editoria: rec.editoria, headline: d.headline, subtitulo: d.subtitulo ?? null, resumo: d.resumo, image: d.image }, bankImageId, hosts);
      if (e && await o.bank.add(e)) log(`[workers] banco de imagens: foto de ${rec.articleId} guardada (${e.tags.filter((t) => !t.startsWith('fonte:')).join(',')})`);
    },
  };
}

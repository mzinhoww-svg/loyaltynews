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
  bankEntryFromDecision, bankEntryFromPortal, bankImageDecision, eachArticlesWhere, imageTagsFor, looksLikeNonPhoto, rankBankImages,
  rasterInfo, type ArticleRecord, type BankImage, type EditorialStore, type ImageJudge, type ImageRightsBasis, type NewBankImage,
} from '@ln/editorial';

export const bankImageId = (url: string): string => createHash('sha256').update(url).digest('hex');

export interface ImageBankRepo {
  /** Primeira gravação vence (ON CONFLICT DO NOTHING). Devolve true se entrou. */
  add(entry: NewBankImage): Promise<boolean>;
  /** Fotos ativas com ao menos uma etiqueta em comum. */
  candidates(tags: readonly string[]): Promise<BankImage[]>;
  markUsed(id: string, at: Date): Promise<void>;
  /** Tira a foto do banco (banner, cartaz, arte com texto): não volta a ser escolhida. */
  deactivate(id: string): Promise<void>;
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
      editoria: r.editoria, sourceId: r.sourceId, firstArticleId: r.firstArticleId, useCount: r.useCount, lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
    }));
  }

  async markUsed(id: string, at: Date): Promise<void> {
    await this.db.update(schema.imageBank)
      .set({ useCount: sql`${schema.imageBank.useCount} + 1`, lastUsedAt: at })
      .where(eq(schema.imageBank.id, id));
  }

  async deactivate(id: string): Promise<void> {
    await this.db.update(schema.imageBank).set({ active: false }).where(eq(schema.imageBank.id, id));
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


export interface BackfillReport { lidas: number; novas: number }

/** Povoa o banco com as fotos já publicadas. Idempotente (a mesma foto não entra duas vezes); roda na subida do worker. */
export async function backfillImageBank(o: { db: Db; store: EditorialStore; bank?: ImageBankRepo; ownHosts?: readonly string[] }): Promise<BackfillReport> {
  const bank = o.bank ?? new PgImageBank(o.db);
  const hosts = o.ownHosts ?? ['loyaltynews.com.br'];
  const entries: NewBankImage[] = [];
  await eachArticlesWhere(o.store, { statuses: ['publicado', 'corrigido'] }, (lote) => {
    for (const rec of lote) {
      if (!rec.draft) continue;
      const e = bankEntryFromDecision({ articleId: rec.articleId, editoria: rec.editoria, headline: rec.draft.headline, subtitulo: rec.draft.subtitulo ?? null, resumo: rec.draft.resumo, image: rec.draft.image }, bankImageId, hosts);
      if (e) entries.push(e);
    }
  });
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

/** Menor que isto fica borrada na matéria e o card do LinkedIn a recusa (ícones de 32 px e miniaturas de 150 px foram ao ar em dezembro/2026). */
export const LARGURA_MINIMA = 600;
export const ALTURA_MINIMA = 300;
/** Mede a foto pelos bytes: true = pequena demais; false = serve; null = não deu para medir (a foto fica: a checagem nunca trava a publicação). */
export type MedirFoto = (url: string) => Promise<boolean | null>;
export const medirFotoCom = (buscar: (url: string) => Promise<Uint8Array>): MedirFoto => async (url) => {
  try { const i = rasterInfo(await buscar(url)); return i ? i.width < LARGURA_MINIMA || i.height < ALTURA_MINIMA : null; } catch { return null; }
};

/** WordPress publica miniaturas como `foto-150x150.jpg`; o endereço sem o tamanho é o arquivo original. Null quando não há o que tirar. */
export function fotoOriginal(url: string): string | null {
  const m = /^([^?#]+)-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))(?:[?#].*)?$/i.exec(url);
  return m ? `${m[1]}${m[2]}` : null;
}

/** Fotos do banco que o juiz pode olhar por matéria (cada uma é uma chamada barata ao modelo de triagem). */
export const BANK_JUDGE_TRIES = 3;
/** Fotos do banco medidas por matéria (cada uma é um download): teto para a etapa não segurar a rodada. */
export const BANK_SIZE_TRIES = 8;

export function createImageBankHooks(o: { store: EditorialStore; bank: ImageBankRepo; ownHosts?: readonly string[]; log?: (l: string) => void; now?: () => Date; judge?: ImageJudge; pequena?: MedirFoto }): ImageBankHooks {
  const log = o.log ?? ((l: string) => console.log(l));
  const now = o.now ?? (() => new Date());
  const hosts = o.ownHosts ?? ['loyaltynews.com.br'];
  /** A escolha da foto leva minutos: se a matéria mudou de estado nesse meio-tempo (foi publicada), a cópia antiga não volta por cima. */
  const gravar = async (rec: ArticleRecord, nova: ArticleRecord): Promise<void> => {
    const atual = await o.store.getArticle(rec.articleId);
    if (atual && atual.status !== rec.status) { log(`[workers] banco de imagens: foto não gravada em ${rec.articleId} (registro já em ${atual.status})`); return; }
    await o.store.putArticle(nova);
  };
  return {
    async illustrate(rec) {
      if (!rec.draft) return;
      let d = rec.draft;
      const article = { articleId: rec.articleId, headline: d.headline, resumo: d.resumo, editoria: rec.editoria };
      // 1) og:image da fonte: fica se o juiz não recusar (sem juiz ou sem veredito, fica como sempre ficou)
      let rejectedOg: string | null = null;
      let ampliada = false;
      let reserva = false;
      if (d.image.mode === 'source_image' && o.pequena && await o.pequena(d.image.url)) {
        const maior = fotoOriginal(d.image.url);
        if (maior && await o.pequena(maior) === false) { d = { ...d, image: { ...d.image, url: maior } }; ampliada = true; }
      }
      if (d.image.mode === 'source_image') {
        const img = d.image;
        if (looksLikeNonPhoto(img.url)) rejectedOg = 'endereço de banner/logotipo';
        else if (await o.pequena?.(img.url)) rejectedOg = `menor que ${LARGURA_MINIMA}×${ALTURA_MINIMA}`;
        else if (o.judge) {
          const v = await o.judge({ url: img.url, alt: img.alt ?? null, credit: img.credit }, article);
          if (v && !v.fits) { rejectedOg = `${v.kind}: ${v.reason || 'sem motivo'}`; reserva = v.kind === 'source_art'; }
        }
        if (!rejectedOg) { if (ampliada) await gravar(rec, { ...rec, draft: d }); return; }
        log(`[workers] relevância da imagem: foto da fonte recusada em ${rec.articleId} (${rejectedOg}); tenta o banco`);
      } else if (d.image.mode !== 'none') return;
      // 2) banco próprio por etiquetas, na ordem; o juiz pode recusar (banner/arte sai do banco de vez)
      const tags = imageTagsFor({ editoria: rec.editoria, headline: d.headline, subtitulo: d.subtitulo ?? null, resumo: d.resumo, sourceId: rec.evidences[0]?.sourceId ?? null });
      const ranked = rankBankImages(await o.bank.candidates(tags), tags, now());
      let tries = 0;
      let medidas = 0;
      for (const pick of ranked) {
        if (o.pequena) {
          if (medidas >= BANK_SIZE_TRIES) break;
          medidas++;
          if (await o.pequena(pick.image.url)) { await o.bank.deactivate(pick.image.id); log(`[workers] banco de imagens: foto ${pick.image.id.slice(0, 12)} desativada (menor que ${LARGURA_MINIMA}×${ALTURA_MINIMA})`); continue; }
        }
        if (o.judge) {
          if (tries >= BANK_JUDGE_TRIES) break;
          tries++;
          const origem = pick.image.firstArticleId ? (await o.store.getArticle(pick.image.firstArticleId))?.draft?.headline ?? null : null;
          const v = await o.judge({ url: pick.image.url, alt: pick.image.alt, credit: pick.image.credit, origem }, article);
          if (v && !v.fits) {
            if (v.kind === 'not_a_photo') { await o.bank.deactivate(pick.image.id); log(`[workers] banco de imagens: foto ${pick.image.id.slice(0, 12)} desativada (${v.reason || 'não é foto'})`); }
            else log(`[workers] banco de imagens: foto ${pick.image.id.slice(0, 12)} recusada para ${rec.articleId} (${v.reason || 'sem relação'})`);
            continue;
          }
        }
        await gravar(rec, { ...rec, draft: { ...d, image: bankImageDecision(pick.image) } });
        await o.bank.markUsed(pick.image.id, now());
        log(`[workers] banco de imagens: ${rec.articleId} recebeu a foto ${pick.image.id.slice(0, 12)} (${pick.matched.join(',')})`);
        return;
      }
      // 3) arte da própria fonte sobre o assunto: melhor que a imagem genérica da editoria
      if (reserva) {
        if (ampliada) await gravar(rec, { ...rec, draft: d });
        log(`[workers] banco de imagens: nenhuma foto casa com ${rec.articleId}; fica a arte da fonte sobre o assunto`);
        return;
      }
      // 4) nada serve: sem foto própria, o Portal mostra a imagem padrão da editoria
      if (rejectedOg) await gravar(rec, { ...rec, draft: { ...d, image: { mode: 'none', reason: `foto da fonte recusada na checagem de relevância (${rejectedOg})`.slice(0, 300) } } });
      log(`[workers] banco de imagens: nenhuma foto casa com ${rec.articleId} (${tags.filter((t) => !t.startsWith('fonte:')).join(',') || 'sem etiquetas'}); segue com a imagem da editoria`);
    },
    async collect(rec) {
      const d = rec.draft;
      if (!d) return;
      const e = bankEntryFromDecision({ articleId: rec.articleId, editoria: rec.editoria, headline: d.headline, subtitulo: d.subtitulo ?? null, resumo: d.resumo, image: d.image }, bankImageId, hosts);
      if (e && await o.bank.add(e)) log(`[workers] banco de imagens: foto de ${rec.articleId} guardada (${e.tags.filter((t) => !t.startsWith('fonte:')).join(',')})`);
    },
  };
}

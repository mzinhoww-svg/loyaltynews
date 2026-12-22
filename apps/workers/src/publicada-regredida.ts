// Matéria no ar cujo registro editorial voltou a 'aprovado' (22/12/2026). Causa: o lote do acervo e a rodada da Fábrica tratavam a mesma
// aprovada ao mesmo tempo; uma publicava e a outra, ainda escolhendo a foto, gravava por cima a cópia antiga do registro. Daí em diante toda
// rodada tentava publicar de novo (PUBLISHED_IMMUTABLE) e a matéria sumia das conferências de "já publicada" (repetidas, correções).
// O conserto usa só o que a publicação deixou gravado: `articles` no ar, a auditoria `article.published` e o recibo citado nela.
import { sql } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { publicArticleUrl, type ArticleRecord, type EditorialStore } from '@ln/editorial';

export const RESTAURO_ACAO = 'editorial.publicada_restaurada';

interface Linha { id: string; slug: string; status: 'publicado' | 'corrigido'; recibo: string; sha: string; em: string }

export async function restaurarPublicadas(o: { db: Db; store: EditorialStore; siteBaseUrl: string; now?: () => Date; log?: (l: string) => void }): Promise<string[]> {
  const log = o.log ?? ((l: string) => console.log(l));
  const at = (o.now ?? (() => new Date()))().toISOString();
  // quase sempre vazio: a trilha inteira só é lida quando há mesmo o que consertar
  const suspeitas = (await o.db.execute(sql`
    SELECT 1 FROM editorial_article a JOIN articles p ON p.id = a.article_id AND p.status IN ('publicado', 'corrigido') WHERE a.status = 'aprovado' LIMIT 1`)) as unknown as { rows: unknown[] };
  if (!suspeitas.rows.length) return [];
  const r = await o.db.execute(sql`
    SELECT DISTINCT ON (a.article_id) a.article_id AS id, p.slug, p.status, r.id AS recibo, r.conteudo_sha256 AS sha, e.record->>'at' AS em
      FROM editorial_article a
      JOIN articles p ON p.id = a.article_id AND p.status IN ('publicado', 'corrigido')
      JOIN publication_receipts r ON r.article_id = p.id AND r.versao = p.versao
      JOIN editorial_audit e ON e.record->>'action' = 'article.published' AND e.record->>'target' = a.article_id AND e.record->>'detail' = 'recibo ' || r.id
     WHERE a.status = 'aprovado'
     ORDER BY a.article_id, e.at DESC`);
  const linhas = (r as unknown as { rows: Linha[] }).rows;
  const feitas: string[] = [];
  for (const l of linhas) {
    const rec: ArticleRecord | undefined = await o.store.getArticle(l.id);
    if (rec?.status !== 'aprovado' || rec.draft?.slug !== l.slug) continue;
    await o.store.putArticle({
      ...rec, status: l.status, updatedAt: at,
      publication: { receiptId: l.recibo, url: publicArticleUrl(o.siteBaseUrl, l.slug), publishedAt: l.em, contentSha256: l.sha, slug: l.slug },
    });
    await o.store.appendAudit({ at, userId: null, action: RESTAURO_ACAO, target: l.id, detail: `aprovado -> ${l.status}; recibo ${l.recibo}` });
    feitas.push(l.id);
  }
  if (feitas.length) log(`[workers] fábrica autônoma: ${feitas.length} matéria(s) já no ar voltaram a constar como publicadas: ${feitas.join(', ')}`);
  return feitas;
}

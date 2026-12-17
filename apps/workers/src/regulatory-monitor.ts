// Monitor regulatório no motor (Motor do Intelligence, Fase 3, M3-2): a cada hora, lê a caixa de pautas (o que a coleta já trouxe das
// fontes oficiais de regulação e fiscalização), separa o que é sobre fidelidade e grava em regulatory_items (título, link, data,
// classificação). Item retirado pela fonte sai também. Sem modelo, sem rede.
import { desc, inArray } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { itemsFromArticles, regulatoryItems } from '@ln/intelligence';
import { PgEditorialStore } from './editorial-store';

export async function regulatoryTask(db: Db, now: Date): Promise<Record<string, number>> {
  const records = await new PgEditorialStore(db).listEvidenceDigest();
  const retirados = new Set<string>();
  for (const r of records) for (const e of r.evidences) if (!e.title) for (const u of [e.url, e.canonicalUrl]) if (u) retirados.add(u);
  let apagados = 0;
  if (retirados.size) apagados = (await db.delete(schema.regulatoryItems).where(inArray(schema.regulatoryItems.url, [...retirados])).returning({ id: schema.regulatoryItems.id })).length;
  const items = regulatoryItems(itemsFromArticles(records));
  let novos = 0;
  if (items.length) {
    const ins = await db.insert(schema.regulatoryItems).values(items.map((i) => ({
      id: i.id, sourceId: i.sourceId, url: i.url, title: i.title, publishedAt: i.publishedAt ? new Date(i.publishedAt) : null, kind: i.kind, bill: i.bill, topics: i.topics, detectedAt: now,
    }))).onConflictDoNothing().returning({ id: schema.regulatoryItems.id });
    novos = ins.length;
  }
  return { lidos: items.length, novos, apagados };
}

export async function recentRegulatory(db: Db, limit = 30): Promise<Array<typeof schema.regulatoryItems.$inferSelect>> {
  return db.select().from(schema.regulatoryItems).orderBy(desc(schema.regulatoryItems.detectedAt), desc(schema.regulatoryItems.publishedAt)).limit(limit);
}

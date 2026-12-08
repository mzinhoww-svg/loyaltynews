// Relatórios por cliente do piloto B2B (Motor do Intelligence, Fase 3, M3-1 e M3-3): para cada cliente ativo, recalcula o briefing da
// semana e o painel do trimestre (e o do trimestre anterior nos primeiros 15 dias do novo) só com dados públicos do radar e grava em
// client_reports, um registro por cliente. Sem modelo e sem rede. O envio aos clientes fica desligado (decisão do dono).
import { eq, gte } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { brtQuarter, clientBriefing, pairSummaries, quarterPanel, type ClientSpec } from '@ln/intelligence';
import { loadStoredCampaigns } from './intel-products';

const DAY = 86_400_000;

async function putReport(db: Db, clientId: string, kind: 'briefing' | 'painel', period: string, payload: unknown, at: Date): Promise<void> {
  const t = schema.clientReports;
  await db.insert(t).values({ clientId, kind, period, payload, computedAt: at })
    .onConflictDoUpdate({ target: [t.clientId, t.kind, t.period], set: { payload, computedAt: at } });
}

export async function clientReportsTask(db: Db, now: Date): Promise<Record<string, number>> {
  const clients = await db.select().from(schema.intelClients).where(eq(schema.intelClients.active, true));
  if (!clients.length) return { clientes: 0 };
  const iso = now.toISOString();
  const campaigns = await loadStoredCampaigns(db, now);
  const pairs = pairSummaries(campaigns, iso);
  const rules = (await db.select().from(schema.ruleChanges).where(gte(schema.ruleChanges.detectedAt, new Date(now.getTime() - 7 * DAY))))
    .map((r) => ({ sourceId: r.sourceId, url: r.url, detectedAt: r.detectedAt.toISOString(), topics: r.topics, added: r.added, removed: r.removed }));
  const quotes = (await db.select().from(schema.milePriceQuotes).where(gte(schema.milePriceQuotes.observedAt, new Date(now.getTime() - 30 * DAY))))
    .map((q) => ({ program: q.program, priceBrl: q.priceBrl, observedAt: q.observedAt.toISOString() }));
  const regulatory = (await db.select().from(schema.regulatoryItems).where(gte(schema.regulatoryItems.detectedAt, new Date(now.getTime() - 7 * DAY))))
    .map((r) => ({ title: r.title, url: r.url, kind: r.kind, bill: r.bill, publishedAt: r.publishedAt?.toISOString() ?? null, detectedAt: r.detectedAt.toISOString() }));
  const prevQuarter = brtQuarter(new Date(now.getTime() - 15 * DAY).toISOString());
  let briefings = 0, paineis = 0;
  for (const c of clients) {
    const spec: ClientSpec = { id: c.id, name: c.name, ownPrograms: c.ownPrograms, competitors: c.competitors };
    const b = clientBriefing({ client: spec, campaigns, pairs, rules, quotes, regulatory, now: iso });
    await putReport(db, c.id, 'briefing', b.week, b, now);
    briefings++;
    for (const q of new Set([brtQuarter(iso), prevQuarter])) {
      const pnl = quarterPanel({ client: spec, campaigns, now: iso, quarter: q });
      await putReport(db, c.id, 'painel', q, pnl, now);
      paineis++;
    }
  }
  return { clientes: clients.length, briefings, paineis };
}

import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { AGENDA_SERVICE_ACTOR, sementeCuradoria, sementePanrotas } from '@ln/editorial';
import { PgAgendaStore, startAgendaCollector } from './agenda-collector';

const LISTA = '<html><body>Calendário de eventos</body></html>';

describe('agenda de eventos no banco (DP-126)', () => {
  it('sem a flag não sobe', () => {
    expect(startAgendaCollector({ db: {} as Db, flags: () => false })).toBeNull();
  });

  it('grava a semente aprovada pelo serviço, com fonte e chave de coleta; segunda rodada não duplica; respeita moderação humana', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const c = startAgendaCollector({ db, flags: (f) => f === 'agendaColetor', firstDelayMs: 3_600_000, now: () => new Date('2026-12-07T19:00:00Z'), ler: async () => ({ body: LISTA }) })!;
    const r = await c.tick();
    c.stop();
    const total = sementeCuradoria().length + sementePanrotas().length;
    expect(r?.semeados).toBe(total);
    const rows = await t.db.select().from(schema.agendaEvents);
    expect(rows).toHaveLength(total);
    for (const row of rows) {
      expect(row.moderacao).toBe('aprovado');
      expect(row.moderadoPor).toBe(AGENDA_SERVICE_ACTOR);
      expect(row.origem).toBe('interno');
      expect(row.chaveDedupe?.startsWith('coleta:')).toBe(true);
      expect(row.fonteUrl.startsWith('https://')).toBe(true);
    }
    const store = new PgAgendaStore(db);
    expect(await store.maiorIdPanrotas()).toBe(2286);
    expect((await store.porChaves(['panrotas:2251', 'curadoria:febraban-tech-2027'])).length).toBe(2);
    // gente modera: o coletor não sobrescreve
    const [abav] = await store.porChaves(['panrotas:2251']);
    await t.db.update(schema.agendaEvents).set({ moderadoPor: 'chefe' }).where((await import('drizzle-orm')).eq(schema.agendaEvents.id, abav!.id));
    await store.atualizar(abav!.id, { url: 'https://x.com.br/' });
    expect((await store.porChaves(['panrotas:2251']))[0]!.url).toBeNull();
    const c2 = startAgendaCollector({ db, flags: () => true, firstDelayMs: 3_600_000, now: () => new Date('2026-12-08T19:00:00Z'), ler: async () => ({ body: LISTA }) })!;
    expect((await c2.tick())?.semeados).toBe(0);
    c2.stop();
    await t.client.close();
  });
});

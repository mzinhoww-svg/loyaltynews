// Paridades iniciais (auditoria, PR 160): só pares do radar, com página oficial; carga única, sem passar por cima do Studio.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { AIRLINE_PROGRAMS, TRANSFER_ORIGINS } from '@ln/intelligence';
import { bootParidades, PARIDADES_INICIAIS, type ParidadesConnection } from './paridades-boot';

let t: Awaited<ReturnType<typeof createTestDb>>;
let conn: ParidadesConnection;
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  conn = { db: { query: (async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows })) as ParidadesConnection['db']['query'] }, release: () => undefined };
}, 60_000);
afterAll(async () => { await t.close(); });
const connect = async () => conn;
const linhas = async () => (await conn.db.query<{ origin: string; destination: string; points_from: number; source_url: string }>('SELECT * FROM transfer_parities ORDER BY origin, destination')).rows;

describe('paridades iniciais', () => {
  it('pares conhecidos, sem repetição, com fonte do próprio programa ou banco', () => {
    expect(new Set(PARIDADES_INICIAIS.map((p) => `${p.origem}>${p.destino}`)).size).toBe(PARIDADES_INICIAIS.length);
    for (const p of PARIDADES_INICIAIS) {
      expect(TRANSFER_ORIGINS).toContain(p.origem);
      expect(AIRLINE_PROGRAMS).toContain(p.destino);
      expect(p.fonte).toMatch(/^https:\/\/(www\.livelo\.com\.br|www\.esfera\.com\.vc|latampass\.latam\.com|www\.smiles\.com\.br|blog\.inter\.co)\//);
    }
  });

  it('grava uma vez; o que o Studio gravou fica, e o que ele remove não volta', async () => {
    await conn.db.query(`INSERT INTO transfer_parities (origin, destination, points_from, miles_to, source_url, verified_at) VALUES ('livelo','smiles',2,1,'https://studio.example/x', now())`);
    expect(await bootParidades({ connect, log: () => undefined })).toEqual({ status: 'loaded', novas: PARIDADES_INICIAIS.length - 1 });
    expect((await linhas()).find((l) => l.origin === 'livelo' && l.destination === 'smiles')).toMatchObject({ points_from: 2, source_url: 'https://studio.example/x' });
    await conn.db.query(`DELETE FROM transfer_parities WHERE origin = 'c6'`);
    expect(await bootParidades({ connect, log: () => undefined })).toEqual({ status: 'skipped' });
    expect((await linhas()).some((l) => l.origin === 'c6')).toBe(false);
  });
});

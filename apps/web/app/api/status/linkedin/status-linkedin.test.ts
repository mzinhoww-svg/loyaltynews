// GET /api/status/linkedin sobre o PostgreSQL de teste. Dados MOCK.
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { setDepsForTest, type Deps } from '../../_lib/deps';
import { CACHE_MS, limparCacheDoLinkedInParaTeste } from '../../_lib/status-linkedin';
import { GET } from './route';

const AGORA = new Date('2026-12-21T23:00:00.000Z');
const antes = (h: number) => new Date(AGORA.getTime() - h * 3_600_000).toISOString();
let t: Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let relogio = AGORA;
beforeAll(async () => { t = await createTestDb(); db = t.db as unknown as Db; }, 120_000);
afterAll(async () => { await t.close(); });
afterEach(() => { setDepsForTest(null); limparCacheDoLinkedInParaTeste(); });

const materia = (id: string, h: number, extra: Record<string, unknown> = {}) =>
  db.insert(schema.editorialArticle).values({ articleId: id, status: 'publicado', editoria: 'travel', updatedAt: new Date(antes(h)), record: { articleId: id, status: 'publicado', publication: { publishedAt: antes(h), receiptId: 'r', isMock: false }, ...extra } } as never);
const motivo = (id: string, m: string) => db.insert(schema.growthMediaUploads).values({ key: `limotivo:${id}`, imageId: m, createdAt: AGORA });

it('conta posts e motivos; matéria antiga sem registro acusa, a recém-publicada não; acervo fica de fora', async () => {
  expect((await GET()).status).toBe(424); // sem banco
  setDepsForTest({ db, now: () => relogio } as unknown as Deps);
  limparCacheDoLinkedInParaTeste();
  await materia('a', 5); await motivo('a', 'posted');
  await materia('b', 6); await motivo('b', 'falhou:postiz:post_recusado');
  await materia('c', 1);
  await materia('d', 200);
  await materia('e', 5, { retroativa: { dataOriginal: antes(9000), origem: 'acervo' } });
  const bom = await GET();
  expect(bom.status).toBe(200);
  expect(await bom.json()).toEqual({ estado: 'ok', janelaHoras: 72, materias: 3, comPost: 1, comMotivo: 1, semRegistro: 1, motivos: { falhou: 1 } });
  await materia('f', 4);
  expect((await GET()).status).toBe(200); // leitura guardada
  relogio = new Date(AGORA.getTime() + CACHE_MS + 1);
  const ruim = await GET();
  expect(ruim.status).toBe(424);
  expect(await ruim.json()).toMatchObject({ estado: 'sem_registro', semRegistro: 2 });
});

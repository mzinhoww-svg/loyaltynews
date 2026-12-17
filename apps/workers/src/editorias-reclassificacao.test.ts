// Reclassificação de editorias (17/12/2026) num Postgres de teste: troca só articles.editoria, é idempotente e respeita o Studio.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import {
  bootReclassificacaoEditorias, RECLASSIFICACAO_ACAO, RECLASSIFICACOES_2026_12_17, validarReclassificacoes,
  type ReclassificacaoConnection,
} from './editorias-reclassificacao';

let t: Awaited<ReturnType<typeof createTestDb>>;
let conn: ReclassificacaoConnection;
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  conn = { db: { query: (async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows })) as ReclassificacaoConnection['db']['query'] }, release: () => undefined };
  for (const s of ['travel', 'global', 'pontos', 'bancos', 'mercado']) await conn.db.query(`INSERT INTO editorias (slug, nome) VALUES ($1, $1) ON CONFLICT DO NOTHING`, [s]);
  await conn.db.query(`INSERT INTO articles (id, slug, titulo, resumo, editoria, corpo, status) VALUES
    ('a1', 'boeing', 'Boeing', 'r', 'travel', 'x', 'publicado'),
    ('a2', 'visa', 'Visa', 'r', 'pontos', 'x', 'publicado'),
    ('a3', 'mexida', 'Mexida no Studio', 'r', 'mercado', 'x', 'publicado')`);
}, 60_000);
afterAll(async () => { await t.close(); });

const lista = [
  { slug: 'boeing', de: 'travel', para: 'global' },
  { slug: 'visa', de: 'pontos', para: 'bancos' },
  { slug: 'mexida', de: 'travel', para: 'global' },
  { slug: 'sumiu', de: 'travel', para: 'global' },
];
const ed = async (id: string) => (await conn.db.query<{ editoria: string }>(`SELECT editoria FROM articles WHERE id = $1`, [id])).rows[0]?.editoria;
const logs: string[] = [];
const run = () => bootReclassificacaoEditorias({ connect: async () => conn, env: {}, lista, log: (l) => logs.push(l) });

describe('reclassificação de editorias', () => {
  it('a lista do pacote é válida e não tem slug repetido', () => {
    expect(validarReclassificacoes(RECLASSIFICACOES_2026_12_17)).toEqual([]);
    expect(RECLASSIFICACOES_2026_12_17.length).toBeGreaterThan(30);
  });
  it('recusa editoria fora das 10 e origem igual ao destino', () => {
    expect(validarReclassificacoes([{ slug: 'x', de: 'travel', para: 'viagens' }, { slug: 'y', de: 'bancos', para: 'bancos' }])).toHaveLength(2);
  });
  it('troca só quem está na origem, grava auditoria e não mexe no que o Studio mudou', async () => {
    expect(await run()).toEqual({ status: 'done', trocadas: 2, jaNoLugar: 1, ausentes: 1 });
    expect(await ed('a1')).toBe('global');
    expect(await ed('a2')).toBe('bancos');
    expect(await ed('a3')).toBe('mercado');
    const aud = await conn.db.query<{ record: { action: string; target: string } }>(`SELECT record FROM editorial_audit`);
    expect(aud.rows.map((r) => r.record.target).sort()).toEqual(['a1', 'a2']);
    expect(aud.rows.every((r) => r.record.action === RECLASSIFICACAO_ACAO)).toBe(true);
  });
  it('é idempotente: a segunda subida não troca nada', async () => {
    expect(await run()).toEqual({ status: 'done', trocadas: 0, jaNoLugar: 3, ausentes: 1 });
    expect(logs.every((l) => !/boeing|visa/.test(l))).toBe(true);
  });
  it('LN_RECLASSIFICACAO_EDITORIAS=off desliga', async () => {
    expect(await bootReclassificacaoEditorias({ connect: async () => conn, env: { LN_RECLASSIFICACAO_EDITORIAS: 'off' }, lista })).toEqual({ status: 'off' });
  });
});

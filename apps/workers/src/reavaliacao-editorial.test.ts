// Reavaliação das barradas (17/12/2026) num Postgres de teste: só acrescenta, é idempotente e não toca no registro original.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTestDb } from '@ln/db/testing';
import { NOTA_VERSAO } from '@ln/editorial';
import { aprovadasParaReentrada, limiteReentrada, marcarReentrada, motivoOriginal, runReavaliacaoEditorial, type ReavaliacaoConnection } from './reavaliacao-editorial';

let t: Awaited<ReturnType<typeof createTestDb>>;
let conn: ReavaliacaoConnection;
const now = () => new Date('2026-12-17T12:00:00Z');
const corpo = 'O Itaú anunciou que clientes do cartão passam a acumular mais pontos no programa. '.repeat(6);
const rec = (id: string, status: string, title: string, finding: string, blockers: string[], publishedAt: string) => ({
  articleId: id, editoria: 'travel', status, blockers, findings: [{ code: finding, message: 'm' }], reviews: [], recheckCount: 0, updatedAt: '2026-12-17T00:00:00Z',
  evidences: [{ id: `e-${id}`, sourceId: 'passageiro-de-primeira', url: `https://passageirodeprimeira.com/${id}`, canonicalUrl: '', fetchedAt: '2026-12-17T00:00:00Z', contentSha256: 'x',
    title, text: corpo, publishedAt, suspicious: false, suspiciousReasons: [] }],
});
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  conn = { db: { query: (async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows })) as ReavaliacaoConnection['db']['query'] }, release: () => undefined };
  const put = (r: ReturnType<typeof rec>) => conn.db.query(`INSERT INTO editorial_article (article_id, status, editoria, updated_at, record) VALUES ($1, $2, 'travel', now(), $3::json)`, [r.articleId, r.status, JSON.stringify(r)]);
  await put(rec('b1', 'bloqueado', 'Itaú muda regra de pontos do cartão e reduz anuidade em 50%', 'needs_primary_anchor', ['unanchored'], '2026-12-16T10:00:00Z'));
  await put(rec('b2', 'bloqueado', 'Câmara faz sessão solene', 'stale_source', ['not_relevant'], '2026-10-01T00:00:00Z'));
  await put(rec('p1', 'publicado', 'Publicada não entra', 'x', [], '2026-12-16T00:00:00Z'));
}, 60_000);
afterAll(async () => { await t.close(); });

const logs: string[] = [];
const arquivo = join(mkdtempSync(join(tmpdir(), 'reav-')), 'x', 'planilha.csv');
const run = () => runReavaliacaoEditorial({ connect: async () => conn, env: { LN_REAVALIACAO_PLANILHA_ARQUIVO: arquivo }, now, log: (l) => logs.push(l), lote: 1 });

describe('reavaliação editorial das barradas', () => {
  it('motivo original legível a partir dos achados', () => {
    expect(motivoOriginal({ findings: [{ code: 'stale_source' }], blockers: ['not_relevant'] })).toBe('antiga');
    expect(motivoOriginal({ findings: [{ code: 'off_topic' }] })).toBe('fora_do_tema');
    expect(motivoOriginal({ findings: [{ code: 'needs_primary_anchor' }], blockers: ['unanchored'] })).toBe('sem_ancora');
    expect(motivoOriginal({ findings: [], blockers: ['not_relevant'] })).toBe('triagem_recusou');
  });
  it('avalia só as barradas, grava à parte e não muda o registro original', async () => {
    const antes = (await conn.db.query<{ record: unknown }>(`SELECT record::text AS record FROM editorial_article ORDER BY article_id`)).rows;
    const r = await run();
    expect(r).toMatchObject({ status: 'done', avaliadas: 2, semEvidencia: 0 });
    const rows = (await conn.db.query<{ article_id: string; versao: string; nota: number; proposta: string; motivo_original: string; editoria: string; record: { original: { titulo: string; blockers: string[] } } }>(
      `SELECT article_id, versao, nota, proposta, motivo_original, editoria, record FROM editorial_reavaliacao ORDER BY article_id`)).rows;
    expect(rows.map((x) => x.article_id)).toEqual(['b1', 'b2']);
    expect(rows[0]).toMatchObject({ versao: NOTA_VERSAO, motivo_original: 'sem_ancora', editoria: 'bancos' });
    expect(rows[0]!.nota).toBeGreaterThanOrEqual(70);
    expect((rows[0]!.record as unknown as { nota: { decisao: string } }).nota.decisao).not.toBe('REJEITAR');
    expect(rows[0]!.record.original.blockers).toEqual(['unanchored']);
    expect(rows[1]).toMatchObject({ motivo_original: 'antiga' });
    expect(rows[1]!.proposta).not.toBe('reentrada');
    const depois = (await conn.db.query<{ record: unknown }>(`SELECT record::text AS record FROM editorial_article ORDER BY article_id`)).rows;
    expect(depois).toEqual(antes);
    const csv = readFileSync(arquivo, 'utf8');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(3);
    expect(csv).toContain('Itaú muda regra de pontos');
    expect(csv).toContain('Decisão recomendada pelo novo modelo');
    expect(csv).toContain('Score anterior');
    expect(logs.some((l) => /planilha gravada com 2 linha/.test(l))).toBe(true);
  });
  it('é idempotente e a tabela recusa UPDATE e DELETE', async () => {
    expect(await run()).toMatchObject({ status: 'done', avaliadas: 0 });
    await expect(conn.db.query(`UPDATE editorial_reavaliacao SET nota = 1`)).rejects.toThrow();
    await expect(conn.db.query(`DELETE FROM editorial_reavaliacao`)).rejects.toThrow();
    expect(logs.every((l) => !/Itaú|Câmara/.test(l))).toBe(true);
  });
  it('LN_REAVALIACAO_EDITORIAL=off desliga', async () => {
    expect(await runReavaliacaoEditorial({ connect: async () => conn, env: { LN_REAVALIACAO_EDITORIAL: 'off' } })).toEqual({ status: 'off' });
  });
  it('reentrada: só a decisão mais recente "aprovar" entra, em ordem de nota; depois de "reentrou" sai da lista', async () => {
    const dec = (id: string, d: string) => conn.db.query(`INSERT INTO editorial_reavaliacao_decisao (article_id, decisao, usuario, at) VALUES ($1, $2, 'rev', now())`, [id, d]);
    await dec('b2', 'aprovar'); await dec('b1', 'monitorar'); await dec('b1', 'aprovar');
    const db = t.db as never;
    expect((await aprovadasParaReentrada(db, 5)).map((x) => x.articleId)).toEqual(['b1', 'b2']);
    expect(await aprovadasParaReentrada(db, 1)).toEqual([{ articleId: 'b1', editoria: 'bancos' }]);
    await marcarReentrada(db, 'b1', 'reentrou', 'aprovado', now());
    expect((await aprovadasParaReentrada(db, 5)).map((x) => x.articleId)).toEqual(['b2']);
    expect(await aprovadasParaReentrada(db, 0)).toEqual([]);
  });
  it('teto por rodada: padrão 3, 0 desliga, máximo 20', () => {
    expect(limiteReentrada({})).toBe(3);
    expect(limiteReentrada({ LN_REENTRADA_POR_RODADA: '0' })).toBe(0);
    expect(limiteReentrada({ LN_REENTRADA_POR_RODADA: '50' })).toBe(20);
  });
});

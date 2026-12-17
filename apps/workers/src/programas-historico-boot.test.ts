// DP-141: histórico de mudanças dos programas (arquivo REAL do pacote) num Postgres de teste.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createTestDb } from '@ln/db/testing';
import { bootProgramas, type ProgramasConnection } from './programas-boot';
import { BUNDLED_HISTORICO, bootHistoricoProgramas, validarHistorico, type ArquivoHistorico } from './programas-historico-boot';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const ARQ = JSON.parse(readFileSync(new URL(`../../../${BUNDLED_HISTORICO}`, import.meta.url), 'utf8')) as ArquivoHistorico;
const AGORA = new Date('2026-12-17T05:00:00.000Z');
let t: Awaited<ReturnType<typeof createTestDb>>;
let conn: ProgramasConnection;
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  conn = { db: { query: (async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows })) as ProgramasConnection['db']['query'] }, release: () => undefined };
}, 60_000);
afterAll(async () => { await t.close(); });
const q = <R>(sql: string, p?: unknown[]) => conn.db.query<R>(sql, p);
const ligado = () => true;

describe('histórico de mudanças dos programas (DP-141)', () => {
  it('o arquivo do pacote é válido, tem volume e não cita blog no resumo (DP-128)', () => {
    expect(validarHistorico(ARQ)).toEqual([]);
    expect(ARQ.mudancas.length).toBeGreaterThanOrEqual(80);
    for (const m of ARQ.mudancas) expect(m.resumo.toLowerCase()).not.toMatch(/passageiro de primeira|mestre das milhas|pontos pra voar/);
  });
  it('recusa data anterior a 2022 e categoria desconhecida', () => {
    const ruim = structuredClone(ARQ);
    ruim.mudancas[0]!.data = '2021-12-31';
    ruim.mudancas[1]!.categoria = 'promocao';
    const p = validarHistorico(ruim);
    expect(p.some((x) => x.includes('anterior a 2022'))).toBe(true);
    expect(p.some((x) => x.includes('categoria inválida'))).toBe(true);
  });
  it('desligado sem a flag', async () => {
    const r = await bootHistoricoProgramas({ connect: async () => conn, flags: () => false, log: () => undefined });
    expect(r.status).toBe('off');
  });
  it('grava só em programas da carga, não duplica fonte já usada pela ficha e é idempotente', async () => {
    // programa cadastrado no Studio (id que não é prog-<slug>) nunca recebe histórico
    await q(`INSERT INTO ln_programs (id, slug, name, kind, status, updated_at) VALUES ('studio-livelo', 'livelo', 'Livelo (Studio)', 'coalizao', 'rascunho', now())`);
    await bootProgramas({ connect: async () => conn, flags: ligado, log: () => undefined, cwd: RAIZ, now: () => AGORA });
    const antes = await q<{ c: string }>(`SELECT count(*)::text AS c FROM ln_program_changes`);
    const r1 = await bootHistoricoProgramas({ connect: async () => conn, flags: ligado, log: () => undefined, cwd: RAIZ, now: () => AGORA });
    expect(r1.status).toBe('loaded');
    if (r1.status !== 'loaded') return;
    expect(r1.inseridas).toBeGreaterThan(50);
    const livelo = ARQ.mudancas.filter((m) => m.slug === 'livelo').length;
    expect(r1.semPrograma).toBeGreaterThanOrEqual(livelo);
    const depois = await q<{ c: string }>(`SELECT count(*)::text AS c FROM ln_program_changes`);
    expect(Number(depois.rows[0]!.c) - Number(antes.rows[0]!.c)).toBe(r1.inseridas);
    const studio = await q<{ c: string }>(`SELECT count(*)::text AS c FROM ln_program_changes WHERE program_id = 'studio-livelo'`);
    expect(studio.rows[0]!.c).toBe('0');
    const dup = await q<{ c: string }>(
      `SELECT count(*)::text AS c FROM (SELECT h.id FROM ln_program_changes h JOIN ln_sources hs ON hs.id = h.source_id
         JOIN ln_program_changes o ON o.program_id = h.program_id AND o.id <> h.id JOIN ln_sources os ON os.id = o.source_id AND os.url = hs.url
         WHERE h.id LIKE 'chg-h-%') x`);
    expect(dup.rows[0]!.c).toBe('0');
    const r2 = await bootHistoricoProgramas({ connect: async () => conn, flags: ligado, log: () => undefined, cwd: RAIZ, now: () => AGORA });
    expect(r2).toMatchObject({ status: 'loaded', inseridas: 0 });
    // nova versão do arquivo com título de fonte corrigido: a próxima subida só atualiza o rótulo
    const alvo = await q<{ id: string }>(`SELECT id FROM ln_sources WHERE id LIKE 'src-h-%' LIMIT 1`);
    await q(`UPDATE ln_sources SET title = 'rótulo antigo' WHERE id = $1`, [alvo.rows[0]!.id]);
    await bootHistoricoProgramas({ connect: async () => conn, flags: ligado, log: () => undefined, cwd: RAIZ, now: () => AGORA });
    const corrigido = await q<{ title: string }>(`SELECT title FROM ln_sources WHERE id = $1`, [alvo.rows[0]!.id]);
    expect(corrigido.rows[0]!.title).not.toBe('rótulo antigo');
  });
});

// DP-138: carga dos cards de executivos (arquivo REAL do pacote) e a tarefa mensal de troca de empresa, com o Exa simulado.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { createTestDb } from '@ln/db/testing';
import type { Db as IntelDb } from '@ln/intelligence';
import { bootIntelligenceSeed } from './intelligence-seed-boot';
import { bootExecutiveCards, executiveChangesTask } from './executivos';
import { MOTOR_SCHEDULE } from './motor';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const ON = () => true;
let t: Awaited<ReturnType<typeof createTestDb>>;
let db: IntelDb;
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  db = { query: async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows }) } as unknown as IntelDb;
}, 60_000);
afterAll(async () => { await t.close(); });
const connect = async () => ({ db, release: () => undefined });
const count = async (sql: string) => Number(((await db.query<{ c: string }>(sql)).rows[0] as { c: string }).c);

describe('cards de executivos no worker (DP-138)', () => {
  it('sem a flag não conecta', async () => {
    let conectou = false;
    const r = await bootExecutiveCards({ connect: async () => { conectou = true; return connect(); }, flags: () => false, cwd: RAIZ });
    expect(r.status).toBe('off');
    expect(conectou).toBe(false);
  });

  it('carrega foto, trajetória e segmento como fonte secundária; reiniciar não recarrega; log sem nomes', async () => {
    await bootIntelligenceSeed({ connect, env: {}, flags: ON, cwd: RAIZ, log: () => undefined });
    const lines: string[] = [];
    const r = await bootExecutiveCards({ connect, flags: ON, cwd: RAIZ, log: (l) => lines.push(l) });
    expect(r.status).toBe('loaded');
    expect(await count(`SELECT count(*)::text c FROM intelligence.person_extended`)).toBeGreaterThan(50);
    expect(await count(`SELECT count(*)::text c FROM intelligence.move`)).toBe(0);
    expect(lines.join('\n')).not.toMatch(/linkedin|\/in\//i);
    expect((await bootExecutiveCards({ connect, flags: ON, cwd: RAIZ })).status).toBe('skipped');
  }, 120_000);

  it('tarefa mensal: sem chave não busca; com chave grava só sinal com nome completo + verbo de troca; 402 para a passada', async () => {
    expect(MOTOR_SCHEDULE[9].name).toBe('executivos.mudancas');
    expect(await executiveChangesTask({ db, env: {} }).run(new Date())).toEqual({ semChave: 1 });
    expect(await executiveChangesTask({ db, env: { LN_EXA_API_KEY: 'k', LN_EXECUTIVOS_MUDANCAS: 'off' } }).run(new Date())).toEqual({ desligada: 1 });
    const alvo = (await db.query<{ full_name: string }>(
      `SELECT p.full_name FROM intelligence.person p JOIN intelligence.person_extended x ON x.person_id = p.id WHERE p.full_name ~ '^\\S+ \\S{2,}' ORDER BY p.full_name LIMIT 1`,
    )).rows[0]!.full_name;
    let chamadas = 0;
    const fetchOk = (async (_u: string, init: { body: string }) => {
      chamadas++;
      const q = JSON.parse(init.body).query as string;
      const results = q.includes(alvo) ? [{ url: 'https://exemplo.com.br/n1', title: `${alvo} assume diretoria em nova empresa`, highlights: ['trecho'] }, { url: 'https://exemplo.com.br/n2', title: `${alvo} fala em evento` }] : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await executiveChangesTask({ db, env: { LN_EXA_API_KEY: 'k' }, fetchImpl: fetchOk }).run(new Date());
    expect(r.sinais).toBe(1);
    expect(r.buscadas).toBeGreaterThan(50);
    expect(await count(`SELECT count(*)::text c FROM intelligence.executive_change_signal WHERE status = 'pendente'`)).toBe(1);
    const again = await executiveChangesTask({ db, env: { LN_EXA_API_KEY: 'k' }, fetchImpl: fetchOk }).run(new Date());
    expect(again.sinais).toBe(0);
    chamadas = 0;
    const fetch402 = (async () => { chamadas++; return new Response('{}', { status: 402 }); }) as unknown as typeof fetch;
    await expect(executiveChangesTask({ db, env: { LN_EXA_API_KEY: 'k' }, fetchImpl: fetch402 }).run(new Date())).rejects.toThrow(/falhou/);
    expect(chamadas).toBe(1);
  }, 120_000);
});

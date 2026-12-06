// DP-118: carga do conjunto público (seed.public.v8 + relatório de verificação, arquivos REAIS do repositório) na subida do worker.
// Prova no banco (PGlite com as migrações): liga só com a flag; cria organizações, relações e só os cargos OFICIAIS; reiniciar não duplica nada.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTestDb } from '@ln/db/testing';
import type { Db as IntelDb, SeedDataset } from '@ln/intelligence';
import { BUNDLED_SEED, bootIntelligenceSeed, officialOnly, verificationPathFor } from './intelligence-seed-boot';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const ON = () => true;

let t: Awaited<ReturnType<typeof createTestDb>>;
let db: IntelDb;
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  db = { query: async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows }) } as unknown as IntelDb;
});
afterAll(async () => {
  await t.close();
});

const connect = async () => ({ db, release: () => undefined });
const count = async (sql: string) => Number(((await db.query<{ c: string }>(sql)).rows[0] as { c: string }).c);

describe('carga do conjunto público do Intelligence na subida do worker (DP-118)', () => {
  it('sem a flag intelligencePessoas (ou com o resolvedor falhando) não conecta nem carrega', async () => {
    let conectou = false;
    const c = async () => { conectou = true; return connect(); };
    expect((await bootIntelligenceSeed({ connect: c, env: {}, cwd: RAIZ })).status).toBe('off');
    expect((await bootIntelligenceSeed({ connect: c, env: {}, flags: () => false, cwd: RAIZ })).status).toBe('off');
    expect((await bootIntelligenceSeed({ connect: c, env: {}, flags: () => { throw new Error('x'); }, cwd: RAIZ })).status).toBe('off');
    expect(conectou).toBe(false);
    expect(await count(`SELECT count(*)::text c FROM intelligence.organization`)).toBe(0);
  });

  it('conjunto ausente no pacote: não carrega e diz o motivo (sem derrubar o worker)', async () => {
    const vazio = mkdtempSync(join(tmpdir(), 'ln-seedboot-'));
    try {
      const lines: string[] = [];
      const r = await bootIntelligenceSeed({ connect, env: {}, flags: ON, cwd: vazio, log: (l) => lines.push(l) });
      expect(r).toEqual({ status: 'skipped', reason: 'file_missing' });
      expect(lines.join('\n')).toMatch(/ausente/);
    } finally { rmSync(vazio, { recursive: true, force: true }); }
  });

  it('com a flag, carrega o v8 do pacote: organizações, relações declaradas e SÓ cargos oficiais; reiniciar não muda nada; nunca loga nome de pessoa', async () => {
    const ds = JSON.parse(readFileSync(join(RAIZ, BUNDLED_SEED), 'utf8')) as SeedDataset;
    const oficiais = officialOnly(ds).roles!.length;
    expect(oficiais).toBeGreaterThan(0);
    expect(oficiais).toBeLessThan(ds.roles!.length);
    const lines: string[] = [];
    const r = await bootIntelligenceSeed({ connect, env: {}, flags: ON, cwd: RAIZ, log: (l) => lines.push(l) });
    expect(r.status).toBe('loaded');
    expect(await count(`SELECT count(*)::text c FROM intelligence.organization`)).toBe(ds.organizations.length);
    expect(await count(`SELECT count(*)::text c FROM intelligence.org_relation WHERE certainty = 'declared'`)).toBeGreaterThan(0);
    const roles = await count(`SELECT count(*)::text c FROM intelligence.role_assignment`);
    expect(roles).toBeGreaterThan(0);
    expect(roles).toBeLessThanOrEqual(oficiais);
    expect(await count(`SELECT count(*)::text c FROM intelligence.role_assignment WHERE certainty <> 'declared'`)).toBe(0);
    expect(await count(`SELECT count(*)::text c FROM intelligence.evidence WHERE is_mock`)).toBe(0);
    for (const role of ds.roles!) expect(lines.join('\n')).not.toContain(role.personName);

    const antes = await count(`SELECT count(*)::text c FROM intelligence.evidence`);
    const pessoas = await count(`SELECT count(*)::text c FROM intelligence.person`);
    const r2 = await bootIntelligenceSeed({ connect, env: {}, flags: ON, cwd: RAIZ, log: () => undefined });
    expect(r2).toEqual({ status: 'skipped', reason: 'already_loaded' });
    expect(await count(`SELECT count(*)::text c FROM intelligence.evidence`)).toBe(antes);
    expect(await count(`SELECT count(*)::text c FROM intelligence.person`)).toBe(pessoas);
    expect(await count(`SELECT count(*)::text c FROM intelligence.role_assignment`)).toBe(roles);
  });

  it('sem o marcador (ex.: nova versão do arquivo com o mesmo conteúdo no banco), o plano não acha nada a criar: só grava o marcador, sem evidência nova', async () => {
    await db.query(`DELETE FROM intelligence.intel_settings WHERE key LIKE 'seed_boot:%'`);
    const antes = await count(`SELECT count(*)::text c FROM intelligence.evidence`);
    const r = await bootIntelligenceSeed({ connect, env: {}, flags: ON, cwd: RAIZ, log: () => undefined });
    expect(r).toEqual({ status: 'skipped', reason: 'nothing_to_create' });
    expect(await count(`SELECT count(*)::text c FROM intelligence.evidence`)).toBe(antes);
    expect(await count(`SELECT count(*)::text c FROM intelligence.intel_settings WHERE key LIKE 'seed_boot:%'`)).toBe(1);
  });

  it('LN_REREAD_SEED aponta outro conjunto (com o relatório ao lado): é ele que a carga usa', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'ln-seedboot-'));
    try {
      cpSync(join(RAIZ, BUNDLED_SEED), join(pasta, 'c.json'));
      cpSync(join(RAIZ, verificationPathFor(BUNDLED_SEED)), join(pasta, 'c.verification.json'));
      const r = await bootIntelligenceSeed({ connect, env: { LN_REREAD_SEED: join(pasta, 'c.json') }, flags: ON, cwd: RAIZ, log: () => undefined });
      expect(r).toEqual({ status: 'skipped', reason: 'already_loaded' }); // mesmo conteúdo = mesmo marcador
    } finally { rmSync(pasta, { recursive: true, force: true }); }
  });
});

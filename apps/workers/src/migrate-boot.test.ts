import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { migrateOnBoot } from './migrate-boot';

const pasta = () => { const d = mkdtempSync(join(tmpdir(), 'mig-')); mkdirSync(join(d, 'meta')); writeFileSync(join(d, 'meta', '_journal.json'), '{}'); return d; };
const pool = {} as Pool;

describe('migrações na subida do worker', () => {
  it('desligado por padrão: não roda nada', async () => {
    let ran = 0;
    expect(await migrateOnBoot({ env: {}, pool, log: () => undefined, folder: pasta(), run: async () => void ran++ })).toBe('off');
    expect(ran).toBe(0);
  });
  it('ligado: aplica e registra; falha vira linha de log sem credencial', async () => {
    const lines: string[] = [];
    expect(await migrateOnBoot({ env: { LN_DB_MIGRATE_ON_BOOT: 'on' }, pool, log: (l) => lines.push(l), folder: pasta(), run: async () => undefined })).toBe('applied');
    expect(await migrateOnBoot({ env: { LN_DB_MIGRATE_ON_BOOT: 'on' }, pool, log: (l) => lines.push(l), folder: pasta(), run: async () => { throw new Error('falhou em postgres://u:segredo@h/db'); } })).toBe('failed');
    expect(lines.at(-1)).toContain('postgres://***@h/db');
    expect(lines.join('\n')).not.toContain('segredo');
  });
  it('sem a pasta de migrações: avisa e segue', async () => {
    expect(await migrateOnBoot({ env: { LN_DB_MIGRATE_ON_BOOT: 'on' }, pool, log: () => undefined, folder: '/nao/existe' })).toBe('no_folder');
  });
});

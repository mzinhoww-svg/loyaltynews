import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import {
  MOTOR_SCHEDULE, PgMotorStore, isDue, memoryMotorLock, motorHealthTask, motorLockKey, motorStatus, retryDelayMs, startMotor,
  type MotorRunRow, type MotorTask,
} from './motor';

const MIN = 60_000;
const at = (iso: string) => new Date(iso);
const row = (startedAt: string, status: string): MotorRunRow => ({ task: 't', startedAt: at(startedAt), finishedAt: null, status, counts: null, error: null });

describe('motor do Intelligence: agenda', () => {
  it('isDue: sem histórico roda; respeita o intervalo; execução presa em "rodando" expira; falha tenta de novo com espera crescente', () => {
    const now = at('2026-12-08T12:00:00Z');
    expect(isDue([], 15 * MIN, now)).toBe(true);
    expect(isDue([row('2026-12-08T11:50:00Z', 'ok')], 15 * MIN, now)).toBe(false);
    expect(isDue([row('2026-12-08T11:45:00Z', 'ok')], 15 * MIN, now)).toBe(true);
    expect(isDue([row('2026-12-08T11:40:00Z', 'rodando')], 15 * MIN, now)).toBe(false);
    expect(isDue([row('2026-12-08T11:20:00Z', 'rodando')], 15 * MIN, now)).toBe(true);
    // 1 falha: tenta 1 min depois; 3 falhas: 4 min depois
    expect(isDue([row('2026-12-08T11:59:30Z', 'erro')], 15 * MIN, now)).toBe(false);
    expect(isDue([row('2026-12-08T11:58:59Z', 'erro')], 15 * MIN, now)).toBe(true);
    const tres = [row('2026-12-08T11:57:00Z', 'erro'), row('2026-12-08T11:55:00Z', 'erro'), row('2026-12-08T11:54:00Z', 'erro')];
    expect(isDue(tres, 15 * MIN, now)).toBe(false);
    expect(retryDelayMs(3, 15 * MIN)).toBe(4 * MIN);
    expect(retryDelayMs(20, 15 * MIN)).toBe(15 * MIN);
  });

  it('chave da trava é estável e fica na faixa do motor', () => {
    expect(motorLockKey('radar.sync')).toBe(motorLockKey('radar.sync'));
    expect(motorLockKey('radar.sync')).not.toBe(motorLockKey('motor.saude'));
    expect(motorLockKey('radar.sync')).toBeGreaterThanOrEqual(0x4d4f0000);
  });

  it('roda no horário, registra em engine_runs, não repete depois de "reiniciar" e guarda o erro curto da falha', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    let clock = at('2026-12-08T12:00:00Z');
    const calls: string[] = [];
    const tasks: MotorTask[] = [
      { name: 'a', everyMs: 15 * MIN, run: async () => { calls.push('a'); return { n: 1 }; } },
      { name: 'b', everyMs: 15 * MIN, run: async () => { calls.push('b'); throw new Error('falha em postgres://user:segredo@host/db'); } },
    ];
    const m1 = startMotor({ db, tasks, lock: memoryMotorLock(), now: () => clock, firstDelayMs: 3_600_000, log: () => undefined });
    expect((await m1.tick()).sort()).toEqual(['a', 'b']);
    m1.stop();
    // "reinício" 5 min depois: a agenda vem do banco, nada roda de novo (b tenta de novo só depois de 1 min de espera: já passou)
    clock = at('2026-12-08T12:05:00Z');
    const m2 = startMotor({ db, tasks, lock: memoryMotorLock(), now: () => clock, firstDelayMs: 3_600_000, log: () => undefined });
    expect(await m2.tick()).toEqual(['b']);
    clock = at('2026-12-08T12:15:00Z');
    expect((await m2.tick()).sort()).toEqual(['a', 'b']);
    m2.stop();
    expect(calls.filter((c) => c === 'a')).toHaveLength(2);
    const rows = await t.db.select().from(schema.engineRuns);
    expect(rows.find((r) => r.task === 'a')?.counts).toEqual({ n: 1 });
    const erro = rows.find((r) => r.task === 'b')!;
    expect(erro.status).toBe('erro');
    expect(erro.error).toContain('postgres://***@host');
    expect(erro.error).not.toContain('segredo');
  });

  it('LN_MOTOR_PAUSED=1 não roda nada; trava ocupada não roda', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const task: MotorTask = { name: 'a', everyMs: MIN, run: async () => ({}) };
    const pausado = startMotor({ db, tasks: [task], lock: memoryMotorLock(), env: { LN_MOTOR_PAUSED: '1' }, firstDelayMs: 3_600_000, log: () => undefined });
    expect(await pausado.tick()).toEqual([]);
    pausado.stop();
    const ocupada = startMotor({ db, tasks: [task], lock: { tryAcquire: async () => null }, env: {}, firstDelayMs: 3_600_000, log: () => undefined });
    expect(await ocupada.tick()).toEqual([]);
    ocupada.stop();
    expect(await t.db.select().from(schema.engineRuns)).toHaveLength(0);
  });

  it('saúde: alerta 3 falhas seguidas e tarefa atrasada, uma vez por hora; apaga registros com mais de 30 dias', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const store = new PgMotorStore(db);
    for (const m of [10, 8, 6]) {
      const id = await store.start('radar.sync', at(`2026-12-08T11:5${m === 10 ? 0 : m}:00Z`));
      await store.finish(id, at('2026-12-08T11:59:00Z'), 'erro', null, 'sem banco');
    }
    const velho = await store.start('radar.sync', at('2026-10-01T00:00:00Z'));
    await store.finish(velho, at('2026-10-01T00:01:00Z'), 'ok', { novas: 1 }, null);
    const alertas: string[] = [];
    let clock = at('2026-12-08T12:00:00Z');
    const health = motorHealthTask({ db, bootAt: at('2026-12-08T08:00:00Z'), watched: () => [MOTOR_SCHEDULE[0]], onAlert: (l) => alertas.push(l), now: () => clock });
    const r1 = await health.run(clock);
    expect(r1).toEqual({ tarefas: 1, alertas: 1, apagadas: 1 });
    expect(alertas[0]).toMatch(/^ALERTA motor: radar\.sync 3 falhas seguidas/);
    clock = at('2026-12-08T12:30:00Z');
    expect((await health.run(clock)).alertas).toBe(0);
    const s = await motorStatus(store, [MOTOR_SCHEDULE[0]], clock);
    expect(s[0]).toMatchObject({ task: 'radar.sync', everyMin: 15, falhasSeguidas: 3, atrasada: true, ultimoErro: 'sem banco' });
  });

  it('logo depois da subida não alerta tarefa que ainda não teve chance de rodar', async () => {
    const t = await createTestDb();
    const alertas: string[] = [];
    const health = motorHealthTask({ db: t.db as unknown as Db, bootAt: at('2026-12-08T12:00:00Z'), watched: () => [MOTOR_SCHEDULE[0]], onAlert: (l) => alertas.push(l) });
    await health.run(at('2026-12-08T12:10:00Z'));
    expect(alertas).toEqual([]);
    await health.run(at('2026-12-08T13:00:00Z'));
    expect(alertas[0]).toMatch(/sem execução boa há mais de 45 min/);
  });
});

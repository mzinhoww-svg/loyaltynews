// O44: job que gasta todas as tentativas fica retido como falho e o BullMQ ignora em silêncio outro add() com o mesmo jobId.
// Aqui rodam o reconciliador de verdade (startReconciler + BullQueueSink) e o outbox em PostgreSQL (PGlite); só a biblioteca da fila é falsa,
// fiel ao que importa: jobId repetido é ignorado, job falho fica retido, e durante as novas tentativas ele NÃO está em `failed`.
// O comportamento contra um Redis real não é provado por este arquivo.
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { createTestDb } from '@ln/db/testing';
import type { Db } from '@ln/auth';
import { enqueueOutbox, PgEffectStore, PgOutboxStore } from './pg-stores';
import { processJob } from './reconciler';
import { BullQueueSink, startReconciler } from './runtime';

const fila = vi.hoisted(() => {
  type Estado = 'waiting' | 'delayed' | 'completed' | 'failed';
  class Job {
    state: Estado = 'waiting';
    attemptsMade = 0;
    failedReason = '';
    constructor(readonly queue: string, readonly id: string, readonly data: unknown, readonly opts: { attempts: number }) {}
    async isFailed() { return this.state === 'failed'; }
  }
  const jobs = new Map<string, Job>();
  const falha = { redisFora: false };
  const conexao = () => { if (falha.redisFora) throw new Error('ECONNREFUSED'); };
  class Queue {
    constructor(readonly name: string) {}
    on() { return this; }
    async add(_nome: string, data: unknown, opts: { jobId: string; attempts: number }) {
      conexao();
      const chave = `${this.name}:${opts.jobId}`;
      const atual = jobs.get(chave);
      if (atual) return atual; // BullMQ: id que ainda existe (em qualquer estado) não cria job novo nem dá erro
      const novo = new Job(this.name, opts.jobId, data, opts);
      jobs.set(chave, novo);
      return novo;
    }
    async getJob(jobId: string) { conexao(); return jobs.get(`${this.name}:${jobId}`); }
    async close() {}
  }
  return { Queue, jobs, falha };
});
vi.mock('bullmq', () => ({ Queue: fila.Queue, Worker: class {} }));

let t: Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let log: ReturnType<typeof vi.spyOn>;
beforeAll(async () => {
  t = await createTestDb();
  db = t.db as unknown as Db;
}, 120_000);
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await db.delete(schema.outbox);
  fila.jobs.clear();
  fila.falha.redisFora = false;
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  log.mockRestore();
});

const SENSIVEL = 'Failed query: insert into leads params: pessoa@exemplo.example,segredo-123';

/** Reconciliador real; staleMs negativo = a linha `enqueued` já está devida na rodada seguinte (sem esperar o lease). */
async function rodada() {
  const resultados: unknown[] = [];
  const r = startReconciler({ db, sink: new BullQueueSink({}), intervalMs: 3_600_000, staleMs: -60_000, onResult: (x) => resultados.push(x), onError: (e) => { throw e; } });
  r.stop();
  await r.tick();
  return resultados[0] ?? { enqueued: 0, retry: 0, failed: 0 };
}

/** Worker falso: uma tentativa de cada job que espera; ao gastar `attempts`, o job fica retido em `failed`. */
async function umaTentativa(efeito: () => Promise<void>) {
  for (const job of fila.jobs.values()) {
    if (job.state !== 'waiting' && job.state !== 'delayed') continue;
    job.attemptsMade++;
    try {
      await processJob(new PgEffectStore(db), 'entidades', job.data, efeito);
      job.state = 'completed';
    } catch (e) {
      job.failedReason = (e as Error).message;
      job.state = job.attemptsMade >= job.opts.attempts ? 'failed' : 'delayed';
    }
  }
}
const sempreFalha = async () => { throw new Error(SENSIVEL); };
const gastaTentativas = async () => { for (let i = 0; i < 5; i++) await umaTentativa(sempreFalha); };

const linha = async () => (await db.select().from(schema.outbox))[0]!;
const novoItem = () => enqueueOutbox(db, { queue: 'entidades', refId: 'ref-1', idempotencyKey: 'k-1' });
const logTexto = () => log.mock.calls.map((c: unknown[]) => c.join(' ')).join('\n');

describe('fila de falhas (O44)', () => {
  it('item que esgota as tentativas vira failed no outbox, é registrado uma vez no log e não volta', async () => {
    await novoItem();
    expect(await rodada()).toEqual({ enqueued: 1, retry: 0, failed: 0 });
    await gastaTentativas();
    expect([...fila.jobs.values()].map((j) => [j.state, j.attemptsMade])).toEqual([['failed', 5]]);

    expect(await rodada()).toEqual({ enqueued: 0, retry: 0, failed: 1 });
    const encerrada = await linha();
    expect(encerrada.status).toBe('failed');
    expect(encerrada.lastError).toBe('tentativas esgotadas na fila (5)');

    for (let i = 0; i < 3; i++) expect(await rodada()).toEqual({ enqueued: 0, retry: 0, failed: 0 });
    expect(await linha()).toEqual(encerrada); // nem tentativa nova, nem mudança
    expect(fila.jobs.size).toBe(1);
    expect(log).toHaveBeenCalledTimes(1);
    expect(logTexto()).toContain(encerrada.id);
    expect(logTexto()).toContain('esgotou as tentativas (5)');
  });

  it('o texto do erro do job não vai para o outbox nem para o log', async () => {
    await novoItem();
    await rodada();
    await gastaTentativas();
    await rodada();
    const tudo = `${JSON.stringify(await linha())}\n${logTexto()}`;
    for (const trecho of ['Failed query', 'pessoa@exemplo.example', 'segredo-123']) expect(tudo).not.toContain(trecho);
  });

  it('enquanto o job espera ou está entre tentativas, a linha segue enqueued', async () => {
    await novoItem();
    await rodada();
    expect(await rodada()).toEqual({ enqueued: 1, retry: 0, failed: 0 }); // esperando
    await umaTentativa(sempreFalha);
    expect(await rodada()).toEqual({ enqueued: 1, retry: 0, failed: 0 }); // entre tentativas
    expect((await linha()).status).toBe('enqueued');
    expect(fila.jobs.size).toBe(1);
    expect(log).not.toHaveBeenCalled();
  });

  it('falha passageira que se recupera termina done', async () => {
    await novoItem();
    await rodada();
    await umaTentativa(sempreFalha);
    await rodada();
    await umaTentativa(async () => {});
    expect((await linha()).status).toBe('done');
    expect(await rodada()).toEqual({ enqueued: 0, retry: 0, failed: 0 });
  });

  it('se o Redis perdeu o job falho antes da rodada, o item é reenfileirado (comportamento mantido)', async () => {
    await novoItem();
    await rodada();
    await gastaTentativas();
    fila.jobs.clear();
    expect(await rodada()).toEqual({ enqueued: 1, retry: 0, failed: 0 });
    expect((await linha()).status).toBe('enqueued');
    expect([...fila.jobs.values()].map((j) => [j.state, j.attemptsMade])).toEqual([['waiting', 0]]);
  });

  it('Redis fora na hora de consultar o job é falha transitória, não esgotamento', async () => {
    await novoItem();
    await rodada();
    await gastaTentativas();
    fila.falha.redisFora = true;
    expect(await rodada()).toEqual({ enqueued: 0, retry: 1, failed: 0 });
    expect((await linha()).status).toBe('enqueued');
    fila.falha.redisFora = false;
    expect(await rodada()).toEqual({ enqueued: 0, retry: 0, failed: 1 });
  });

  it('markFailed não faz uma linha done regredir', async () => {
    await novoItem();
    const { id } = await linha();
    await db.update(schema.outbox).set({ status: 'done' }).where(eq(schema.outbox.id, id));
    await new PgOutboxStore(db).markFailed(id, 'tarde demais', new Date());
    expect((await linha()).status).toBe('done');
  });
});

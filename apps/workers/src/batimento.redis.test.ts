// Batimento com BullMQ e Redis de VERDADE: worker no ar, falha definitiva, worker parado e retomado, e a rota lendo o mesmo Redis.
// Só com LN_TEST_REDIS_URL (Redis LOCAL de teste: o teste faz flushall). Dados MOCK; banco em memória.
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@ln/auth';
import { assertLocalTestHost, createTestDb } from '@ln/db/testing';
import { CHAVE_DO_BATIMENTO, estadoDosWorkers, startBatimento, VALIDADE_MS } from './batimento';
import { startWorkers } from './runtime';

const URL_REAL = process.env.LN_TEST_REDIS_URL;
if (URL_REAL) assertLocalTestHost(URL_REAL, 'LN_TEST_REDIS_URL');

describe.skipIf(!URL_REAL)('batimento com BullMQ e Redis reais', () => {
  let connection: IORedis;
  let leitura: IORedis;
  let fila: Queue;
  let t: Awaited<ReturnType<typeof createTestDb>>;
  const alertas: string[] = [];
  let falhar = true;

  beforeAll(async () => {
    t = await createTestDb();
    connection = new IORedis(URL_REAL!, { maxRetriesPerRequest: null });
    leitura = new IORedis(URL_REAL!, { maxRetriesPerRequest: 1 });
    await leitura.flushall();
    fila = new Queue('entidades', { connection });
  }, 120_000);
  afterAll(async () => {
    await fila.close();
    await leitura.flushall();
    connection.disconnect();
    leitura.disconnect();
    await t.close();
  });

  /** O processo de workers como o main monta: worker por fila com handler e o batimento lendo a fila. */
  function subir() {
    const workers = startWorkers({ connection, db: t.db as unknown as Db, handlers: { entidades: async () => { if (falhar) throw new Error('falha MOCK com parâmetro secreto'); } } });
    const batimento = startBatimento({
      redis: leitura, ligadas: ['entidades'], intervalMs: 100, filas: () => workers.workers.filter((w) => w.isRunning()).map((w) => w.name),
      falhasDe: async () => { const [total, [r]] = await Promise.all([fila.getFailedCount(), fila.getFailed(0, 0)]); return { total, ultimaEm: r?.finishedOn ?? null }; },
      alerta: (l) => alertas.push(l), log: () => {},
    });
    return { workers, batimento, parar: async () => { batimento.stop(); await workers.close(); } };
  }
  const estado = async (agora = new Date()) => estadoDosWorkers(await leitura.get(CHAVE_DO_BATIMENTO), agora, ['entidades']);
  async function ate(condicao: () => Promise<boolean>, oQue: string) {
    const fim = Date.now() + 20_000;
    while (!(await condicao())) {
      if (Date.now() > fim) throw new Error(`não aconteceu: ${oQue} ${JSON.stringify(await estado())}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  it('no ar, falha definitiva, parado, retomado e recuperado', async () => {
    const um = subir();
    await ate(async () => (await estado()).estado === 'ok', 'ok na subida');
    await fila.add('entidades', { refId: 'art-mock', idempotencyKey: 'k-mock-1' }, { jobId: 'entidades__k-mock-1', attempts: 2, backoff: { type: 'fixed', delay: 50 }, removeOnFail: false });
    await ate(async () => (await estado()).motivo === 'falha_definitiva', 'alerta de falha definitiva');
    expect(await estado()).toMatchObject({ estado: 'alerta', falhasDefinitivas: 1 });
    expect(alertas).toEqual(['[workers][ALERTA] fila entidades: 1 job(s) em falha definitiva (tentativas esgotadas)']);
    expect(await leitura.get(CHAVE_DO_BATIMENTO)).not.toMatch(/secreto|art-mock|k-mock/);

    // worker parado: o batimento deixa de ser gravado e envelhece
    await um.parar();
    const ultimo = (await estado()).ultimoBatimentoEm!;
    await new Promise((r) => setTimeout(r, 400));
    expect((await estado()).ultimoBatimentoEm, 'parado não grava mais').toBe(ultimo);
    expect(await estado(new Date(Date.parse(ultimo) + VALIDADE_MS + 1))).toMatchObject({ estado: 'parado', motivo: 'batimento_antigo' });

    // retomado: volta a bater; o job que falhou continua retido (só leitura) e o alerta segue até alguém tratar
    falhar = false;
    const dois = subir();
    await ate(async () => (await estado()).ultimoBatimentoEm! > ultimo, 'batimento retomado');
    expect(await estado()).toMatchObject({ estado: 'alerta', falhasDefinitivas: 1 });
    expect(await fila.getFailedCount()).toBe(1);
    // tratado (repetido com o defeito corrigido): sai de failed e o estado volta a ok
    await (await fila.getJob('entidades__k-mock-1'))!.retry();
    await ate(async () => (await estado()).estado === 'ok', 'recuperado');
    expect((await estado()).falhasDefinitivas).toBe(0);

    // worker fechado com o processo ainda batendo: não é ok
    await dois.workers.close();
    await ate(async () => (await estado()).motivo === 'fila_sem_worker', 'fila sem worker');
    dois.batimento.stop();
  }, 120_000);
});

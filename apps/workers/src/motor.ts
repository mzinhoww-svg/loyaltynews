// Motor do Intelligence (Fase 0, M0-1; desenho no doc "Motor do Intelligence: desenho de implementação das fases 1 a 4").
// Agenda das tarefas recorrentes do Intelligence dentro do worker, sem depender de ninguém abrir o Studio:
//  - a agenda é PERSISTENTE: a próxima execução de cada tarefa sai da última linha em `engine_runs`, então reinício e deploy não perdem
//    nem repetem rodada (antes o radar só rodava quando a tela abria);
//  - uma instância por vez por tarefa (trava consultiva do Postgres por tarefa), conferindo de novo dentro da trava;
//  - tarefa que falha registra o erro e tenta de novo no próximo ciclo, com espera crescente até o intervalo normal; nunca derruba o worker;
//  - saúde própria a cada 5 min: tarefa sem execução boa há 3 intervalos ou com 3 falhas seguidas vira "ALERTA motor:" (vai ao ops.log);
//  - parada de emergência: LN_MOTOR_PAUSED=1 (lida a cada ciclo). Nada aqui chama modelo nem API tarifada.
import { and, desc, eq, lt } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';

export interface MotorTask {
  name: string;
  everyMs: number;
  /** Executa a tarefa; devolve contagens numéricas que ficam no registro da execução. */
  run(now: Date): Promise<Record<string, number>>;
}

export interface MotorLock { tryAcquire(task: string): Promise<null | (() => Promise<void>)> }

export interface MotorRunRow { task: string; startedAt: Date; finishedAt: Date | null; status: string; counts: Record<string, number> | null; error: string | null }

export const MOTOR_TICK_MS = 60_000;
export const MOTOR_FIRST_DELAY_MS = 2 * 60_000;
export const MOTOR_RETENTION_DAYS = 30;
/** Execução que ficou "rodando" (processo morreu no meio) deixa de contar depois disto e a tarefa volta a rodar. */
export const MOTOR_STALE_RUN_MS = 30 * 60_000;
export const MOTOR_ALERT_EVERY_MS = 3_600_000;
const MIN = 60_000;

/** Chave numérica estável da trava consultiva de cada tarefa (faixa própria, longe da trava da Fábrica). */
export function motorLockKey(task: string): number {
  let h = 0;
  for (const ch of task) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return 0x4d4f0000 + (Math.abs(h) % 0xffff);
}

export function pgMotorLock(pool: { connect(): Promise<{ query(sql: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>; release(): void }> }): MotorLock {
  return {
    async tryAcquire(task) {
      const key = motorLockKey(task);
      const client = await pool.connect();
      try {
        const r = await client.query('select pg_try_advisory_lock($1) as ok', [key]);
        if (r.rows[0]?.['ok'] !== true) { client.release(); return null; }
      } catch (e) { client.release(); throw e; }
      return async () => { try { await client.query('select pg_advisory_unlock($1)', [key]); } finally { client.release(); } };
    },
  };
}

/** Trava só em memória (testes e um processo único). */
export function memoryMotorLock(): MotorLock {
  const held = new Set<string>();
  return {
    async tryAcquire(task) {
      if (held.has(task)) return null;
      held.add(task);
      return async () => { held.delete(task); };
    },
  };
}

const shortError = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@'"]+@/gi, '$1***@').slice(0, 300);

export class PgMotorStore {
  constructor(private readonly db: Db) {}

  async recent(task: string, n: number): Promise<MotorRunRow[]> {
    const t = schema.engineRuns;
    const rows = await this.db.select().from(t).where(eq(t.task, task)).orderBy(desc(t.startedAt)).limit(n);
    return rows.map((r) => ({ task: r.task, startedAt: r.startedAt, finishedAt: r.finishedAt, status: r.status, counts: r.counts ?? null, error: r.error }));
  }

  async lastOk(task: string): Promise<MotorRunRow | null> {
    const t = schema.engineRuns;
    const [r] = await this.db.select().from(t).where(and(eq(t.task, task), eq(t.status, 'ok'))).orderBy(desc(t.startedAt)).limit(1);
    return r ? { task: r.task, startedAt: r.startedAt, finishedAt: r.finishedAt, status: r.status, counts: r.counts ?? null, error: r.error } : null;
  }

  async start(task: string, at: Date): Promise<number> {
    const [r] = await this.db.insert(schema.engineRuns).values({ task, startedAt: at, status: 'rodando' }).returning({ id: schema.engineRuns.id });
    return r!.id;
  }

  async finish(id: number, at: Date, status: 'ok' | 'erro', counts: Record<string, number> | null, error: string | null): Promise<void> {
    await this.db.update(schema.engineRuns).set({ finishedAt: at, status, counts, error }).where(eq(schema.engineRuns.id, id));
  }

  async purge(before: Date): Promise<number> {
    const del = await this.db.delete(schema.engineRuns).where(lt(schema.engineRuns.startedAt, before)).returning({ id: schema.engineRuns.id });
    return del.length;
  }
}

/** Situação de cada tarefa, para a tela do Studio e para a saúde. */
export interface MotorTaskStatus {
  task: string;
  everyMin: number;
  ultimaExecucao: string | null;
  ultimoStatus: string | null;
  ultimaOk: string | null;
  falhasSeguidas: number;
  ultimoErro: string | null;
  atrasada: boolean;
  contagens: Record<string, number> | null;
}

export async function motorStatus(store: PgMotorStore, tasks: ReadonlyArray<Pick<MotorTask, 'name' | 'everyMs'>>, now: Date): Promise<MotorTaskStatus[]> {
  const out: MotorTaskStatus[] = [];
  for (const t of tasks) {
    const recent = await store.recent(t.name, 5);
    const ok = recent.find((r) => r.status === 'ok') ?? (await store.lastOk(t.name));
    let falhas = 0;
    for (const r of recent) { if (r.status === 'erro') falhas++; else if (r.status === 'ok') break; }
    const ultima = recent[0] ?? null;
    out.push({
      task: t.name, everyMin: Math.round(t.everyMs / MIN),
      ultimaExecucao: ultima?.startedAt.toISOString() ?? null, ultimoStatus: ultima?.status ?? null, ultimaOk: ok?.startedAt.toISOString() ?? null,
      falhasSeguidas: falhas, ultimoErro: recent.find((r) => r.status === 'erro')?.error ?? null,
      atrasada: !ok || now.getTime() - ok.startedAt.getTime() > 3 * t.everyMs,
      contagens: ok?.counts ?? null,
    });
  }
  return out;
}

/** Atraso antes da próxima tentativa depois de N falhas seguidas: 1, 2, 4, 8... minutos, nunca acima do intervalo normal. */
export function retryDelayMs(falhas: number, everyMs: number): number {
  if (falhas <= 0) return everyMs;
  return Math.min(everyMs, MIN * 2 ** Math.min(falhas - 1, 10));
}

/** A tarefa está no horário? Considera a última execução (boa, com erro ou presa em "rodando"). */
export function isDue(recent: MotorRunRow[], everyMs: number, now: Date): boolean {
  const last = recent[0];
  if (!last) return true;
  const age = now.getTime() - last.startedAt.getTime();
  if (last.status === 'rodando') return age > Math.max(MOTOR_STALE_RUN_MS, 2 * everyMs);
  let falhas = 0;
  for (const r of recent) { if (r.status === 'erro') falhas++; else break; }
  return age >= (falhas ? retryDelayMs(falhas, everyMs) : everyMs);
}

export interface MotorOptions {
  db: Db;
  tasks: MotorTask[];
  lock: MotorLock;
  env?: Record<string, string | undefined>;
  now?: () => Date;
  tickMs?: number;
  firstDelayMs?: number;
  log?: (line: string) => void;
}

export interface Motor {
  stop(): void;
  /** Um ciclo: roda (e espera) as tarefas no horário. Exportado para teste. */
  tick(): Promise<string[]>;
  tasks: MotorTask[];
}

export function startMotor(o: MotorOptions): Motor {
  const now = o.now ?? (() => new Date());
  const env = o.env ?? process.env;
  const store = new PgMotorStore(o.db);
  const log = o.log ?? ((l: string) => console.log(l));
  const inFlight = new Set<string>();

  const runOne = async (task: MotorTask): Promise<boolean> => {
    const release = await o.lock.tryAcquire(task.name);
    if (!release) return false;
    try {
      // confere de novo dentro da trava: outra instância pode ter acabado de rodar
      if (!isDue(await store.recent(task.name, 12), task.everyMs, now())) return false;
      const started = now();
      const id = await store.start(task.name, started);
      try {
        const counts = await task.run(started);
        await store.finish(id, now(), 'ok', counts, null);
        log(`[motor] ${task.name} ok em ${now().getTime() - started.getTime()} ms ${JSON.stringify(counts)}`);
      } catch (e) {
        const msg = shortError(e);
        await store.finish(id, now(), 'erro', null, msg);
        log(`[motor] ${task.name} falhou: ${msg}`);
      }
      return true;
    } finally {
      await release();
    }
  };

  const tick = async (): Promise<string[]> => {
    if (env['LN_MOTOR_PAUSED'] === '1' || env['LN_MOTOR_PAUSED']?.toLowerCase() === 'true') return [];
    const ran: string[] = [];
    await Promise.all(o.tasks.map(async (task) => {
      if (inFlight.has(task.name)) return;
      inFlight.add(task.name);
      try {
        if (!isDue(await store.recent(task.name, 12), task.everyMs, now())) return;
        if (await runOne(task)) ran.push(task.name);
      } catch (e) {
        log(`[motor] ${task.name} não rodou: ${shortError(e)}`);
      } finally {
        inFlight.delete(task.name);
      }
    }));
    return ran;
  };

  let interval: ReturnType<typeof setInterval> | null = null;
  const first = setTimeout(() => {
    void tick();
    interval = setInterval(() => void tick(), o.tickMs ?? MOTOR_TICK_MS);
  }, o.firstDelayMs ?? MOTOR_FIRST_DELAY_MS);

  return {
    tasks: o.tasks,
    tick,
    stop() { clearTimeout(first); if (interval) clearInterval(interval); },
  };
}

/**
 * Tarefa de saúde do próprio motor: alerta tarefa atrasada (sem execução boa há 3 intervalos) ou com 3 falhas seguidas, no máximo
 * uma vez por hora por tarefa; uma vez por dia apaga registros com mais de 30 dias.
 */
export function motorHealthTask(o: { db: Db; watched: () => ReadonlyArray<Pick<MotorTask, 'name' | 'everyMs'>>; bootAt: Date; onAlert: (line: string) => void; now?: () => Date }): MotorTask {
  const store = new PgMotorStore(o.db);
  const lastAlert = new Map<string, number>();
  let lastPurgeDay = '';
  return {
    name: 'motor.saude',
    everyMs: MOTOR_SCHEDULE[1].everyMs,
    async run(at) {
      const t = at.getTime();
      const status = await motorStatus(store, o.watched(), at);
      let alertas = 0;
      for (const s of status) {
        const every = s.everyMin * MIN;
        // logo depois da subida a tarefa ainda não teve chance de rodar
        const atrasadaDeVerdade = s.atrasada && t - o.bootAt.getTime() > 3 * every;
        const motivo = s.falhasSeguidas >= 3 ? `${s.falhasSeguidas} falhas seguidas (último erro: ${s.ultimoErro ?? 'sem mensagem'})`
          : atrasadaDeVerdade ? `sem execução boa há mais de ${3 * s.everyMin} min (última boa: ${s.ultimaOk ?? 'nunca'})` : null;
        if (!motivo) continue;
        const prev = lastAlert.get(s.task);
        if (prev !== undefined && t - prev < MOTOR_ALERT_EVERY_MS) continue;
        lastAlert.set(s.task, t);
        alertas++;
        o.onAlert(`ALERTA motor: ${s.task} ${motivo}`);
      }
      let apagadas = 0;
      const day = at.toISOString().slice(0, 10);
      if (day !== lastPurgeDay) {
        lastPurgeDay = day;
        apagadas = await store.purge(new Date(t - MOTOR_RETENTION_DAYS * 86_400_000));
      }
      return { tarefas: status.length, alertas, apagadas };
    },
  };
}

/** Agenda do motor nesta fase (nome e intervalo); o worker liga cada nome à sua função e o Studio mostra a situação de cada uma. */
export const MOTOR_SCHEDULE = [
  { name: 'radar.sync', everyMs: 15 * MIN },
  { name: 'motor.saude', everyMs: 5 * MIN },
  { name: 'campanhas.consolidar', everyMs: 15 * MIN },
  { name: 'radar.quente', everyMs: 5 * MIN },
  { name: 'produtos.calcular', everyMs: 60 * MIN },
  { name: 'radar.retroativa', everyMs: 10 * MIN },
  { name: 'regras.detectar', everyMs: 60 * MIN },
  { name: 'clientes.relatorios', everyMs: 60 * MIN },
  { name: 'regulatorio.monitorar', everyMs: 60 * MIN },
  // DP-138: sinais de troca de empresa dos executivos com card (uma busca por pessoa, crédito gratuito do Exa)
  { name: 'executivos.mudancas', everyMs: 30 * 24 * 60 * MIN },
] as const satisfies ReadonlyArray<Pick<MotorTask, 'name' | 'everyMs'>>;

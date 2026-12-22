// Supervisor do worker, no mesmo arquivo do bundle (dist/index.js). Teste no staging em 10/12/2026: com `auto_restart` ligado, a Vertra
// NÃO religou o app depois que o processo saiu com código 1 (nem em 6 minutos). Então toda saída do worker (falta de memória, erro sem
// tratamento, vigia de memória) o deixava parado até alguém reiniciar à mão: foi assim que a Fábrica ficou 12 h fora em 10/12.
// O processo da Vertra passa a ser este supervisor, pequeno e sem trabalho: ele roda o worker como processo filho e o religa sempre que
// ele sai, com espera crescente (2 s a 60 s; volta a 2 s depois de 10 min no ar). Com SIGTERM/SIGINT ele repassa ao filho e não religa.
// O filho recebe --max-old-space-size (70% de LN_WORKER_MEM_LIMIT_MB) para o heap não crescer até o limite do contêiner.
// LN_WORKER_SUPERVISOR=off roda o worker direto, como antes.

export const BACKOFF_MS = [2_000, 5_000, 15_000, 30_000, 60_000] as const;
export const STABLE_AFTER_MS = 10 * 60_000;
export const CHILD_ENV = 'LN_WORKER_CHILD';
/** Horas (ms, separadas por vírgula) das religadas recentes, passadas ao filho para o batimento denunciar queda em laço. */
export const RELIGADAS_ENV = 'LN_WORKER_RELIGADAS';
/** Janela das religadas que o supervisor guarda (a regra do alerta está em batimento.ts). */
export const JANELA_DAS_RELIGADAS_MS = 30 * 60_000;

export function shouldSupervise(env: Record<string, string | undefined>): boolean {
  return env[CHILD_ENV] !== '1' && (env.LN_WORKER_SUPERVISOR ?? '').toLowerCase() !== 'off';
}

export function heapArgFor(limitMb: number): string {
  return `--max-old-space-size=${Math.max(128, Math.round(limitMb * 0.7))}`;
}

export interface ChildLike {
  on(ev: 'exit', cb: (code: number | null, signal: string | null) => void): unknown;
  kill(signal: NodeJS.Signals): unknown;
}

export interface SupervisorDeps {
  /** `religadas`: horas (ms) em que o worker foi religado na última janela, a mais antiga primeiro. */
  spawnChild: (religadas: readonly number[]) => ChildLike;
  log?: (line: string) => void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  /** Chamado quando o supervisor termina (depois de um sinal e da saída do filho). */
  exit?: (code: number) => void;
}

export function runSupervisor(d: SupervisorDeps) {
  const log = d.log ?? ((l: string) => console.log(l));
  const now = d.now ?? (() => Date.now());
  const setTimer = d.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const exit = d.exit ?? ((c: number) => process.exit(c));
  let child: ChildLike | null = null;
  let stopping = false;
  let attempt = 0;
  let restarts = 0;
  let religadas: number[] = [];
  const start = () => {
    if (stopping) return;
    const startedAt = now();
    religadas = religadas.filter((t) => startedAt - t < JANELA_DAS_RELIGADAS_MS);
    child = d.spawnChild(religadas);
    child.on('exit', (code, signal) => {
      child = null;
      if (stopping) { exit(0); return; }
      if (now() - startedAt >= STABLE_AFTER_MS) attempt = 0;
      const wait = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]!;
      attempt += 1; restarts += 1;
      log(`[supervisor] ALERTA worker saiu (código ${code ?? '-'}, sinal ${signal ?? '-'}); religando em ${Math.round(wait / 1000)} s (religadas: ${restarts})`);
      religadas.push(now());
      setTimer(start, wait);
    });
  };
  const stop = (signal: NodeJS.Signals) => {
    stopping = true;
    if (child) child.kill(signal); else exit(0);
  };
  start();
  return { stop, restarts: () => restarts };
}

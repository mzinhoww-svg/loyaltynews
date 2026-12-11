// Vigia de memória do worker. Incidente de 10/12/2026: o processo passou do limite de memória da Vertra às 03:41 (Cuiabá), foi morto pelo
// sistema e ficou 12 h e meia parado, porque a reinicialização automática da Vertra não pegou a morte por falta de memória. Ninguém soube.
// O vigia mede a memória do processo a cada intervalo e sai SOZINHO antes do limite, com código 1, que a Vertra trata como queda e religa:
//   - acima do limite suave (padrão 80%): alerta no log (vai para o banco pelo ops.log), para o trabalho com calma (mesma parada do SIGTERM)
//     e sai; se a parada travar, sai mesmo assim depois de `drainMs`.
//   - acima do limite duro (padrão 92%): sai na hora.
// Ambiente: LN_WORKER_MEM_LIMIT_MB (memória do app na Vertra, padrão 1024), LN_WORKER_MEM_SOFT_PCT, LN_WORKER_MEM_HARD_PCT,
// LN_WORKER_MEM_WATCHDOG=off desliga. A trava consultiva da Fábrica é de sessão do PostgreSQL: cai junto com o processo.

export interface MemoryWatchdogConfig {
  enabled: boolean;
  limitMb: number;
  softPct: number;
  hardPct: number;
  intervalMs: number;
  drainMs: number;
}

const DEFAULTS: MemoryWatchdogConfig = { enabled: true, limitMb: 1024, softPct: 80, hardPct: 92, intervalMs: 30_000, drainMs: 90_000 };

function num(v: string | undefined, min: number, max: number): number | undefined {
  if (v === undefined || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

export function memoryWatchdogConfig(env: Record<string, string | undefined>): MemoryWatchdogConfig {
  const limitMb = num(env.LN_WORKER_MEM_LIMIT_MB, 64, 65_536) ?? DEFAULTS.limitMb;
  let softPct = num(env.LN_WORKER_MEM_SOFT_PCT, 30, 98) ?? DEFAULTS.softPct;
  let hardPct = num(env.LN_WORKER_MEM_HARD_PCT, 31, 99) ?? DEFAULTS.hardPct;
  if (hardPct <= softPct) { softPct = DEFAULTS.softPct; hardPct = DEFAULTS.hardPct; }
  return { ...DEFAULTS, enabled: (env.LN_WORKER_MEM_WATCHDOG ?? '').toLowerCase() !== 'off', limitMb, softPct, hardPct };
}

export interface MemoryWatchdogOptions {
  config: MemoryWatchdogConfig;
  /** Parada calma (a mesma do SIGTERM, sem o process.exit). */
  drain: () => Promise<void>;
  exit: (code: number) => void;
  rss?: () => number;
  log?: (line: string) => void;
  alert?: (line: string) => void;
}

export function startMemoryWatchdog(o: MemoryWatchdogOptions): { stop: () => void } | null {
  const c = o.config;
  if (!c.enabled) return null;
  const rss = o.rss ?? (() => process.memoryUsage().rss);
  const log = o.log ?? ((l: string) => console.log(l));
  const alert = o.alert ?? ((l: string) => console.error(l));
  const soft = (c.limitMb * c.softPct) / 100;
  const hard = (c.limitMb * c.hardPct) / 100;
  let leaving = false;
  let lastReport = 0;
  const tick = () => {
    if (leaving) return;
    const mb = Math.round(rss() / (1024 * 1024));
    const now = Date.now();
    if (now - lastReport >= 10 * 60_000) { lastReport = now; log(`[workers] memória: ${mb} MB de ${c.limitMb} MB`); }
    if (mb >= hard) {
      leaving = true;
      alert(`[workers] ALERTA memória: ${mb} MB (limite duro ${Math.round(hard)} MB de ${c.limitMb} MB); saindo agora para a Vertra religar`);
      o.exit(1);
      return;
    }
    if (mb >= soft) {
      leaving = true;
      alert(`[workers] ALERTA memória: ${mb} MB (limite suave ${Math.round(soft)} MB de ${c.limitMb} MB); parando o trabalho e saindo para a Vertra religar`);
      const deadline = setTimeout(() => o.exit(1), c.drainMs);
      void o.drain().catch(() => {}).finally(() => { clearTimeout(deadline); o.exit(1); });
    }
  };
  const t = setInterval(tick, c.intervalMs);
  t.unref?.();
  log(`[workers] vigia de memória ligado: sai com ${Math.round(soft)} MB (suave) ou ${Math.round(hard)} MB (duro) de ${c.limitMb} MB`);
  return { stop: () => clearInterval(t) };
}

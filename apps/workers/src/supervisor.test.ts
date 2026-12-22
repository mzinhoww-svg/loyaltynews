import { describe, expect, it } from 'vitest';
import { BACKOFF_MS, heapArgFor, JANELA_DAS_RELIGADAS_MS, runSupervisor, shouldSupervise, STABLE_AFTER_MS, type ChildLike } from './supervisor';

class FakeChild implements ChildLike {
  private cb: ((c: number | null, s: string | null) => void) | null = null;
  killed: string | null = null;
  on(_ev: 'exit', cb: (c: number | null, s: string | null) => void) { this.cb = cb; }
  kill(signal: NodeJS.Signals) { this.killed = signal; this.cb?.(null, signal); }
  die(code: number | null, signal: string | null = null) { this.cb?.(code, signal); }
}

function harness() {
  const children: FakeChild[] = [];
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const logs: string[] = [];
  const exits: number[] = [];
  const recebidas: number[][] = [];
  let t = 0;
  const sup = runSupervisor({
    spawnChild: (r) => { recebidas.push([...r]); const c = new FakeChild(); children.push(c); return c; },
    log: (l) => logs.push(l), now: () => t, setTimer: (fn, ms) => { timers.push({ fn, ms }); }, exit: (c) => exits.push(c),
  });
  return { sup, children, timers, logs, exits, recebidas, advance: (ms: number) => { t += ms; }, fire: () => timers.shift()!.fn() };
}

describe('supervisor do worker (a Vertra não religa o app quando o processo sai)', () => {
  it('liga por padrão; não liga no filho nem com off', () => {
    expect(shouldSupervise({})).toBe(true);
    expect(shouldSupervise({ LN_WORKER_CHILD: '1' })).toBe(false);
    expect(shouldSupervise({ LN_WORKER_SUPERVISOR: 'off' })).toBe(false);
  });

  it('heap do filho em 70% do limite', () => {
    expect(heapArgFor(1024)).toBe('--max-old-space-size=717');
    expect(heapArgFor(100)).toBe('--max-old-space-size=128');
  });

  it('religa o worker que sai (inclusive morto por falta de memória), com espera crescente', () => {
    const h = harness();
    expect(h.children).toHaveLength(1);
    h.children[0]!.die(1);
    expect(h.timers[0]!.ms).toBe(BACKOFF_MS[0]);
    expect(h.logs[0]).toContain('ALERTA worker saiu (código 1');
    h.fire();
    expect(h.children).toHaveLength(2);
    h.children[1]!.die(null, 'SIGKILL');
    expect(h.timers[0]!.ms).toBe(BACKOFF_MS[1]);
    h.fire();
    for (let i = 2; i < 8; i++) { h.children[i]!.die(1); h.fire(); }
    expect(h.children).toHaveLength(9);
    h.children[8]!.die(1);
    expect(h.timers[0]!.ms).toBe(BACKOFF_MS[BACKOFF_MS.length - 1]);
    expect(h.exits).toEqual([]);
  });

  it('passa ao filho as horas das religadas recentes e esquece as antigas', () => {
    const h = harness();
    h.children[0]!.die(1); h.fire();
    h.advance(60_000);
    h.children[1]!.die(1); h.fire();
    expect(h.recebidas).toEqual([[], [0], [0, 60_000]]);
    h.advance(JANELA_DAS_RELIGADAS_MS);
    h.children[2]!.die(1); h.fire();
    expect(h.recebidas[3]).toEqual([60_000 + JANELA_DAS_RELIGADAS_MS]);
  });

  it('depois de 10 min no ar a espera volta ao começo', () => {
    const h = harness();
    h.children[0]!.die(1); h.fire();
    h.children[1]!.die(1); h.fire();
    h.advance(STABLE_AFTER_MS);
    h.children[2]!.die(1);
    expect(h.timers[0]!.ms).toBe(BACKOFF_MS[0]);
  });

  it('SIGTERM repassa ao filho, não religa e encerra', () => {
    const h = harness();
    h.sup.stop('SIGTERM');
    expect(h.children[0]!.killed).toBe('SIGTERM');
    expect(h.timers).toHaveLength(0);
    expect(h.exits).toEqual([0]);
  });
});

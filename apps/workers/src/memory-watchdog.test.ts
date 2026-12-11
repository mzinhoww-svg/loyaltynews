// Vigia de memória do worker (incidente de 10/12/2026: o processo passou do limite da Vertra às 03:41 de Cuiabá, foi morto por falta de
// memória e ficou 12 h parado, porque a reinicialização automática não pegou a morte por OOM). O vigia sai SOZINHO antes do limite.
import { describe, expect, it, vi } from 'vitest';
import { memoryWatchdogConfig, startMemoryWatchdog } from './memory-watchdog';

const MB = 1024 * 1024;

describe('memoryWatchdogConfig', () => {
  it('usa 1024 MB, 80% e 92% por padrão', () => {
    expect(memoryWatchdogConfig({})).toEqual({ enabled: true, limitMb: 1024, softPct: 80, hardPct: 92, intervalMs: 30_000, drainMs: 90_000 });
  });
  it('lê o ambiente e desliga com off', () => {
    expect(memoryWatchdogConfig({ LN_WORKER_MEM_LIMIT_MB: '512', LN_WORKER_MEM_SOFT_PCT: '70', LN_WORKER_MEM_HARD_PCT: '90' })).toMatchObject({ limitMb: 512, softPct: 70, hardPct: 90 });
    expect(memoryWatchdogConfig({ LN_WORKER_MEM_WATCHDOG: 'off' }).enabled).toBe(false);
  });
  it('ignora valores inválidos e mantém hard acima de soft', () => {
    expect(memoryWatchdogConfig({ LN_WORKER_MEM_LIMIT_MB: 'abc', LN_WORKER_MEM_SOFT_PCT: '95', LN_WORKER_MEM_HARD_PCT: '90' })).toMatchObject({ limitMb: 1024, softPct: 80, hardPct: 92 });
  });
});

describe('startMemoryWatchdog', () => {
  const base = { enabled: true, limitMb: 1000, softPct: 80, hardPct: 92, intervalMs: 1000, drainMs: 5000 };

  it('abaixo do limite não faz nada', () => {
    vi.useFakeTimers();
    const exit = vi.fn(); const drain = vi.fn(async () => {});
    const w = startMemoryWatchdog({ config: base, rss: () => 500 * MB, drain, exit, log: () => {}, alert: () => {} });
    vi.advanceTimersByTime(5000);
    expect(drain).not.toHaveBeenCalled(); expect(exit).not.toHaveBeenCalled();
    w?.stop(); vi.useRealTimers();
  });

  it('acima do limite suave: alerta, para o trabalho com calma e sai com código 1 (a Vertra religa)', async () => {
    vi.useFakeTimers();
    const exit = vi.fn(); const drain = vi.fn(async () => {}); const alert = vi.fn();
    const w = startMemoryWatchdog({ config: base, rss: () => 850 * MB, drain, exit, log: () => {}, alert });
    await vi.advanceTimersByTimeAsync(1000);
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('ALERTA memória'));
    expect(drain).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(drain).toHaveBeenCalledTimes(1); // uma reinicialização só
    w?.stop(); vi.useRealTimers();
  });

  it('se a parada calma travar, sai mesmo assim depois do prazo', async () => {
    vi.useFakeTimers();
    const exit = vi.fn(); const drain = vi.fn(() => new Promise<void>(() => {}));
    const w = startMemoryWatchdog({ config: base, rss: () => 850 * MB, drain, exit, log: () => {}, alert: () => {} });
    await vi.advanceTimersByTimeAsync(1000);
    expect(exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(exit).toHaveBeenCalledWith(1);
    w?.stop(); vi.useRealTimers();
  });

  it('acima do limite duro: sai na hora, sem esperar a parada calma', async () => {
    vi.useFakeTimers();
    const exit = vi.fn(); const drain = vi.fn(() => new Promise<void>(() => {}));
    const w = startMemoryWatchdog({ config: base, rss: () => 950 * MB, drain, exit, log: () => {}, alert: () => {} });
    await vi.advanceTimersByTimeAsync(1000);
    expect(exit).toHaveBeenCalledWith(1);
    expect(drain).not.toHaveBeenCalled();
    w?.stop(); vi.useRealTimers();
  });

  it('desligado não liga o timer', () => {
    expect(startMemoryWatchdog({ config: { ...base, enabled: false }, drain: async () => {}, exit: () => {} })).toBeNull();
  });
});

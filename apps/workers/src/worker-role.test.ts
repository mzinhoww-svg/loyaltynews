import { describe, expect, it } from 'vitest';
import { runsFactory, runsIntelligence, workerRole } from './worker-role';

describe('workerRole', () => {
  it('padrão é completo (tudo no mesmo processo, como antes)', () => {
    expect(workerRole({})).toBe('completo');
    expect(runsFactory('completo') && runsIntelligence('completo')).toBe(true);
  });
  it('fabrica sem Intelligence; motor sem Fábrica', () => {
    expect(workerRole({ LN_WORKER_ROLE: 'Fabrica' })).toBe('fabrica');
    expect([runsFactory('fabrica'), runsIntelligence('fabrica')]).toEqual([true, false]);
    expect(workerRole({ LN_WORKER_ROLE: 'motor' })).toBe('motor');
    expect([runsFactory('motor'), runsIntelligence('motor')]).toEqual([false, true]);
  });
  it('valor desconhecido recusa a subida', () => {
    expect(() => workerRole({ LN_WORKER_ROLE: 'tudo' })).toThrow(/LN_WORKER_ROLE/);
  });
});

// GET /api/status/workers: códigos, corpo mínimo, cache e uma leitura por vez. Sem rede: o leitor do batimento é injetado.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CACHE_MS, limparCacheDosWorkersParaTeste, PRAZO_MS, statusDosWorkers } from '../../_lib/status-workers';
import { GET } from './route';

const T = new Date('2026-11-29T12:00:00.000Z');
const batimento = (o: { ha?: number; filas?: string[]; total?: number } = {}) => JSON.stringify({
  em: new Date(T.getTime() - (o.ha ?? 1000)).toISOString(), desde: T.toISOString(), filas: o.filas ?? ['entidades'],
  falhas: { entidades: { total: o.total ?? 0, ultimaEm: o.total ? T.getTime() - 5000 : null } },
});
async function pedir(leitor: (() => Promise<string | null>) | null, agora = T) {
  const r = await statusDosWorkers(leitor, agora);
  return { status: r.status, corpo: (await r.json()) as Record<string, unknown>, cache: r.headers.get('cache-control') };
}
afterEach(() => { limparCacheDosWorkersParaTeste(); vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('GET /api/status/workers', () => {
  it('ok 200; alerta 424; parado e indisponível 503; corpo só com os quatro campos', async () => {
    const casos: [string | null, number, string, string | null][] = [
      [batimento(), 200, 'ok', null],
      [batimento({ total: 2 }), 424, 'alerta', 'falha_definitiva'],
      [batimento({ filas: [] }), 424, 'alerta', 'fila_sem_worker'],
      [batimento({ ha: 61_000 }), 503, 'parado', 'batimento_antigo'],
      [null, 503, 'parado', 'sem_batimento'],
    ];
    for (const [gravado, status, estado, motivo] of casos) {
      limparCacheDosWorkersParaTeste();
      const r = await pedir(async () => gravado);
      expect([r.status, r.corpo.estado, r.corpo.motivo, r.cache], String(gravado)).toEqual([status, estado, motivo, 'no-store']);
      expect(Object.keys(r.corpo).sort()).toEqual(['estado', 'falhasDefinitivas', 'motivo', 'ultimoBatimentoEm']);
    }
  });

  it('Redis fora ou lento: 503 indisponivel, sem a mensagem do erro; sem REDIS_URL ou em nodb também', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const falha = await pedir(async () => { throw new Error('rediss://usuario:segredo@host'); });
    expect([falha.status, falha.corpo.estado]).toEqual([503, 'indisponivel']);
    expect(JSON.stringify(falha.corpo)).not.toMatch(/segredo|rediss|host/);
    expect(log).toHaveBeenCalledTimes(1);
    limparCacheDosWorkersParaTeste();
    vi.useFakeTimers();
    const lenta = statusDosWorkers(() => new Promise(() => {}), T);
    await vi.advanceTimersByTimeAsync(PRAZO_MS + 1);
    expect((await lenta).status).toBe(503);
    vi.useRealTimers();
    expect((await pedir(null)).corpo.estado).toBe('indisponivel');
    vi.stubEnv('REDIS_URL', '');
    expect((await GET()).status).toBe(503);
    vi.stubEnv('REDIS_URL', 'redis://127.0.0.1:1');
    vi.stubEnv('APP_MODE', 'nodb');
    expect((await GET()).status).toBe(503);
  });

  it('guarda a leitura por pouco tempo e faz uma por vez', async () => {
    let leituras = 0;
    let gravado = batimento();
    const leitor = async () => { leituras += 1; return gravado; };
    const juntas = await Promise.all([pedir(leitor), pedir(leitor), pedir(leitor)]);
    expect([leituras, juntas.map((r) => r.status)]).toEqual([1, [200, 200, 200]]);
    gravado = batimento({ total: 1 });
    expect((await pedir(leitor, new Date(T.getTime() + CACHE_MS - 1))).status).toBe(200);
    expect((await pedir(leitor, new Date(T.getTime() + CACHE_MS))).status).toBe(424);
    expect(leituras).toBe(2);
  });

  it('o estado envelhece mesmo com a leitura guardada', async () => {
    const gravado = batimento({ ha: 55_000 });
    expect((await pedir(async () => gravado)).status).toBe(200);
    expect((await pedir(async () => gravado, new Date(T.getTime() + 6_000))).corpo.motivo).toBe('batimento_antigo');
  });
});

// Parecer 137 da Security, C1 (classe do S-1 do parecer 49): Redis que aceita a conexão e não responde não pode acumular conexões no web.
// A rota inteira, com o `ioredis` trocado por um dublê que conta as conexões abertas. Sem rede.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limparCacheDosWorkersParaTeste } from '../../_lib/status-workers';
import { GET } from './route';

const redis = vi.hoisted(() => ({ abertas: 0, maximo: 0, criadas: 0, penduraEm: 'get' as 'get' | 'connect' | 'nada', valor: null as string | null }));
vi.mock('ioredis', () => ({
  default: class {
    private aberta = true;
    constructor() {
      redis.criadas += 1;
      redis.abertas += 1;
      redis.maximo = Math.max(redis.maximo, redis.abertas);
    }
    on() { return this; }
    connect() { return redis.penduraEm === 'connect' ? new Promise<void>(() => {}) : Promise.resolve(); }
    get() { return redis.penduraEm === 'get' ? new Promise<string | null>(() => {}) : Promise.resolve(redis.valor); }
    disconnect() {
      if (!this.aberta) return;
      this.aberta = false;
      redis.abertas -= 1;
    }
  },
}));

beforeEach(() => {
  limparCacheDosWorkersParaTeste();
  Object.assign(redis, { abertas: 0, maximo: 0, criadas: 0, penduraEm: 'get', valor: null });
  vi.stubEnv('REDIS_URL', 'redis://127.0.0.1:1');
  vi.stubEnv('APP_MODE', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.useFakeTimers({ now: new Date('2026-11-29T12:00:00Z') });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Um pedido a cada segundo por `segundos`; devolve os códigos respondidos. */
async function pedirPor(segundos: number) {
  const respostas: Promise<Response>[] = [];
  for (let s = 0; s < segundos; s += 1) {
    respostas.push(GET());
    await vi.advanceTimersByTimeAsync(1000);
  }
  await vi.advanceTimersByTimeAsync(5000);
  return (await Promise.all(respostas)).map((r) => r.status);
}

describe('GET /api/status/workers com o Redis travado', () => {
  for (const onde of ['get', 'connect'] as const) {
    it(`pendurado no ${onde} por 60 s: nunca mais de 1 conexão aberta, e toda resposta é 503`, async () => {
      redis.penduraEm = onde;
      const codigos = await pedirPor(60);
      expect(new Set(codigos)).toEqual(new Set([503]));
      expect(redis.maximo).toBe(1);
      expect(redis.abertas, 'a conexão que não respondeu foi fechada').toBe(0);
    });
  }

  it('Redis são: uma só conexão do processo atende as leituras seguintes', async () => {
    redis.penduraEm = 'nada';
    await pedirPor(45);
    expect([redis.criadas, redis.abertas, redis.maximo]).toEqual([1, 1, 1]);
  });

  it('volta sozinho quando o Redis volta a responder', async () => {
    await pedirPor(15);
    redis.penduraEm = 'nada';
    redis.valor = JSON.stringify({ em: new Date(Date.now() + 30_000).toISOString(), desde: new Date().toISOString(), filas: ['entidades'], falhas: { entidades: { total: 0, ultimaEm: null } } });
    const codigos = await pedirPor(30);
    expect(codigos.at(-1)).toBe(200);
    expect(redis.abertas).toBe(1);
  });
});

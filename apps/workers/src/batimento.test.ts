// Batimento dos workers (missão 48 h, PM fcaa5c0c): parado e retomado, alerta de falha definitiva e de fila sem worker. Sem rede: o Redis é um
// armazém em memória e a contagem das filas é injetada. A prova com BullMQ e Redis de verdade está em batimento.redis.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { CHAVE_DO_BATIMENTO, estadoDosWorkers, JANELA_DAS_QUEDAS_MS, JANELA_DO_ALERTA_MS, religadasDoAmbiente, startBatimento, VALIDADE_MS, type Batimento, type FalhasDaFila } from './batimento';

const T0 = new Date('2026-11-29T12:00:00.000Z');
const abertos: { stop(): void }[] = [];
afterEach(() => { for (const b of abertos.splice(0)) b.stop(); });

function cenario() {
  const c = {
    agora: T0, gravado: null as string | null, ttl: 0, filas: ['entidades'] as string[], falhas: { total: 0, ultimaEm: null } as FalhasDaFila | Error, redisFora: false,
    alertas: [] as string[], linhas: [] as string[], erros: [] as string[],
    ligar() {
      const b = startBatimento({
        redis: { set: async (chave, valor, _modo, s) => { if (c.redisFora) throw new Error('redis fora'); expect(chave).toBe(CHAVE_DO_BATIMENTO); c.gravado = valor; c.ttl = s; } },
        ligadas: ['entidades'], filas: () => c.filas, falhasDe: async () => { if (c.falhas instanceof Error) throw c.falhas; return c.falhas; },
        intervalMs: 3_600_000, now: () => c.agora, log: (l) => c.linhas.push(l), alerta: (l) => c.alertas.push(l), onError: (e) => c.erros.push((e as Error).message),
      });
      abertos.push(b);
      return b;
    },
    passar(ms: number) { c.agora = new Date(c.agora.getTime() + ms); },
    estado: () => estadoDosWorkers(c.gravado, c.agora, ['entidades']),
    /** A batida disparada na subida é assíncrona. */
    assentar: () => new Promise((r) => setTimeout(r, 5)),
  };
  return c;
}

describe('batimento: queda em laço', () => {
  const gravado = (religadas?: number[]) => JSON.stringify({ em: T0.toISOString(), desde: T0.toISOString(), filas: ['entidades'], falhas: { entidades: { total: 0, ultimaEm: null } }, religadas });
  const ha = (min: number) => T0.getTime() - min * 60_000;
  it('três religadas recentes = alerta mesmo com batimento novo; duas ou antigas não', () => {
    expect(estadoDosWorkers(gravado([ha(3), ha(2), ha(1)]), T0, ['entidades'])).toMatchObject({ estado: 'alerta', motivo: 'reinicios_seguidos' });
    expect(estadoDosWorkers(gravado([ha(2), ha(1)]), T0, ['entidades']).estado).toBe('ok');
    const velha = T0.getTime() - JANELA_DAS_QUEDAS_MS;
    expect(estadoDosWorkers(gravado([velha, ha(2), ha(1)]), T0, ['entidades']).estado).toBe('ok');
    expect(estadoDosWorkers(gravado(undefined), T0, ['entidades']).estado, 'batimento da versão anterior').toBe('ok');
  });
  it('lê as horas passadas pelo supervisor e ignora lixo', () => {
    expect(religadasDoAmbiente('1000,2000')).toEqual([1000, 2000]);
    expect([religadasDoAmbiente(undefined), religadasDoAmbiente(''), religadasDoAmbiente('x,,-1')]).toEqual([[], [], []]);
  });
});

describe('batimento: parado e retomado', () => {
  it('no ar = ok; parou de bater = parado, com a última hora; retomado = ok de novo', async () => {
    const c = cenario();
    expect(c.estado()).toEqual({ estado: 'parado', motivo: 'sem_batimento', ultimoBatimentoEm: null, falhasDefinitivas: null });
    const primeiro = c.ligar();
    await c.assentar();
    expect(c.estado()).toEqual({ estado: 'ok', motivo: null, ultimoBatimentoEm: T0.toISOString(), falhasDefinitivas: 0 });
    expect(c.ttl).toBeGreaterThan(VALIDADE_MS / 1000);
    primeiro.stop();
    c.passar(VALIDADE_MS);
    await primeiro.tick(); // parado não grava mais
    expect(c.estado().estado, 'no limite ainda vale').toBe('ok');
    c.passar(1);
    expect(c.estado()).toEqual({ estado: 'parado', motivo: 'batimento_antigo', ultimoBatimentoEm: T0.toISOString(), falhasDefinitivas: null });
    c.ligar();
    await c.assentar();
    expect(c.estado()).toMatchObject({ estado: 'ok', ultimoBatimentoEm: c.agora.toISOString() });
  });

  it('Redis fora: a batida falha sem derrubar o processo, o estado envelhece e volta quando o Redis volta', async () => {
    const c = cenario();
    const b = c.ligar();
    await c.assentar();
    c.redisFora = true;
    c.passar(VALIDADE_MS + 1);
    await b.tick();
    expect([c.erros, c.estado().estado]).toEqual([['redis fora'], 'parado']);
    c.redisFora = false;
    await b.tick();
    expect(c.estado().estado).toBe('ok');
  });
});

describe('batimento: alerta', () => {
  it('falha definitiva nova: uma linha de alerta por aumento, estado alerta; zerada = recuperado', async () => {
    const c = cenario();
    const b = c.ligar();
    await c.assentar();
    c.falhas = { total: 1, ultimaEm: c.agora.getTime() };
    await b.tick();
    await b.tick();
    expect(c.alertas).toEqual(['[workers][ALERTA] fila entidades: 1 job(s) em falha definitiva (tentativas esgotadas)']);
    expect(c.estado()).toMatchObject({ estado: 'alerta', motivo: 'falha_definitiva', falhasDefinitivas: 1 });
    c.falhas = { total: 2, ultimaEm: c.agora.getTime() };
    await b.tick();
    expect(c.alertas).toHaveLength(2);
    c.falhas = { total: 0, ultimaEm: null };
    await b.tick();
    expect(c.linhas).toContain('[workers] fila entidades: nenhuma falha definitiva retida');
    expect(c.estado()).toMatchObject({ estado: 'ok', falhasDefinitivas: 0 });
  });

  it('falha retida antiga continua contada, sem alerta; recente já na subida avisa', async () => {
    const velha = cenario();
    velha.falhas = { total: 3, ultimaEm: T0.getTime() - JANELA_DO_ALERTA_MS };
    velha.ligar();
    await velha.assentar();
    expect([velha.alertas, velha.estado()]).toEqual([[], { estado: 'ok', motivo: null, ultimoBatimentoEm: T0.toISOString(), falhasDefinitivas: 3 }]);
    const nova = cenario();
    nova.falhas = { total: 3, ultimaEm: T0.getTime() - JANELA_DO_ALERTA_MS + 1 };
    nova.ligar();
    await nova.assentar();
    expect([nova.alertas.length, nova.estado().estado]).toEqual([1, 'alerta']);
  });

  it('fila ligada sem worker rodando: alerta e linha; volta quando o worker volta', async () => {
    const c = cenario();
    const b = c.ligar();
    await c.assentar();
    c.filas = [];
    await b.tick();
    await b.tick();
    expect(c.alertas).toEqual(['[workers][ALERTA] fila(s) ligada(s) sem worker rodando: entidades']);
    expect(c.estado()).toMatchObject({ estado: 'alerta', motivo: 'fila_sem_worker' });
    c.filas = ['entidades'];
    await b.tick();
    expect(c.linhas).toContain('[workers] todas as filas ligadas voltaram a ter worker');
    expect(c.estado().estado).toBe('ok');
  });

  it('contagem ilegível não vira ok', async () => {
    const c = cenario();
    c.falhas = new Error('sem leitura');
    c.ligar();
    await c.assentar();
    expect(c.estado()).toMatchObject({ estado: 'alerta', motivo: 'contagem_indisponivel', falhasDefinitivas: null });
    expect(c.erros).toEqual(['sem leitura']);
  });

  it('o que vai ao Redis é só hora, filas e contagem; lixo gravado = sem batimento', async () => {
    const c = cenario();
    c.ligar();
    await c.assentar();
    expect(Object.keys(JSON.parse(c.gravado!) as Batimento).sort()).toEqual(['desde', 'em', 'falhas', 'filas', 'religadas']);
    for (const lixo of ['', 'x', '{}', '{"em":"ontem","filas":[],"falhas":{}}', '{"em":"2026-11-29T12:00:00Z","filas":"entidades","falhas":{}}', '{"em":"2026-11-29T12:00:00Z","filas":[],"falhas":null}']) {
      expect(estadoDosWorkers(lixo, T0, ['entidades']), lixo).toMatchObject({ estado: 'parado', motivo: 'sem_batimento' });
    }
  });
});

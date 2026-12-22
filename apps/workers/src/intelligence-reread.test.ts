import { describe, it, expect, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import type { Db } from '@ln/intelligence';
import { comTextoCurtoPeloServico, startIntelligenceReread } from './intelligence-reread';

const db = { query: async () => ({ rows: [] }) } as unknown as Db;
const SEED = fileURLToPath(new URL('../../../packages/intelligence/data/seed.public.v5.json', import.meta.url));
const ALL_ON = () => true;

describe('releitura de páginas oficiais (Intelligence) no worker: desligada por padrão', () => {
  it('sem a chave do job, sem a flag intelligencePessoas (resolvedor) ou sem o conjunto, não liga e não agenda nada', () => {
    const lines: string[] = [];
    const log = (l: string) => lines.push(l);
    expect(startIntelligenceReread({ db, env: {}, log })).toBeNull();
    expect(startIntelligenceReread({ db, env: { LN_INTELLIGENCE_REREAD: 'on' }, log })).toBeNull(); // sem resolvedor: toda flag desligada
    expect(startIntelligenceReread({ db, env: { LN_INTELLIGENCE_REREAD: 'on' }, flags: () => false, log })).toBeNull();
    expect(startIntelligenceReread({ db, env: { LN_INTELLIGENCE_REREAD: 'on' }, flags: () => { throw new Error('flags indisponíveis'); }, log })).toBeNull(); // falha fechada
    expect(startIntelligenceReread({ db, env: {}, flags: ALL_ON, log })).toBeNull(); // flag ligada, mas o job não foi ligado
    expect(startIntelligenceReread({ db, env: { LN_INTELLIGENCE_REREAD: 'on' }, flags: ALL_ON, log })).toBeNull(); // falta o conjunto
    expect(lines.join('\n')).toMatch(/intelligencePessoas desligada/);
    expect(lines.join('\n')).toMatch(/LN_REREAD_SEED/);
  });

  it('a flag NÃO é lida de variável de ambiente própria: LN_INTELLIGENCE_PESSOAS=on não liga nada (ADR-022)', () => {
    const h = startIntelligenceReread({ db, env: { LN_INTELLIGENCE_REREAD: 'on', LN_INTELLIGENCE_PESSOAS: 'on', LN_FLAGS_ON: 'intelligencePessoas', LN_REREAD_SEED: SEED }, log: () => undefined });
    expect(h).toBeNull();
  });

  it('o primeiro ciclo espera a carga do conjunto (ready), mesmo se ela falhar', async () => {
    vi.useFakeTimers();
    try {
      const ordem: string[] = [];
      let soltar!: () => void;
      const ready = new Promise<void>((r) => { soltar = r; }).then(() => { ordem.push('carga'); throw new Error('falhou'); });
      const dbSpy = { query: async () => { ordem.push('ciclo'); return { rows: [] }; } } as unknown as Db;
      const h = startIntelligenceReread({ db: dbSpy, env: { LN_INTELLIGENCE_REREAD: 'on', LN_REREAD_SEED: SEED }, flags: ALL_ON, log: () => undefined, ready });
      await vi.advanceTimersByTimeAsync(61_000);
      expect(ordem).toEqual([]);
      soltar();
      await vi.advanceTimersByTimeAsync(10);
      expect(ordem[0]).toBe('carga');
      h!.stop();
    } finally { vi.useRealTimers(); }
  });

  it('com a chave do job, a flag pelo resolvedor e o conjunto, liga (17 páginas oficiais) e o stop cancela os timers; nunca loga segredo', () => {
    const lines: string[] = [];
    const secret = 'sk-' + 'Q'.repeat(32);
    const h = startIntelligenceReread({ db, env: { LN_INTELLIGENCE_REREAD: 'on', LN_REREAD_SEED: SEED, BRIGHTDATA_API_KEY: secret }, flags: ALL_ON, log: (l) => lines.push(l) });
    expect(h).not.toBeNull();
    h!.stop();
    expect(lines[0]).toMatch(/ligado: \d+ páginas, intervalo 168 h/);
    expect(lines.join('\n')).not.toContain(secret);
  });
});

describe('página que só monta o texto com JavaScript', () => {
  const longo = 'Conselho de administração '.repeat(60);
  it('texto curto na leitura direta: usa o do serviço; texto bom: nem chama o serviço; serviço falhou: fica o que veio', async () => {
    const servico = vi.fn(async () => ({ ok: true, text: longo, finalUrl: 'https://x.example' }));
    expect((await comTextoCurtoPeloServico(async () => ({ ok: true, text: 'Governance' }), servico)('https://x.example')).text).toBe(longo);
    expect(servico).toHaveBeenCalledTimes(1);
    expect((await comTextoCurtoPeloServico(async () => ({ ok: true, text: longo }), servico)('https://x.example')).text).toBe(longo);
    expect(servico).toHaveBeenCalledTimes(1);
    expect((await comTextoCurtoPeloServico(async () => ({ ok: true, text: 'Governance' }), async () => ({ ok: false, failure: 'cota' }))('https://x.example')).text).toBe('Governance');
  });
});

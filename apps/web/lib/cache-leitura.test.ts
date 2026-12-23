import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comCache, esquecerCache, MAX_CHAVES, TTL_MS, VELHO_MS } from './cache-leitura';

// Relógio próprio: o cache recebe `agora`, então nada aqui espera de verdade.
let t = 0;
const agora = () => t;
const ler = <T>(chave: string, f: () => Promise<T | null>, velhoMs?: number) => comCache(chave, f, { agora, ...(velhoMs ? { velhoMs } : {}) });
const assentar = () => new Promise((r) => setTimeout(r, 0));
/** Promessa que o teste resolve quando quiser. */
function adiada<T>() {
  let ok!: (v: T) => void;
  const p = new Promise<T>((r) => { ok = r; });
  return { p, ok };
}

beforeEach(() => { t = 1_000_000; vi.stubEnv('LN_CACHE_LEITURA', 'on'); esquecerCache(); });
afterEach(() => { esquecerCache(); vi.unstubAllEnvs(); });

describe('comCache: validade', () => {
  it('dentro do prazo não lê de novo', async () => {
    const f = vi.fn(async () => 'a');
    await ler('k', f);
    t += TTL_MS - 1;
    expect(await ler('k', f)).toBe('a');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('vencido: devolve o velho na hora, atualiza em segundo plano e a visita seguinte vê o novo', async () => {
    await ler('k', async () => 'velho');
    t += TTL_MS;
    expect(await ler('k', async () => 'novo')).toBe('velho');
    await assentar();
    expect(await ler('k', async () => 'nunca')).toBe('novo');
  });

  it('velho demais: espera a leitura', async () => {
    await ler('k', async () => 'velho');
    t += VELHO_MS;
    expect(await ler('k', async () => 'novo')).toBe('novo');
  });

  it('dado de pessoa (velhoMs = TTL): passou de 60 s nunca é servido, nem com o banco fora do ar', async () => {
    await ler('k', async () => 'pessoa', TTL_MS);
    t += TTL_MS;
    await expect(ler('k', async () => { throw new Error('banco'); }, TTL_MS)).rejects.toThrow('banco');
  });

  it('a idade conta do início da leitura, não do fim', async () => {
    const a = adiada<string>();
    const p = ler('k', () => a.p);
    t += TTL_MS;
    a.ok('lento');
    await p;
    const f = vi.fn(async () => 'novo');
    expect(await ler('k', f)).toBe('lento');
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('comCache: uma leitura por vez', () => {
  it('visitas simultâneas compartilham a mesma leitura', async () => {
    const a = adiada<number>();
    const f = vi.fn(() => a.p);
    const todas = Promise.all([ler('k', f), ler('k', f), ler('k', f)]);
    a.ok(7);
    expect(await todas).toEqual([7, 7, 7]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('leitura presa deixa de ser compartilhada e não sobrescreve a mais nova quando enfim termina', async () => {
    const presa = adiada<string>();
    const p = ler('k', () => presa.p);
    t += 15_000;
    expect(await ler('k', async () => 'nova')).toBe('nova');
    presa.ok('antiga');
    await p;
    expect(await ler('k', async () => 'x')).toBe('nova');
  });
});

describe('comCache: falha e "não existe"', () => {
  it('falha não é guardada: a próxima visita tenta de novo', async () => {
    await expect(ler('k', async () => { throw new Error('banco'); })).rejects.toThrow('banco');
    expect(await ler('k', async () => 'ok')).toBe('ok');
  });

  it('erro síncrono também não prende a chave', async () => {
    await expect(ler('k', () => { throw new Error('sinc'); })).rejects.toThrow('sinc');
    expect(await ler('k', async () => 'ok')).toBe('ok');
  });

  it('banco fora do ar: segue o último dado bom até 10 min; depois a falha aparece', async () => {
    const falha = async () => { throw new Error('banco'); };
    await ler('k', async () => 'bom');
    t += VELHO_MS - 1;
    expect(await ler('k', falha)).toBe('bom');
    await assentar();
    expect(await ler('k', falha)).toBe('bom');
    t += 1;
    await expect(ler('k', falha)).rejects.toThrow('banco');
  });

  it('null não é guardado e apaga o que havia', async () => {
    const f = vi.fn(async () => null);
    await ler('k', f);
    await ler('k', f);
    expect(f).toHaveBeenCalledTimes(2);
    await ler('k', async () => 'existia');
    t += TTL_MS;
    await ler('k', async () => null); // atualiza em segundo plano: despublicado
    await assentar();
    expect(await ler('k', async () => null)).toBeNull();
  });
});

describe('comCache: limite, esquecer e desligar', () => {
  it(`no máximo ${MAX_CHAVES} chaves; sai a usada há mais tempo`, async () => {
    for (let i = 0; i < MAX_CHAVES; i++) await ler(`k${i}`, async () => i);
    await ler('k0', async () => -1); // usada agora: fica
    await ler('extra', async () => 1);
    expect(await ler('k0', async () => -1)).toBe(0);
    expect(await ler('k1', async () => -1)).toBe(-1);
  });

  it('esquecerCache apaga só o prefixo', async () => {
    await ler('campanhas:base', async () => 1);
    await ler('programas:lista', async () => 1);
    esquecerCache('campanhas:');
    expect(await ler('campanhas:base', async () => 2)).toBe(2);
    expect(await ler('programas:lista', async () => 2)).toBe(1);
  });

  it('escrita no meio de uma leitura: o dado de antes da escrita não fica guardado', async () => {
    const a = adiada<string>();
    const p = ler('k', () => a.p);
    esquecerCache();
    a.ok('antes da escrita');
    await p;
    expect(await ler('k', async () => 'depois')).toBe('depois');
  });

  it.each([['LN_CACHE_LEITURA=off', { LN_CACHE_LEITURA: 'off', NODE_ENV: 'production' }], ['testes', { LN_CACHE_LEITURA: '', NODE_ENV: 'test' }], ['build de e2e', { LN_CACHE_LEITURA: '', NODE_ENV: 'production', LN_E2E_BUILD: '1' }]])('desligado: %s', async (_n, env) => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const f = vi.fn(async () => 1);
    await ler('k', f);
    await ler('k', f);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('produção sem a variável: ligado', async () => {
    vi.stubEnv('LN_CACHE_LEITURA', '');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('LN_E2E_BUILD', '');
    const f = vi.fn(async () => 1);
    await ler('k', f);
    await ler('k', f);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('fontes reserva (CLS)', () => {
  const app = resolve(import.meta.dirname, '../app');
  it('toda reserva citada no layout tem @font-face com as medidas da fonte', () => {
    const css = readFileSync(resolve(app, 'fonts/reserva.css'), 'utf8');
    const layout = readFileSync(resolve(app, 'layout.tsx'), 'utf8');
    const nomes = [...layout.matchAll(/'(LN \w+ Reserva(?: Android)?)'/g)].map((m) => m[1]);
    expect(nomes).toHaveLength(6);
    expect(layout).toContain("import './fonts/reserva.css'");
    for (const n of nomes) expect(css).toMatch(new RegExp(`font-family: '${n}';\\s+src: local\\([^;]+;\\s+(?:font-weight: [\\d ]+;.*\\s+)?size-adjust: [\\d.]+%; ascent-override`));
  });
});

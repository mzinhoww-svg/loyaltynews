// Parecer 112 da Security (28/11/2026). Conferência estática (nenhum script é executado) e o resolvedor de chaves com ambiente sintético.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { keyEnvName, keysFromEnv } from '../keys';

const PKG = fileURLToPath(new URL('../..', import.meta.url));
const arquivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    if (n === 'node_modules') return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : [p];
  });
const rel = (p: string) => relative(PKG, p).split(sep).join('/');
const todos = arquivos(PKG).filter((p) => !rel(p).startsWith('src/tests/'));
const codigo = todos.filter((p) => /^(src|scripts)\//.test(rel(p)));
const com = (lista: string[], re: RegExp) => lista.filter((p) => re.test(readFileSync(p, 'utf8'))).map(rel);

/** Caminho de perfil do Windows com nome de conta; marcadores entre <> passam. */
const CONTA = /[A-Za-z]:[\\/]+Users[\\/]+(?!<)[^\\/"'`\s<>]+/;
// Montada em partes para o próprio teste não repetir no repositório os nomes que procura.
const COFRE = new RegExp([["LN", "VAULT", "DIR"].join("_"), ["agent", "api", "keys"].join("-"), String.raw`\.vault\b`, String.raw`agent-[0-9a-f]{8}-[0-9a-f]{4}-`].join("|"));

describe('pacote sem caminho da conta e sem leitura de cofre', () => {
  it('nenhum arquivo do pacote traz caminho de perfil do Windows com nome de conta', () => {
    expect(todos.length).toBeGreaterThan(10);
    expect(com(todos, CONTA)).toEqual([]);
  });

  it('nenhum código aponta para cofre de agente', () => {
    expect(codigo.length).toBeGreaterThan(5);
    expect(com(codigo, COFRE)).toEqual([]);
  });

  it('todo script que usa chave a recebe de keysFromEnv', () => {
    const usam = codigo.filter((p) => rel(p).startsWith('scripts/') && /resolveSecret|probeQuota\(|authorization:/.test(readFileSync(p, 'utf8')));
    expect(usam.length).toBeGreaterThan(0);
    expect(usam.filter((p) => !/keysFromEnv\(/.test(readFileSync(p, 'utf8'))).map(rel)).toEqual([]);
  });

  it('as expressões acusam o formato antigo (controle)', () => {
    const antigo = ['C:', 'Users', 'alguem', 'AppData', 'Roaming'].join('/');
    expect(CONTA.test(antigo)).toBe(true);
    expect(CONTA.test(antigo.split('/').join('\\\\'))).toBe(true);
    expect(CONTA.test('C:/Users/<conta>/AppData')).toBe(false);
    expect(COFRE.test(`process.env.${['LN', 'VAULT', 'DIR'].join('_')} ?? x`)).toBe(true);
  });
});

describe('keysFromEnv', () => {
  it('usa os nomes LN_ e ignora o número da conta', () => {
    expect(keyEnvName('TAVILY_API_KEY_2')).toBe('LN_TAVILY_API_KEY');
    expect(keyEnvName('APIFY_API_TOKEN')).toBe('LN_APIFY_API_TOKEN');
  });

  it('sem configuração explícita, para e diz o nome da variável; nome sem LN_ não vale', () => {
    expect(() => keysFromEnv(['EXA_API_KEY'], { env: {} })).toThrow(/LN_EXA_API_KEY/);
    expect(() => keysFromEnv(['EXA_API_KEY'], { env: { EXA_API_KEY: 'sintetica' } })).toThrow(/LN_EXA_API_KEY/);
    expect(() => keysFromEnv(['EXA_API_KEY'], { env: { LN_EXA_API_KEY: '   ' } })).toThrow();
  });

  it('exige todas por padrão; anyOf aceita uma; sem chave pedida não exige nada', () => {
    const env = { LN_EXA_API_KEY: 'sintetica' };
    expect(() => keysFromEnv(['EXA_API_KEY', 'ZYTE_API_KEY'], { env })).toThrow(/LN_ZYTE_API_KEY/);
    expect(keysFromEnv(['EXA_API_KEY', 'ZYTE_API_KEY'], { env, anyOf: true })('EXA_API_KEY')).toBe('sintetica');
    expect(() => keysFromEnv(['ZYTE_API_KEY'], { env, anyOf: true })).toThrow(/ao menos uma/);
    expect(keysFromEnv([], { env: {} })('EXA_API_KEY')).toBeUndefined();
  });

  it('não entrega chave que o script não pediu e a mensagem não leva valor', () => {
    const env = { LN_EXA_API_KEY: 'valor-sintetico', LN_ZYTE_API_KEY: 'outro' };
    expect(keysFromEnv(['EXA_API_KEY'], { env })('ZYTE_API_KEY')).toBeUndefined();
    expect(() => keysFromEnv(['EXA_API_KEY', 'APIFY_API_TOKEN'], { env })).toThrow(/^(?!.*valor-sintetico)/);
  });
});

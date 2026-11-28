/**
 * Parecer Security 112: nenhum arquivo deste pacote leva caminho do computador de alguém nem aponta para o cofre de chaves, e os scripts que
 * usam provedor só recebem a chave por entrada. Este teste NÃO executa os scripts.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NOMES_DE_CHAVE, avisoDeChave, chaveDeEntrada, chavesAusentes } from '../../scripts/chave-de-entrada.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const EU = 'sem-caminho-local.test.ts';
/** Pasta pessoal com nome (marcadores entre <> são permitidos), cofre de chaves e identificador de agente. */
const PROIBIDOS: readonly [string, RegExp][] = [
  ['pasta pessoal do Windows', /[A-Za-z]:(?:\\{1,2}|\\?\/)Users(?:\\{1,2}|\\?\/)(?![<$%{])[\p{L}\p{N}._-]+/iu],
  ['cofre de chaves', /agent-api-keys|\.vault\b|LN_VAULT_DIR/],
  ['identificador de agente', /agent-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i],
];
const achados = (texto: string) => PROIBIDOS.filter(([, re]) => re.test(texto)).map(([n]) => n);

function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === 'captures' || e.name.startsWith('.')) return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? arquivos(p) : /\.(ts|mts|mjs|js|json|md|sql|yml|yaml|txt)$/.test(e.name) && e.name !== EU ? [p] : [];
  });
}

describe('sem caminho do computador nem cofre no pacote', () => {
  it('nenhum arquivo do pacote leva pasta pessoal, cofre ou identificador de agente', () => {
    const lista = arquivos(RAIZ);
    expect(lista.length).toBeGreaterThan(50);
    expect(lista.flatMap((f) => achados(readFileSync(f, 'utf8')).map((a) => `${relative(RAIZ, f)}: ${a}`))).toEqual([]);
  });

  it('controle negativo: o verificador acusa cada forma e aceita o marcador', () => {
    const nome = ['fu', 'lano'].join('');
    for (const t of [`C:/Users/${nome}/x`, `C:\\Users\\${nome}\\x`, `C:\\\\Users\\\\${nome}`, `C:\\/Users\\/${nome}\\/`]) expect(achados(t), t).toEqual(['pasta pessoal do Windows']);
    expect(achados(['agent', 'api', 'keys'].join('-'))).toEqual(['cofre de chaves']);
    expect(achados('agent-0123abcd-0123-4567-89ab-0123456789ab')).toEqual(['identificador de agente']);
    expect(achados('<PASTA_DO_USUARIO>/OpenBot/x e C:/Users/<CONTA>/y')).toEqual([]);
  });

  it('a chave só vem da entrada: sem variável não há valor, e nada de caminho padrão', () => {
    expect(chaveDeEntrada(NOMES_DE_CHAVE.exa, {})).toBeUndefined();
    expect(chaveDeEntrada(NOMES_DE_CHAVE.exa, { [NOMES_DE_CHAVE.exa]: '   ' })).toBeUndefined();
    expect(chaveDeEntrada(NOMES_DE_CHAVE.exa, { OUTRA: 'x', EXA_API_KEY: 'x' })).toBeUndefined();
    expect(chaveDeEntrada(NOMES_DE_CHAVE.exa, { [NOMES_DE_CHAVE.exa]: ' falsa ' })).toBe('falsa');
    expect(chavesAusentes([NOMES_DE_CHAVE.zyte, NOMES_DE_CHAVE.exa, NOMES_DE_CHAVE.exa], { [NOMES_DE_CHAVE.zyte]: 'f' })).toEqual([NOMES_DE_CHAVE.exa]);
    expect(avisoDeChave([NOMES_DE_CHAVE.exa])).toContain('LN_EXA_API_KEY');
  });

  it.each(['discover-leadership.ts', 'reader-live-test.ts'])('%s usa a entrada e para sem a chave', (nome) => {
    const fonte = readFileSync(join(RAIZ, 'scripts', nome), 'utf8');
    expect(fonte).toContain("from './chave-de-entrada.mjs'");
    expect(fonte).toMatch(/console\.error\(avisoDeChave\([^\n]*\);\s*process\.exit\(2\)/);
    expect(fonte).not.toMatch(/readFileSync\(f|join\(VAULT/);
  });

  it('capture-leadership.ts não usa chave nenhuma (ADR-007: só HTTP direto)', () => {
    const fonte = readFileSync(join(RAIZ, 'scripts', 'capture-leadership.ts'), 'utf8');
    expect(fonte).not.toMatch(/chaveDeEntrada|resolveSecret|API_KEY|API_TOKEN|readFileSync/);
  });
});

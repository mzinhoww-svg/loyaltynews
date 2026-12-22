import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nomeEditoria, rotuloBloqueio, rotuloVeredito } from './fabrica-rotulos';

describe('rótulos da Fábrica', () => {
  it('todo código de bloqueio do pipeline tem nome em português', () => {
    const fonte = readFileSync(resolve(__dirname, '../../../../../packages/editorial/src/pipeline/jobs.ts'), 'utf8');
    const tipo = fonte.slice(fonte.indexOf('export type BlockerCode ='), fonte.indexOf('export interface Blocked '));
    const codigos = [...tipo.matchAll(/\| '([a-z_]+)'/g)].map((m) => m[1]!);
    expect(codigos.length).toBeGreaterThan(15);
    expect(codigos.filter((c) => rotuloBloqueio(c) === c)).toEqual([]);
  });
  it('código desconhecido aparece como veio', () => {
    expect(rotuloBloqueio('novo_codigo')).toBe('novo_codigo');
    expect(nomeEditoria('nao-existe')).toBe('nao-existe');
  });
  it('veredito em palavras', () => {
    expect(rotuloVeredito('fail')).toBe('não confirmada');
    expect(rotuloVeredito(null)).toBe('sem veredito');
  });
});

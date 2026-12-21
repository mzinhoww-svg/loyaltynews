import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Auditoria de 21/12/2026: o portal prometia e-mail que não sai e "fonte oficial" onde a fonte é de terceiros. Enquanto o envio estiver
// desligado, estas frases não voltam. Ao ligar o envio, ajuste os textos e este teste na mesma entrega.
const RAIZ = join(__dirname, '../app/(portal)');
function telas(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? telas(join(dir, e.name)) : e.name.endsWith('.tsx') && !e.name.includes('.test.') ? [join(dir, e.name)] : []));
}
const PROIBIDAS = [
  'Você recebe um e-mail quando houver campanha', 'direto na sua caixa de entrada', 'Avise-me quando voltar',
  'com a fonte oficial de cada dado', 'nas fontes oficiais citadas',
];

describe('promessas do portal', () => {
  it('nenhuma tela promete e-mail que não é enviado nem fonte oficial que não foi conferida', () => {
    const achadas = telas(RAIZ).flatMap((f) => { const t = readFileSync(f, 'utf8'); return PROIBIDAS.filter((p) => t.includes(p)).map((p) => `${f.slice(RAIZ.length)}: ${p}`); });
    expect(achadas).toEqual([]);
  });
  it('o formulário de aviso diz antes do envio que o aviso ainda não começou', () => {
    const t = readFileSync(join(RAIZ, '_components/market-client.tsx'), 'utf8');
    expect(t.indexOf('alerta-sem-envio')).toBeGreaterThan(0);
    expect(t.indexOf('alerta-sem-envio')).toBeLessThan(t.indexOf('name="email"'));
  });
});

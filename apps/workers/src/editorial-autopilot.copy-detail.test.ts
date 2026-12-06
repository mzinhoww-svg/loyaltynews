import { describe, expect, it } from 'vitest';
import { copyDetail } from './editorial-autopilot';

describe('copyDetail (log de diagnóstico da cópia)', () => {
  it('resume as sub-checagens do gate sem texto da matéria', () => {
    const out = copyDetail([
      { code: 'copy_literal', message: '11 palavras consecutivas idênticas à fonte nubank-newsroom' },
      { code: 'copy_literal', message: '42% dos 5-gramas coincidem com a fonte nubank-newsroom' },
      { code: 'copy_literal', message: 'titulo copia trecho da fonte nubank-newsroom' },
      { code: 'copy_literal', message: 'resumo copia trecho da fonte idv' },
    ]);
    expect(out).toBe(' cópia=[seq=11;taxa5=42%;titulo;resumo]');
  });
  it('ignora mensagens fora do formato fixo e outros códigos (podem trazer texto)', () => {
    expect(copyDetail([
      { code: 'copy_literal', message: 'corpo: reescreva "trecho da fonte aqui"' },
      { code: 'unsupported_claim', message: '11 palavras consecutivas idênticas' },
    ])).toBe('');
    expect(copyDetail(undefined)).toBe('');
  });
});

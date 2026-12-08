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

describe('editorDetail (motivo da recusa do revisor no log)', () => {
  it('mostra até 2 motivos do revisor, em uma linha, cortados', async () => {
    const { editorDetail } = await import('./editorial-autopilot');
    expect(editorDetail(undefined)).toBe('');
    expect(editorDetail([{ code: 'copy_literal', message: 'x' }])).toBe('');
    const out = editorDetail([
      { code: 'editor_rejected', message: 'Título "promete"\nmais do que a fonte diz' },
      { code: 'editor_rejected', message: 'a'.repeat(300) },
      { code: 'editor_rejected', message: 'terceiro motivo' },
    ]);
    expect(out.startsWith(' revisor=[Título promete mais do que a fonte diz | ')).toBe(true);
    expect(out).not.toContain('terceiro');
    expect(out).not.toContain('\n');
    expect(out.length).toBeLessThan(400);
  });
});

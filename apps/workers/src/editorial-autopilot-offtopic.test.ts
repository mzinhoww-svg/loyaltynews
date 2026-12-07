// Log de itens barrados como fora do tema: traz o título público da fonte (uma linha, até 100 caracteres) e o motivo.
import { describe, expect, it } from 'vitest';
import { offTopicDetail } from './editorial-autopilot';

describe('offTopicDetail', () => {
  it('motivo pela triagem, pelo filtro de editorias ou por antiguidade; título limpo e cortado', () => {
    expect(offTopicDetail('MOCK Banco lança "cartão"\n novo', [{ code: 'not_relevant' }])).toBe(` motivo=triagem título="MOCK Banco lança 'cartão' novo"`);
    expect(offTopicDetail('MOCK Ibovespa', [{ code: 'off_topic' }])).toBe(' motivo=fora_editorias título="MOCK Ibovespa"');
    expect(offTopicDetail(undefined, [{ code: 'stale_source' }])).toBe(' motivo=antiga');
    const longo = offTopicDetail('x'.repeat(300), []);
    expect(longo.length).toBeLessThan(130);
    expect(longo.endsWith('…"')).toBe(true);
  });
});

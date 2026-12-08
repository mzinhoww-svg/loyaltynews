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

import { originDetail, line } from './editorial-autopilot';
describe('originDetail (DP-131)', () => {
  it('título e URL de origem; sem URL inválida', () => {
    expect(originDetail({ title: 'MOCK "Título"', url: 'https://www.exemplo.com.br/a' })).toBe(` título="MOCK 'Título'" origem=https://www.exemplo.com.br/a`);
    expect(originDetail({ title: '', url: 'javascript:alert(1)' })).toBe('');
    expect(originDetail(undefined)).toBe('');
  });
  it('entra no fim da linha do item', () => {
    expect(line({ articleId: 'art_1', sourceId: 'mock', status: 'bloqueado', publication: 'not_attempted', code: 'bloqueio:unanchored', origin: ' origem=https://x.test/a' }))
      .toBe('[workers] fábrica autônoma: art_1 fonte=mock status=bloqueado publicação=not_attempted código=bloqueio:unanchored origem=https://x.test/a');
  });
});

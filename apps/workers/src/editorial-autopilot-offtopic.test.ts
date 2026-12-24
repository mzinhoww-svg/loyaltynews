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

describe('formato e tamanho na linha do item (11/12/2026)', () => {
  it('mostra formato, palavras da matéria e palavras da fonte antes do código', () => {
    expect(line({ articleId: 'art_2', sourceId: 'mock', status: 'aprovado', publication: 'published', formato: 'noticia', palavras: 390, palavrasFonte: 512, fontes: 2, url: 'https://x.test/n' }))
      .toBe('[workers] fábrica autônoma: art_2 fonte=mock status=aprovado publicação=published formato=noticia palavras=390 palavras_fonte=512 fontes=2 url=https://x.test/n');
  });
  it('mostra quantas vezes a revisão devolveu a matéria para corrigir (24/12/2026)', () => {
    expect(line({ articleId: 'art_4', sourceId: 'mock', status: 'aprovado', publication: 'published', correcoes: 2, url: 'https://x.test/n' }))
      .toBe('[workers] fábrica autônoma: art_4 fonte=mock status=aprovado publicação=published correcoes=2 url=https://x.test/n');
  });
  it('mostra quando a redação voltou para retirar número sem fonte (24/12/2026)', () => {
    expect(line({ articleId: 'art_5', sourceId: 'mock', status: 'aprovado', publication: 'published', numeroRetirado: true, url: 'https://x.test/n' }))
      .toBe('[workers] fábrica autônoma: art_5 fonte=mock status=aprovado publicação=published numero_retirado=sim url=https://x.test/n');
  });
  it('sem rascunho, a linha fica como antes', () => {
    expect(line({ articleId: 'art_3', sourceId: 'mock', status: 'bloqueado', publication: 'not_attempted', code: 'bloqueio:unanchored' }))
      .toBe('[workers] fábrica autônoma: art_3 fonte=mock status=bloqueado publicação=not_attempted código=bloqueio:unanchored');
  });
});

import { claimDetail } from './editorial-autopilot';
describe('claimDetail: por que a checagem barrou, só códigos', () => {
  it('conta vereditos e achados do gate, sem texto nem número', () => {
    expect(claimDetail([
      { code: 'unsupported_claim', message: 'veredito fail' }, { code: 'unsupported_claim', message: 'veredito fail' },
      { code: 'unsupported_claim', message: 'veredito inconclusive' }, { code: 'unsupported_metric', message: 'número "25%" não consta na evidência' },
      { code: 'copy_literal', message: '20 palavras consecutivas idênticas' },
    ])).toBe(' achados=[veredito_fail:2;veredito_inconclusive:1;unsupported_metric:1]');
    expect(claimDetail([])).toBe('');
    expect(claimDetail(undefined)).toBe('');
  });
});

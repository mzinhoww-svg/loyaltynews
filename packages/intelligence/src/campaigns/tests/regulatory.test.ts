import { describe, expect, it } from 'vitest';
import { classifyRegulatory, regulatoryItems } from '../regulatory';

const it0 = (sourceId: string, title: string, url = `https://x.gov.br/${encodeURIComponent(title)}`) => ({ sourceId, url, title, publishedAt: '2026-12-07T12:00:00Z', fetchedAt: '2026-12-07T13:00:00Z' });

describe('monitor regulatório', () => {
  it('classifica projeto de lei com número, decisão e norma; só o que é de fidelidade', () => {
    expect(classifyRegulatory('Câmara aprova PL 2.345/25 que proíbe a venda de milhas'.replace('2.345', '2345'))).toMatchObject({ relevant: true, kind: 'projeto_de_lei', bill: 'PL 2345/2025', topics: ['venda_de_milhas'] });
    expect(classifyRegulatory('Procon multa empresa de milhas por cancelamento de pacotes')).toMatchObject({ relevant: true, kind: 'decisao' });
    expect(classifyRegulatory('Banco Central publica resolução sobre programas de pontos de cartão')).toMatchObject({ relevant: true, kind: 'norma' });
    expect(classifyRegulatory('Senado aprova marco das ferrovias').relevant).toBe(false);
  });

  it('só fontes oficiais de regulação; um item por endereço', () => {
    const r = regulatoryItems([
      it0('camara-noticias', 'Projeto de lei fixa validade mínima de milhas em 3 anos'),
      it0('camara-noticias', 'Projeto de lei fixa validade mínima de milhas em 3 anos'),
      it0('passageiro-de-primeira', 'Projeto de lei fixa validade mínima de milhas', 'https://blog.example/pl'),
      it0('cade', 'Cade aprova compra de empresa de fidelidade'),
    ]);
    expect(r.map((x) => [x.sourceId, x.kind])).toEqual([['camara-noticias', 'projeto_de_lei'], ['cade', 'noticia']]);
    expect(r[0]!.topics).toContain('validade');
    expect(r[1]!.topics).toContain('concorrencia');
  });
});

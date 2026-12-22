import { describe, expect, it } from 'vitest';
import { atencaoCampanha, estadoCampanha } from './campanha-estados';

describe('campanhas em português', () => {
  it('traduz o estado e mantém o desconhecido', () => {
    expect(estadoCampanha('reserved')).toBe('Reservada');
    expect(estadoCampanha('novo')).toBe('novo');
  });
  it('ponto de atenção sem data técnica nem código interno', () => {
    const t = atencaoCampanha('Entrega não auditável de 2026-12-08T15:30:46.131Z a 2026-12-08T22:20:44.399Z (dedupe_regrediu); 0 impressões e 0 eventos sem contagem.');
    expect(t).toBe('Contagem de anúncios incompleta de 08/12/2026, 12:30 a 08/12/2026, 19:20 (a contagem reiniciou); 0 impressões e 0 eventos sem contagem.');
  });
  it('posição de anúncio pelo nome, não pelo código', () => {
    expect(atencaoCampanha('HOME_BETWEEN sem limite/dimensões: não reservável.')).toBe('Banner entre seções da home: ainda sem tamanho e quantidade definidos, não dá para vender.');
  });
});

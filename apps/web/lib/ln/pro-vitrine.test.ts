import { describe, expect, it } from 'vitest';
import { MAILTO_EMPRESAS, SEMPRE_ABERTO, SO_NO_PRO, produtosDaVitrine } from './pro-vitrine';

const tudo = { marketData: true, campanhas: true, theLoyal: true };

describe('vitrine LoyaltyNews Pro (/pro)', () => {
  it('um bloco por produto, cada um com 3 a 5 itens e frase do que resolve', () => {
    const ps = produtosDaVitrine(tudo);
    expect(ps.map((p) => p.id)).toEqual(['market_data', 'campanhas', 'newsletter', 'estudos', 'fornecedores', 'empresas']);
    for (const p of ps) {
      expect(p.entrega.length, p.id).toBeGreaterThanOrEqual(3);
      expect(p.entrega.length, p.id).toBeLessThanOrEqual(5);
      expect(p.resolve.length, p.id).toBeGreaterThan(20);
    }
  });

  it('só vira link o que está no ar; o resto aparece como "em breve" sem link quebrado', () => {
    const ps = produtosDaVitrine(tudo);
    const hrefs = ps.flatMap((p) => [p.link?.href, p.linkSecundario?.href]).filter(Boolean);
    expect(hrefs).toEqual(['/indicadores', '/campanhas', '/the-loyal', MAILTO_EMPRESAS]);
    expect(hrefs.join(' ')).not.toMatch(/\/campanhas\/pro|\/pro\/estudos|\/pro\/fornecedores/);
    const desligado = produtosDaVitrine({ marketData: false, campanhas: false, theLoyal: false });
    expect(desligado.filter((p) => p.link).map((p) => p.id)).toEqual(['empresas']);
    expect(desligado.find((p) => p.id === 'market_data')?.estado).toBe('em_breve');
  });

  it('contato de empresas pelo e-mail comercial, com assunto', () => {
    expect(MAILTO_EMPRESAS).toBe('mailto:contato@loyaltynews.com.br?subject=LoyaltyNews%20Pro%20para%20empresas');
  });

  it('repositório público: nenhum preço, valor ou plano nos textos', () => {
    const textos = JSON.stringify([produtosDaVitrine(tudo), SEMPRE_ABERTO, SO_NO_PRO]);
    expect(textos).not.toMatch(/R\$|\breais\b|pre[çc]o|mensal|anual|assinatura paga|plano|desconto|\bIA\b|intelig[êe]ncia artificial/i);
  });
});

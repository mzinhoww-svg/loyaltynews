import { describe, expect, it } from 'vitest';
import { diffRules, rulePageUrls, sentences } from '../rules';

const BASE = [
  'A transferência de pontos do parceiro para o programa segue a paridade de 1 ponto para 1 milha, salvo campanha.',
  'As milhas creditadas têm validade de 24 meses contados a partir da data do crédito na conta do participante.',
  'O participante pode cancelar a assinatura do clube a qualquer momento pelo aplicativo ou pela central.',
  'Menu', 'Entrar',
].join('\n');

describe('detector de mudança de regra', () => {
  it('frases curtas (menu, botão) ficam de fora', () => {
    expect(sentences(BASE)).toHaveLength(3);
  });

  it('primeira leitura vira base, sem mudança; mesma página não muda', () => {
    const a = diffRules(null, BASE);
    expect(a).toMatchObject({ significant: false, added: 0 });
    expect(a.hashes).toHaveLength(3);
    const b = diffRules(a.hashes, `${BASE}\nEntrar agora`);
    expect(b).toMatchObject({ contentHash: a.contentHash, significant: false, added: 0, removed: 0 });
  });

  it('frase trocada: 1 nova + 1 retirada é mudança, com trecho curto e assunto', () => {
    const a = diffRules(null, BASE);
    const novo = BASE.replace('validade de 24 meses', 'validade de 12 meses');
    const b = diffRules(a.hashes, novo);
    expect(b).toMatchObject({ significant: true, added: 1, removed: 1, topics: ['validade'] });
    expect(b.excerpts[0]).toContain('12 meses');
    expect(b.contentHash).not.toBe(a.contentHash);
  });

  it('páginas vigiadas: só endereços de regra, https e no host da fonte', () => {
    expect(rulePageUrls({ host: 'latampass.latam.com', termsUrl: 'https://latampass.latam.com/br/pt/regulamentos-gerais/termos-e-condicoes', listingUrl: 'https://latampass.latam.com/br/pt/regulamentos-gerais' }))
      .toEqual(['https://latampass.latam.com/br/pt/regulamentos-gerais/termos-e-condicoes', 'https://latampass.latam.com/br/pt/regulamentos-gerais']);
    expect(rulePageUrls({ host: 'www.esfera.com.vc', termsUrl: 'https://esfera.zendesk.com/hc/pt-br/categories/1-Regulamentos', listingUrl: 'https://www.esfera.com.vc/' })).toEqual([]);
    expect(rulePageUrls({ host: 'www.livelo.com.br', termsUrl: 'https://www.livelo.com.br/regulamentos', listingUrl: 'https://www.livelo.com.br/juntar-pontos' })).toEqual(['https://www.livelo.com.br/regulamentos']);
  });
});

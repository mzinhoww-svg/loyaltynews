// DP-117: filtro sem modelo para fontes secundárias (10 editorias do portal) e escopo 'fidelidade' das fontes de imprensa autorizadas.
import { describe, expect, it } from 'vitest';
import { isLoyaltyTopic, isPortalTopic, loyaltyTerms } from '../rules/loyalty-topic';
import { isOffTopicSecondary, isPermittedBlogAnchor } from '../rules/blog-anchor';
import type { Evidence } from '../types';

const ev = (sourceId: string, host: string, title: string, text = ''): Evidence => ({
  id: 'e1', sourceId, url: `https://${host}/x`, canonicalUrl: `https://${host}/x`, fetchedAt: '2026-12-06T12:00:00Z', contentSha256: 'a'.repeat(64),
  title, text, publishedAt: null, suspicious: false, suspiciousReasons: [], sourceTier: 'secondary',
});

describe('isLoyaltyTopic', () => {
  it('aceita título com termo de fidelidade ou de finanças ligadas a ela', () => {
    for (const t of ['Livelo dá 100% de bônus na transferência para a Smiles', 'Cartão de crédito sem anuidade com cashback', 'Azul Fidelidade muda regras do clube', 'Sala VIP em Guarulhos reabre', 'Itaú lança cartão black com transferência bonificada']) {
      expect(isLoyaltyTopic({ title: t, text: '' }), t).toBe(true);
    }
  });
  it('recusa finanças gerais e política fora do setor', () => {
    for (const t of ['Ibovespa fecha em alta com dados de inflação', 'Selic: Copom mantém juros em 15%', 'Câmara aprova projeto sobre segurança pública', 'Dólar cai 2 pontos percentuais no mês']) {
      expect(isLoyaltyTopic({ title: t, text: 'O mercado reagiu ao cenário fiscal.' }), t).toBe(false);
    }
  });
  it('sem termo no título, precisa de dois termos diferentes no início do texto', () => {
    expect(isLoyaltyTopic({ title: 'Nubank anuncia novidade', text: 'O banco passa a dar cashback.' })).toBe(false);
    expect(isLoyaltyTopic({ title: 'Nubank anuncia novidade', text: 'O banco passa a dar cashback e a converter em milhas.' })).toBe(true);
  });
  it('"pontos percentuais" não conta como pontos de fidelidade', () => {
    expect(loyaltyTerms('juros sobem 2 pontos percentuais')).toEqual([]);
  });
});

describe('isPortalTopic: as 10 editorias, não só fidelidade', () => {
  it('aceita assuntos de cada editoria', () => {
    for (const t of [
      'Livelo lança campanha de transferência', // programas
      'Milhas: como usar na alta temporada', // pontos
      'Novo cartão de crédito sem anuidade', // bancos
      'Varejista amplia cashback no e-commerce', // varejo
      'Companhia aérea anuncia nova rota para Lisboa', // travel
      'Rede de hotéis abre resort no Nordeste', // travel
      'NPS do setor sobe e CRM ganha espaço', // crm
      'Plataforma de fidelidade capta R$ 50 milhões', // tech
      'Marriott Bonvoy changes elite status rules', // global
      'ANPD multa empresa por violar a LGPD', // regulação
      'Procon notifica empresa por propaganda enganosa', // regulação
    ]) expect(isPortalTopic({ title: t, text: '' }), t).toBe(true);
  });
  it('recusa política, bolsa e economia geral', () => {
    for (const t of ['Ibovespa fecha em alta com dados de inflação', 'Câmara aprova projeto sobre segurança pública', 'Copom mantém a Selic', 'Dólar sobe 2 pontos percentuais']) {
      expect(isPortalTopic({ title: t, text: 'O mercado reagiu ao cenário fiscal.' }), t).toBe(false);
    }
  });
  it('fidelidade é subconjunto: viagem sem fidelidade passa no portal mas não no escopo de imprensa', () => {
    const e = { title: 'Companhia aérea anuncia nova rota para Lisboa', text: '' };
    expect(isPortalTopic(e)).toBe(true);
    expect(isLoyaltyTopic(e)).toBe(false);
  });
});

describe('escopo das fontes autorizadas a ancorar (DP-117)', () => {
  it('InfoMoney e Seu Dinheiro só ancoram em fidelidade', () => {
    expect(isPermittedBlogAnchor(ev('infomoney', 'www.infomoney.com.br', 'Esfera e Livelo disputam clientes com bônus de 120%'))).toBe(true);
    expect(isPermittedBlogAnchor(ev('infomoney', 'www.infomoney.com.br', 'Ibovespa fecha em alta'))).toBe(false);
    expect(isPermittedBlogAnchor(ev('seu-dinheiro', 'www.seudinheiro.com', 'Cartão de crédito: novo programa de pontos do Itaú'))).toBe(true);
    expect(isPermittedBlogAnchor(ev('seu-dinheiro', 'www.seudinheiro.com', 'Petrobras paga dividendos'))).toBe(false);
  });
  it('blogs de milhas ancoram sem filtro de escopo; host errado nunca ancora', () => {
    expect(isPermittedBlogAnchor(ev('pontos-pra-voar', 'pontospravoar.com', 'Promoção relâmpago'))).toBe(true);
    expect(isPermittedBlogAnchor(ev('melhores-cartoes', 'www.melhorescartoes.com.br', 'Novidade do dia'))).toBe(true);
    expect(isPermittedBlogAnchor(ev('infomoney', 'infomoney.example', 'Livelo dá bônus'))).toBe(false);
  });
});

describe('isOffTopicSecondary', () => {
  const base = { id: 'e', url: 'u', canonicalUrl: 'u', fetchedAt: '', contentSha256: '', publishedAt: null, suspicious: false, suspiciousReasons: [], sourceTier: 'secondary' as const };
  const cartao = { title: 'MOCK Banco lança cartão de crédito com cashback', text: 'MOCK' };
  const bancos = { title: 'MOCK Banco amplia uso do Pix para pagamentos', text: 'MOCK' };
  it('DP-124: InfoMoney com pauta de qualquer editoria segue; fora das 10 editorias sai; blog do setor segue', () => {
    expect(isOffTopicSecondary({ ...base, ...bancos, sourceId: 'infomoney' })).toBe(isOffTopicSecondary({ ...base, ...bancos, sourceId: 'melhores-cartoes' }));
    expect(isOffTopicSecondary({ ...base, title: 'MOCK Ibovespa fecha em alta com dólar em queda', text: 'MOCK', sourceId: 'infomoney' })).toBe(true);
    expect(isOffTopicSecondary({ ...base, title: 'MOCK Banco digital lança cartão com benefícios', text: 'MOCK', sourceId: 'infomoney' })).toBe(false);
    expect(isOffTopicSecondary({ ...base, title: 'MOCK Varejista aposta em marketing de relacionamento', text: 'MOCK', sourceId: 'infomoney' })).toBe(false);
    expect(isOffTopicSecondary({ ...base, ...cartao, sourceId: 'infomoney' })).toBe(false);
    expect(isOffTopicSecondary({ ...base, ...bancos, sourceId: 'melhores-cartoes' })).toBe(false);
    expect(isOffTopicSecondary({ ...base, ...bancos, sourceId: 'infomoney', sourceTier: 'primary' })).toBe(false);
    expect(isOffTopicSecondary({ ...base, title: 'MOCK Ibovespa fecha em alta', text: 'MOCK', sourceId: 'mestre-das-milhas' })).toBe(true);
  });
});

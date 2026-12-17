import { describe, expect, it } from 'vitest';
import { notaEditorial2, NOTA_VERSAO_2, type DecisaoRecomendada } from '../rules/nota-editorial-2';
import type { FonteParaNota } from '../rules/nota-editorial';

// Testes de regressão editorial da régua 2.0 (PROMPT MASTER do proprietário, 17/12/2026, item 8.2): a régua só substitui a anterior
// se trata corretamente os exemplos positivos e negativos dados por ele.
const now = new Date('2026-12-17T12:00:00Z');
const corpo = (s: string) => `${s} ${'A empresa detalhou o anúncio em comunicado, com números, prazos e o efeito esperado para os clientes no Brasil. '.repeat(6)}`;
const oficial: FonteParaNota = { id: 'livelo', host: 'www.livelo.com.br', editorias: ['programas'], prioridade: 1 };
const imprensa: FonteParaNota = { id: 'mercado-e-consumo', host: 'mercadoeconsumo.com.br', editorias: ['mercado'], prioridade: 3 };
const avalia = (title: string, texto: string, fonte: FonteParaNota, publishedAt = '2026-12-15T10:00:00Z', findings: string[] = []) =>
  notaEditorial2({ title, text: corpo(texto), url: `https://${fonte.host}/a`, sourceId: fonte.id, publishedAt, findings }, fonte, now);
const PUBLICA: DecisaoRecomendada[] = ['PUBLICAR_IMEDIATAMENTE', 'PUBLICAR_APOS_ATUALIZACAO', 'CONTEUDO_DE_REFERENCIA'];

describe('régua editorial 2.0: exemplos positivos', () => {
  it('mudança relevante em programa de fidelidade: publicar, editoria de programas', () => {
    const n = avalia('Livelo muda regras do programa de fidelidade e lança nova categoria elite para clientes', 'A Livelo anunciou mudanças nas regras de pontos do programa, com 40 milhões de participantes.', oficial);
    expect(n.versao).toBe(NOTA_VERSAO_2);
    expect(n.gates.conexaoLoyalty).toBe(true);
    expect(n.decisao).toBe('PUBLICAR_IMEDIATAMENTE');
    expect(n.prioridade).toBe('P0');
  });
  it('parceria entre programa e carteira digital: recuperável', () => {
    const n = avalia('Smiles fecha parceria com carteira digital para acumular milhas em pagamentos por aproximação', 'A parceria permite acumular milhas a cada pagamento com a carteira digital.', oficial);
    expect(PUBLICA).toContain(n.decisao);
    expect(n.criterios.estrategia.pontos).toBeGreaterThan(0);
    expect(n.criterios.inovacao.pontos).toBeGreaterThan(0);
  });
  it('pesquisa sobre IA na jornada de compra ligada a fidelidade: referência ou publicação, nunca rejeição', () => {
    const n = avalia('Pesquisa mostra que inteligência artificial muda a jornada de compra e a fidelização de clientes', 'A pesquisa ouviu consumidores sobre personalização, programas de fidelidade e recompensas.', imprensa);
    expect(['Pesquisa', 'Estudo']).toContain(n.tipo);
    expect(PUBLICA).toContain(n.decisao);
  });
  it('estudo sobre rentabilidade de programas antigo continua valendo (antiguidade não bloqueia)', () => {
    const n = avalia('Estudo aponta rentabilidade dos programas de fidelidade e a monetização da venda de pontos', 'O estudo calcula a receita com venda de pontos e milhas para parceiros.', imprensa, '2026-06-01T00:00:00Z');
    expect(n.antiga).toBe(true);
    expect(n.atualidade).toBe('histórica (31 a 365 dias)');
    expect(n.decisao).not.toBe('REJEITAR');
    expect(n.criterios.atualidade.pontos).toBeGreaterThanOrEqual(7);
  });
  it('estratégia de fidelização além das milhas: recuperável', () => {
    const n = avalia('Varejista aposta em cashback e benefícios para fidelizar clientes além das milhas', 'A estratégia de fidelização combina cashback, clube de assinatura e recompensas personalizadas.', imprensa);
    expect(n.gates.conexaoLoyalty).toBe(true);
    expect(n.decisao).not.toBe('REJEITAR');
  });
  it('notícia antiga e relevante volta com data original (não é descartada por ter mais de 7 dias)', () => {
    const n = avalia('Livelo lança novo programa de fidelidade com parceria e cashback para 40 milhões de clientes', 'A Livelo lançou o programa com parceria de bancos e cashback em pontos.', oficial, '2026-11-20T00:00:00Z');
    expect(n.antiga).toBe(true);
    expect(n.decisao).toBe('PUBLICAR_IMEDIATAMENTE');
  });
});

describe('régua editorial 2.0: exemplos negativos', () => {
  it('cotação genérica do dólar: rejeitar mesmo com números e empresas', () => {
    const n = avalia('Dólar fecha em alta de 1,2% e Ibovespa recua com ações do Itaú e Bradesco', 'O dólar subiu frente ao real e a bolsa caiu; ações de bancos lideraram as perdas com R$ 2 bilhões.', imprensa);
    expect(n.gates.conexaoLoyalty).toBe(false);
    expect(n.decisao).toBe('REJEITAR');
  });
  it('oscilação de bolsa sem ligação com loyalty: rejeitar', () => {
    const n = avalia('Bolsa de valores oscila com juros futuros e câmbio no radar dos investidores', 'Os investidores acompanham a Selic e a cotação do dólar.', imprensa);
    expect(n.decisao).toBe('REJEITAR');
  });
  it('perfil de executivo sem relevância setorial: rejeitar', () => {
    const n = avalia('Novo CEO assume a presidência da empresa de logística', 'O executivo tem carreira em operações e assume o cargo em janeiro.', imprensa);
    expect(n.decisao).toBe('REJEITAR');
  });
  it('aquisição corporativa sem impacto demonstrável em fidelidade: rejeitar', () => {
    const n = avalia('Grupo conclui aquisição de fábrica de embalagens por R$ 300 milhões', 'A aquisição amplia a capacidade industrial do grupo.', imprensa);
    expect(n.gates.conexaoLoyalty).toBe(false);
    expect(n.decisao).toBe('REJEITAR');
  });
  it('notícia de tecnologia sem aplicação em loyalty: rejeitar', () => {
    const n = avalia('Empresa lança chip de inteligência artificial para data centers na nuvem', 'O chip acelera o treinamento de modelos em servidores.', imprensa);
    expect(n.decisao).toBe('REJEITAR');
    expect(n.criterios.inovacao.pontos).toBeLessThan(10);
  });
  it('oferta vencida não volta como oferta ativa', () => {
    const n = avalia('Livelo oferece até 80% de bônus na transferência de pontos para a Smiles', 'A promoção de transferência bonificada vale até domingo.', oficial, '2026-10-01T00:00:00Z');
    expect(n.tipo).toBe('Oferta');
    expect(n.gates.valida).toBe(false);
    expect(n.decisao).toBe('REJEITAR');
  });
  it('duplicata é rejeitada', () => {
    const n = avalia('Livelo muda regras do programa de fidelidade', 'A Livelo anunciou mudanças nas regras de pontos.', oficial, '2026-12-15T10:00:00Z', ['duplicate']);
    expect(n.decisao).toBe('REJEITAR');
  });
  it('só trecho (via provedor) não publica direto', () => {
    const n = notaEditorial2({ title: 'Livelo muda regras do programa de fidelidade e lança nova categoria', text: 'trecho curto', url: 'https://www.livelo.com.br/a', sourceId: 'livelo', publishedAt: '2026-12-15T10:00:00Z', acesso: 'via-provedor' }, oficial, now);
    expect(n.provisoria).toBe(true);
    expect(n.decisao).not.toBe('PUBLICAR_IMEDIATAMENTE');
  });
});

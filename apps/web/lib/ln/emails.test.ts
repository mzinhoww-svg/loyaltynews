// LN 2027, Fase 3: modelos de e-mail. Contraste de 7:1 nos dois modos, texto escapado, só links https, versão texto sempre,
// descadastro em um clique (link + List-Unsubscribe e List-Unsubscribe-Post) em todo e-mail que não é transacional.
import { describe, expect, it } from 'vitest';
import { CORES, contraste, emailAlerta, emailBoasVindas, emailConfirmacao, emailEdicao, emailLinkMagico } from './emails';

const BASE = 'https://www.loyaltynews.com.br';
const DESC = `${BASE}/api/publico/conta/descadastro?t=abc.def`;

describe('modelos de e-mail', () => {
  it('contraste de ao menos 7:1 entre texto e fundo, nos modos claro e escuro', () => {
    for (const m of [CORES.claro, CORES.escuro]) {
      expect(contraste(m.tinta, m.cartao)).toBeGreaterThanOrEqual(7);
      expect(contraste(m.tinta2, m.cartao)).toBeGreaterThanOrEqual(7);
      expect(contraste(m.acao, m.cartao)).toBeGreaterThanOrEqual(7);
      expect(contraste(m.acaoTexto, m.acao)).toBeGreaterThanOrEqual(7);
      expect(contraste(m.tinta, m.selo)).toBeGreaterThanOrEqual(7);
    }
  });

  it('newsletter e alerta: descadastro em um clique no rodapé e nos cabeçalhos; transacional não tem', () => {
    const ed = emailEdicao({ base: BASE, newsletter: 'the_loyal', assunto: 'Edição', preCabecalho: 'Resumo', data: '17 dez', descadastro: DESC, blocos: [] });
    const al = emailAlerta({ base: BASE, descadastro: DESC, campanhas: [{ titulo: 'Livelo → Smiles', detalhe: 'até 100%', href: '/campanhas/x' }] });
    const co = emailConfirmacao({ base: BASE, newsletter: 'The Loyal', proxima: 'amanhã às 7h', descadastro: DESC });
    for (const e of [ed, al, co]) {
      expect(e.cabecalhos).toEqual({ 'List-Unsubscribe': `<${DESC}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
      expect(e.html).toContain(DESC.replace(/&/g, '&amp;'));
      expect(e.texto).toContain(DESC);
    }
    expect(emailLinkMagico({ base: BASE, link: `${BASE}/conta/entrar/link?t=x` }).cabecalhos).toEqual({});
    expect(emailBoasVindas({ base: BASE, programas: [], newsletters: [] }).cabecalhos).toEqual({});
  });

  it('modo escuro declarado, pré-cabeçalho escondido e versão texto sem HTML', () => {
    const e = emailEdicao({ base: BASE, newsletter: 'the_loyal_pro', assunto: 'Semana', preCabecalho: 'O que mudou', data: '15 dez', descadastro: DESC, blocos: [
      { tipo: 'dado_semana', texto: 'Bônus médio subiu.', fonte: { nome: 'LN Market Data', url: `${BASE}/indicadores` } },
      { tipo: 'patrocinio', anunciante: 'Marca X', texto: 'Oferta.', href: 'https://marca.example/x' },
    ] });
    expect(e.html).toContain('<meta name="color-scheme" content="light dark">');
    expect(e.html).toContain('prefers-color-scheme: dark');
    expect(e.html).toMatch(/display:none[^>]*>O que mudou/);
    expect(e.html).toContain('Patrocinado');
    expect(e.texto).toContain('PATROCINADO · Oferecido por Marca X');
    expect(e.texto).toContain('Fonte: LN Market Data');
    expect(e.texto).not.toMatch(/<[a-z]/i);
  });

  it('texto da base é escapado e link que não é https some', () => {
    const e = emailEdicao({ base: BASE, newsletter: 'the_loyal', assunto: '<b>x</b>', preCabecalho: '', data: 'hoje', descadastro: DESC, blocos: [
      { tipo: 'noticias', itens: [{ titulo: '<script>alert(1)</script>', href: 'javascript:alert(1)' }, { titulo: 'ok', href: 'http://inseguro.example' }] },
      { tipo: 'texto_livre', texto: '<img src=x onerror=1>' },
    ] });
    expect(e.html).not.toContain('<script>');
    expect(e.html).not.toContain('<img src=x');
    expect(e.html).not.toContain('javascript:');
    expect(e.html).not.toContain('http://inseguro');
    expect(e.html).toContain('&lt;script&gt;');
  });
});

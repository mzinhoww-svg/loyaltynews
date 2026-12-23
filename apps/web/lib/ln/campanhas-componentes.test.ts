// LN-2.10: medidor de previsão e textos do item de campanha (renderizados no servidor, como no portal).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HistoricoCampanhas, ItemCampanha, ListaCampanhas, PrevisaoCampanha, textoPrazo } from '../../app/(portal)/campanhas/_components/Campanhas';
import type { CampanhaPublica, PrevisaoPublica } from './campanhas';

const prev = (x: Partial<PrevisaoPublica> = {}): PrevisaoPublica => ({
  existe: true, atrasada: false, janela: { inicio: '2027-01-10', fim: '2027-01-20' }, n: 6, desde: '2025-03-02', ultima: '2026-11-01',
  diasDesdeUltima: 45, mediana: 60, medidor: 0.75, faixa: 'media', versao: 'previsao-v2', ...x,
});

const camp = (x: Partial<CampanhaPublica> = {}): CampanhaPublica => ({
  slug: 'livelo-smiles-transferencia-2026-12-16', chave: 'transfer_bonus|livelo|smiles', tipo: 'transfer_bonus', tipoRotulo: 'Bônus de transferência',
  titulo: 'Livelo para Smiles com até 80% de bônus', origem: { id: 'livelo', nome: 'Livelo', slug: null }, destino: { id: 'smiles', nome: 'Smiles', slug: null },
  bonus: 80, todosOsParceiros: false, relampago: false, inicio: '2026-12-16T03:00:00.000Z', fim: '2026-12-18T02:59:00.000Z', status: 'ativa', prazoDias: 2,
  fonte: { url: 'https://exemplo.invalid/fonte', confirmadaPeloPrograma: true }, verificadaEm: null, vistaEm: '2026-12-16T10:00:00.000Z',
  condicoes: null, comoParticipar: null, segmentos: [], patrocinador: null, ...x,
});

describe('PrevisaoCampanha', () => {
  it('não renderiza sem previsão (menos de 3 ocorrências ou campanha no ar)', () => {
    expect(renderToStaticMarkup(createElement(PrevisaoCampanha, { p: prev({ existe: false, janela: null, n: 2 }) }))).toBe('');
  });
  it('mostra janela, selo Estimativa, base do cálculo e a faixa, nunca um número de chance', () => {
    const html = renderToStaticMarkup(createElement(PrevisaoCampanha, { p: prev() }));
    expect(html).toContain('Próxima janela provável');
    expect(html).toContain('10 a 20 de jan');
    expect(html).toContain('Estimativa');
    expect(html).toContain('Baseado em 6 campanhas desde março de 2025');
    expect(html).toContain('próximos 30 dias: média');
    expect(html.replace(/<[^>]+>/g, ' ')).not.toMatch(/\d+ ?%/);
  });
  it('avisa o atraso quando a janela passou', () => {
    const html = renderToStaticMarkup(createElement(PrevisaoCampanha, { p: prev({ atrasada: true }) }));
    expect(html).toContain('Atrasada em relação ao padrão (última em 1 de novembro)');
    expect(html).not.toContain('Próxima janela provável');
  });
  it('versão compacta sem o medidor', () => {
    const html = renderToStaticMarkup(createElement(PrevisaoCampanha, { p: prev(), compacto: true }));
    expect(html).not.toContain('role="meter"');
    expect(html).toContain('Estimativa');
  });
});

describe('item de campanha', () => {
  it('prazo em palavras', () => {
    expect(textoPrazo(camp())).toBe('termina em 2 dias');
    expect(textoPrazo(camp({ prazoDias: 0 }))).toBe('termina hoje');
    expect(textoPrazo(camp({ prazoDias: 1 }))).toBe('termina amanhã');
    expect(textoPrazo(camp({ fim: null, prazoDias: null }))).toBe('sem data de fim informada');
    expect(textoPrazo(camp({ status: 'proxima', prazoDias: 3 }))).toBe('começa em 3 dias');
    expect(textoPrazo(camp({ status: 'encerrada', prazoDias: null }))).toBe('encerrada em 17 dez');
  });
  it('status com texto, bônus, link da campanha e selo de patrocínio só quando aprovado', () => {
    const html = renderToStaticMarkup(createElement(ItemCampanha, { c: camp() }));
    expect(html).toContain('href="/campanhas/livelo-smiles-transferencia-2026-12-16"');
    expect(html).toContain('Ativa');
    expect(html).toContain('até 80%');
    expect(html).not.toContain('Patrocinado');
    expect(renderToStaticMarkup(createElement(ItemCampanha, { c: camp({ patrocinador: { nome: 'X', slug: 'x' } }) }))).toContain('Patrocinado');
    expect(renderToStaticMarkup(createElement(ItemCampanha, { c: camp({ status: 'proxima', prazoDias: 2 }) }))).toContain('Prevista');
  });
});

describe('histórico e lista mista', () => {
  const varias = (n: number) => Array.from({ length: n }, (_, i) => camp({ slug: `c-${i}`, status: 'encerrada', prazoDias: null }));
  const historico = (campanhas: CampanhaPublica[]) => renderToStaticMarkup(createElement(HistoricoCampanhas, { campanhas }));
  it.each([[0, null], [6, null], [7, 'Ver mais 1 campanha<'], [8, 'Ver mais 2 campanhas<']] as const)('%i campanhas', (n, resumo) => {
    const html = historico(varias(n));
    expect(html.match(/<article/g)?.length ?? 0).toBe(n);
    if (resumo) {
      expect(html).toContain(resumo);
      expect(html.split('<details')[0]!.match(/<article/g)).toHaveLength(6);
    } else expect(html).not.toContain('<details');
  });
  it('encerrada sem data de fim diz que encerrou, fora do selo de estado', () => {
    const html = historico([camp({ status: 'encerrada', fim: null, prazoDias: null })]);
    expect(html).toContain('<span class="lnc-card__prazo">Encerrada, sem data de fim informada</span>');
    expect(html).not.toContain('lnk-status');
    expect(historico(varias(1))).not.toContain('sem data de fim');
  });
  it('a lista só leva is-mista quando pedido', () => {
    expect(renderToStaticMarkup(createElement(ListaCampanhas, { campanhas: varias(1), mista: true }))).toContain('class="lnk-lista-camp lnc-lista is-mista"');
    expect(renderToStaticMarkup(createElement(ListaCampanhas, { campanhas: varias(1) }))).toContain('class="lnk-lista-camp lnc-lista"');
  });
});

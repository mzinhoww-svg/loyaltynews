// Padrão das cinco seções de dados (23/12/2026): gráfico de colunas que filtra, controles e linha do tempo das campanhas.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Colunas, Controles } from '../../app/(portal)/_components/secao/Secao';
import { eixoDe, Tempo } from '../../app/(portal)/campanhas/_components/Campanhas';

describe('Colunas', () => {
  const html = renderToStaticMarkup(createElement(Colunas, {
    rotulo: 'Eventos por mês', unidade: ['evento', 'eventos'], parteNome: ['contra-ataque', 'contra-ataques'],
    itens: [
      { id: '1', rotulo: 'jan', nome: 'janeiro de 2027', valor: 4, parte: 1, href: '/agenda?mes=2027-01' },
      { id: '2', rotulo: 'fev', nome: 'fevereiro de 2027', valor: 0, href: '/agenda?mes=2027-02' },
      { id: '3', rotulo: 'mar', nome: 'março de 2027', valor: 1, href: '/agenda', ativa: true },
    ],
  }));
  it('coluna com valor é link, vazia não; a escala vai do zero ao maior valor', () => {
    expect(html).toContain('href="/agenda?mes=2027-01"');
    expect(html).not.toContain('mes=2027-02');
    expect(html).toContain('height:100%');
    expect(html).toContain('height:25%');
  });
  it('leitor de tela ouve o mês, o total e a parte; a coluna aberta é marcada', () => {
    expect(html).toContain('janeiro de 2027: 4 eventos, 1 contra-ataque');
    expect(html).toContain('março de 2027: 1 evento<');
    expect(html).toContain('aria-current="true"');
  });
});

describe('Controles', () => {
  it('é um formulário GET que mantém na URL o que está fora dele', () => {
    const html = renderToStaticMarkup(createElement(Controles, { acao: '/campanhas', ocultos: { aba: 'historico', mes: null }, campos: null, ativos: 2, resultado: '7 campanhas', limpar: '/campanhas' }));
    expect(html).toContain('method="get"');
    expect(html).toContain('name="aba" value="historico"');
    expect(html).not.toContain('name="mes"');
    expect(html).toContain('Filtros (2)');
    expect(html).toContain('Limpar filtros');
  });
});

describe('Tempo', () => {
  const eixo = eixoDe('2026-12-23');
  const barra = (inicio: string, fim: string | null) => {
    const html = renderToStaticMarkup(createElement(Tempo, { c: { inicio, fim }, eixo }));
    const n = (k: string) => Number(html.match(new RegExp(`${k}:([\\d.]+)%`))![1]);
    return { html, a: n('left'), b: n('left') + n('width') };
  };
  const hoje = (100 * (eixo.hoje - eixo.de)) / (eixo.ate - eixo.de);
  it('campanha que termina hoje cobre o dia inteiro, seja qual for a hora registrada', () => {
    expect(barra('2026-12-22T03:00:00Z', '2026-12-23T03:00:00Z').b).toBeGreaterThan(hoje);
    expect(barra('2026-12-22T03:00:00Z', '2026-12-22T15:00:00Z').b).toBeLessThan(hoje);
  });
  it('sem fim informado a barra é aberta; fora da janela, cortada', () => {
    expect(barra('2026-12-22T03:00:00Z', null).html).toContain('is-aberta');
    const longa = barra('2026-01-01T03:00:00Z', '2027-06-01T03:00:00Z');
    expect([longa.a, longa.b]).toEqual([0, 100]);
    expect(longa.html).toContain('vem-antes vai-depois');
  });
});

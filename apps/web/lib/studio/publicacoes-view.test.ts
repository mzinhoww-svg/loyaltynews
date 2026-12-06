import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ROTULO_ORIGEM, dataHora, estadoDoFiltro, linhaDoTempo, linkSeguro, origemDoFiltro, paginaDoFiltro, podeDespublicar, resumoDaPagina, type PublicacaoLinha,
} from './publicacoes-view';
import { findModule } from './modules';

const linha = (over: Partial<PublicacaoLinha>): PublicacaoLinha => ({
  id: 'a', slug: 'a', titulo: 'A', editoria: 'pontos', status: 'publicado', versao: 1, publicadoEm: '2026-11-21T10:00:00.000Z', fonte: null, linkCanonico: '/noticia/a', origem: 'manual', ...over,
});

describe('publicações: filtros e rótulos', () => {
  it('filtros só aceitam valores conhecidos', () => {
    expect(estadoDoFiltro('despublicado')).toBe('despublicado');
    expect(estadoDoFiltro('rascunho')).toBeUndefined();
    expect(estadoDoFiltro(undefined)).toBeUndefined();
    expect(origemDoFiltro('fabrica')).toBe('fabrica');
    expect(origemDoFiltro('modelo')).toBeUndefined();
    expect(paginaDoFiltro('3')).toBe(3);
    for (const ruim of ['0', '-1', '1.5', 'x', undefined, '99999']) expect(paginaDoFiltro(ruim)).toBe(1);
  });
  it('origem aparece como "Fábrica" ou "Manual", sem nome de modelo ou provedor', () => {
    expect(ROTULO_ORIGEM).toEqual({ fabrica: 'Fábrica', manual: 'Manual' });
  });
  it('só publicada ou corrigida pode ser despublicada', () => {
    expect(podeDespublicar('publicado')).toBe(true);
    expect(podeDespublicar('corrigido')).toBe(true);
    expect(podeDespublicar('despublicado')).toBe(false);
  });
  it('data e hora em São Paulo; vazio vira travessão', () => {
    expect(dataHora('2026-11-21T10:00:00.000Z')).toBe('2026-11-21 07:00');
    expect(dataHora(null)).toBe('—');
    expect(dataHora('lixo')).toBe('—');
  });
  it('link canônico: só http(s) ou /noticia/; javascript: e afins não viram link', () => {
    expect(linkSeguro('https://www.loyaltynews.com.br/noticia/a')).toBe('https://www.loyaltynews.com.br/noticia/a');
    expect(linkSeguro('/noticia/a-b')).toBe('/noticia/a-b');
    expect(linkSeguro('javascript:alert(1)')).toBeNull();
    expect(linkSeguro('/studio/x')).toBeNull();
  });
  it('resumo da página conta Fábrica, manuais e despublicadas', () => {
    expect(resumoDaPagina([linha({ origem: 'fabrica' }), linha({ origem: 'fabrica', status: 'despublicado' }), linha({})])).toEqual({ total: 3, fabrica: 2, manual: 1, despublicadas: 1 });
  });
});

describe('publicações: linha do tempo do histórico', () => {
  it('junta recibos, transições e casos em ordem; despublicação mostra o motivo', () => {
    const ev = linhaDoTempo({
      recibos: [{ id: 'r1', versao: 1, emitidoEm: '2026-11-20T07:00:00.000Z', aprovador: 'Fábrica', checagens: [{ tipo: 'fatos', resultado: 'aprovado' }] }],
      transicoes: [
        { id: 't2', de: 'publicado', para: 'despublicado', at: '2026-11-22T09:00:00.000Z', nota: 'Número errado.', ator: 'Chefe' },
        { id: 't1', de: 'aprovado', para: 'publicado', at: '2026-11-20T08:00:00.000Z', nota: null, ator: 'Fábrica' },
      ],
      correcoes: [{ id: 'c1', kind: 'erratum', state: 'notice_published', receivedAt: '2026-11-21T12:00:00.000Z', aceita: true, avisoPublicadoEm: '2026-11-21T15:00:00.000Z' }],
    });
    expect(ev.map((e) => e.tipo)).toEqual(['recibo', 'transicao', 'correcao', 'transicao']);
    expect(ev[0]).toMatchObject({ titulo: 'Recibo da versão 1', detalhe: 'emitido por Fábrica; checagens: fatos aprovado' });
    expect(ev[1]).toMatchObject({ titulo: 'Aprovado → Publicado', detalhe: 'por Fábrica' });
    expect(ev[1]).not.toHaveProperty('nota');
    expect(ev[2]).toMatchObject({ titulo: 'Errata (aviso publicado)', detalhe: 'aceito; aviso publicado em 2026-11-21 12:00' });
    expect(ev[3]).toMatchObject({ titulo: 'Despublicação', detalhe: 'por Chefe', nota: 'Número errado.' });
  });
  it('mesmo instante: caso, recibo, transição; histórico vazio é lista vazia', () => {
    const t = '2026-11-20T08:00:00.000Z';
    const ev = linhaDoTempo({
      recibos: [{ id: 'r', versao: 2, emitidoEm: t, aprovador: 'X', checagens: [] }],
      transicoes: [{ id: 't', de: 'aprovado', para: 'corrigido', at: t, nota: null, ator: 'X' }],
      correcoes: [{ id: 'c', kind: 'right_of_reply', state: 'received', receivedAt: t, aceita: null, avisoPublicadoEm: null }],
    });
    expect(ev.map((e) => e.tipo)).toEqual(['correcao', 'recibo', 'transicao']);
    expect(ev[0]!.detalhe).toBe('sem decisão');
    expect(ev[1]!.detalhe).toBe('emitido por X');
    expect(linhaDoTempo({ recibos: [], transicoes: [], correcoes: [] })).toEqual([]);
  });
});

describe('módulo e telas', () => {
  it('Publicações deixou de ser estado vazio e mantém os papéis editoriais', () => {
    const m = findModule('publicacoes')!;
    expect(m.implementado).toBe(true);
    expect(m.roles).toEqual(['admin', 'editor_chefe', 'editor', 'revisor']);
  });
  it('as telas do módulo e da retirada não citam modelo, provedor nem IA', () => {
    const base = join(__dirname, '../../app/studio/(protegido)');
    const arquivos = ['publicacoes/page.tsx', 'publicacoes/[id]/page.tsx', 'publicacoes/actions.ts', 'fontes/retirada/page.tsx', 'fontes/retirada/actions.ts'];
    const proibido = /\b(IA|AI|LLM|GPT|OpenAI|OpenRouter|Anthropic|Claude|DeepSeek|Gemini|modelo de linguagem|intelig[eê]ncia artificial)\b/i;
    for (const f of arquivos) expect(readFileSync(join(base, f), 'utf8'), f).not.toMatch(proibido);
    expect(readFileSync(join(__dirname, 'publicacoes-view.ts'), 'utf8')).not.toMatch(proibido);
    expect(readFileSync(join(__dirname, 'retirada-view.ts'), 'utf8')).not.toMatch(proibido);
  });
});

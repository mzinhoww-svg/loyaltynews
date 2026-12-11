import { describe, expect, it } from 'vitest';
import type { Evidence } from '../types';
import { draftMaxTokens, escolherFormato, FORMATOS, formatoParaEntrada, metaDePalavras } from './formato';
import { readingTimeMinutes } from '@ln/contracts';

const ev = (id: string, sourceId: string, words: number): Evidence => ({
  id, sourceId, url: `https://${sourceId}.example/${id}`, canonicalUrl: `https://${sourceId}.example/${id}`, fetchedAt: '2026-12-11T00:00:00Z',
  contentSha256: id, title: `t ${id}`, text: Array.from({ length: words }, (_, i) => `p${i}`).join(' '), publishedAt: null, suspicious: false, suspiciousReasons: [],
});

describe('formato da matéria pelo material disponível (pedido de 11/12: todas tinham 2 min)', () => {
  it('pouca evidência vira nota; uma fonte média vira notícia', () => {
    expect(escolherFormato([ev('a', 's1', 200)]).nome).toBe('nota');
    expect(escolherFormato([ev('a', 's1', 600)]).nome).toBe('noticia');
  });
  it('evidência longa ou duas fontes com material vira explicativa', () => {
    expect(escolherFormato([ev('a', 's1', 1300)]).nome).toBe('explicativa');
    expect(escolherFormato([ev('a', 's1', 600), ev('b', 's2', 600)]).nome).toBe('explicativa');
  });
  it('três evidências de mais de uma fonte com muito material viram especial; uma fonte só não', () => {
    expect(escolherFormato([ev('a', 's1', 1000), ev('b', 's2', 1000), ev('c', 's3', 900)]).nome).toBe('especial');
    expect(escolherFormato([ev('a', 's1', 1000), ev('b', 's1', 1000), ev('c', 's1', 900)]).nome).toBe('explicativa');
  });
  it('um texto enorme sozinho não vira especial', () => {
    expect(escolherFormato([ev('a', 's1', 20000)]).nome).toBe('explicativa');
  });
  it('as metas dão tempos de leitura diferentes (1 a 2, 2 a 3, 4 a 6 e 8 a 11 min)', () => {
    const min = (n: number) => readingTimeMinutes(Array.from({ length: n }, () => 'x').join(' '));
    expect(FORMATOS.nota.palavras.map(min)).toEqual([1, 2]);
    expect(FORMATOS.noticia.palavras.map(min)).toEqual([2, 3]);
    expect(FORMATOS.explicativa.palavras.map(min)).toEqual([4, 6]);
    expect(FORMATOS.especial.palavras.map(min)).toEqual([8, 11]);
  });
  it('entrada da redação e teto de saída pelo formato', () => {
    expect(formatoParaEntrada(FORMATOS.especial)).toMatchObject({ nome: 'especial', palavras: [1600, 2200], intertitulosMinimos: 4 });
    expect(draftMaxTokens({ formato: { nome: 'especial' } }, 3500)).toBe(11000);
    expect(draftMaxTokens({ formato: { nome: 'nota' } }, 3500)).toBe(3500);
    expect(draftMaxTokens({}, 3500)).toBe(3500);
    expect(draftMaxTokens({ formato: { nome: 'outro' } }, 3500)).toBe(3500);
  });
  it('a meta não pede mais palavras do que o material soma (sem enchimento)', () => {
    expect(metaDePalavras(FORMATOS.noticia, [ev('a', 's1', 400)])).toEqual([350, 400]);
    expect(metaDePalavras(FORMATOS.noticia, [ev('a', 's1', 900)])).toEqual([350, 600]);
    expect(metaDePalavras(FORMATOS.nota, [ev('a', 's1', 200)])).toEqual([180, 200]);
    expect(metaDePalavras(FORMATOS.explicativa, [ev('a', 's1', 600), ev('b', 's2', 550)])).toEqual([800, 1150]);
    expect(formatoParaEntrada(FORMATOS.noticia, [ev('a', 's1', 420)]).palavras).toEqual([350, 420]);
  });
});

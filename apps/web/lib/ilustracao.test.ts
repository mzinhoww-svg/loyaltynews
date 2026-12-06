import { EDITORIAS } from '@ln/contracts';
import { describe, expect, it } from 'vitest';
import { ILUSTRACAO_PADRAO_LIGADA, ILUSTRACAO_POR_EDITORIA, ilustracaoPadraoDaEditoria, imagemDoCard, TIPOS_COM_ILUSTRACAO } from '../app/(portal)/_lib/ilustracao';
import type { Article, ContentType } from '../app/(portal)/_lib/types';

/** F-04: ilustração conceitual padrão só de exibição, só para matéria sem imagem (parecer da Editorial). */
function artigo(p: Partial<Article> = {}): Article {
  return {
    slug: 'a', title: 'T', summary: 'S', editoriaSlug: 'travel', contentType: 'noticia', authorLabel: 'Redação Loyalty News',
    publishedAt: '2026-11-20T10:00:00-03:00', readingMinutes: 3, body: [], sources: [], corrections: [], tags: [], ...p,
  } as Article;
}

describe('imagemDoCard (cena padrão desligada em 06/12/2026)', () => {
  it('sem imagem publicada, o card fica sem imagem (placa da marca), em qualquer tipo e editoria', () => {
    expect(ILUSTRACAO_PADRAO_LIGADA).toBe(false);
    for (const t of ['noticia', 'flash', 'estudo', 'analise'] as ContentType[]) {
      for (const e of EDITORIAS) expect(imagemDoCard(artigo({ contentType: t, editoriaSlug: e.slug }))).toBeUndefined();
    }
  });
  it('a imagem publicada continua vencendo', () => {
    const foto = { src: '/api/publico/midia/foto-1', alt: 'x', credit: 'Fotógrafo', label: null };
    expect(imagemDoCard(artigo({ image: foto }))).toBe(foto);
  });
});

describe('ilustracaoPadraoDaEditoria (F-04, guardada para religar)', () => {
  it('as 10 editorias têm ilustração e só as 3 do Brandkit são usadas', () => {
    expect(EDITORIAS.every((e) => ILUSTRACAO_POR_EDITORIA[e.slug])).toBe(true);
    expect(new Set(Object.values(ILUSTRACAO_POR_EDITORIA))).toEqual(new Set(['viagem', 'varejo', 'pagamentos']));
  });

  it('sem imagem publicada, notícia/flash/estudo ganham a ilustração da editoria com rótulo, crédito e alt sem citar IA', () => {
    for (const t of ['noticia', 'flash', 'estudo'] as ContentType[]) {
      const img = ilustracaoPadraoDaEditoria(artigo({ contentType: t, editoriaSlug: 'bancos' }));
      expect(img).toMatchObject({ src: '/ilustracoes/pagamentos.svg', label: 'Ilustração conceitual', credit: 'Loyalty News' });
      expect(img?.alt).toMatch(/^Ilustração conceitual de /);
      expect(img?.alt).not.toMatch(/\bIA\b|modelo|prompt|gerad/i);
    }
  });

  it('análise, entrevista, opinião, patrocinado e cobertura de evento ficam só texto', () => {
    for (const t of ['analise', 'entrevista', 'opiniao', 'patrocinado', 'cobertura_evento'] as ContentType[]) {
      expect(TIPOS_COM_ILUSTRACAO).not.toContain(t);
      expect(ilustracaoPadraoDaEditoria(artigo({ contentType: t }))).toBeUndefined();
    }
  });

  it('matéria com correção fica sem a ilustração padrão', () => {
    expect(ilustracaoPadraoDaEditoria(artigo({ corrections: [{ at: '2026-11-20T16:00:00-03:00', text: 'x' }] }))).toBeUndefined();
  });

  it('editoria desconhecida não inventa ilustração', () => {
    expect(ilustracaoPadraoDaEditoria(artigo({ editoriaSlug: 'inexistente' }))).toBeUndefined();
  });
});

import { ILLUSTRATION_LABEL, ILLUSTRATION_LABEL_AI } from '@ln/contracts';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Article, ContentType } from '../app/(portal)/_lib/types';

/**
 * Rotulagem de conteúdo produzido com IA (flag `rotulagemIa`). Os dois estados: desligada, nada muda (nenhuma menção a IA);
 * ligada, selo na matéria e nos cards do que a fábrica produz, ilustração gerada com "gerada por IA" e seção na política editorial.
 */
const flag = vi.hoisted(() => ({ rotulagemIa: false }));
vi.mock('./runtime-flags', async (orig) => {
  const real = await orig<typeof import('./runtime-flags')>();
  return { ...real, runtimeFlags: () => ({ ...real.runtimeFlags(), rotulagemIa: flag.rotulagemIa }) };
});

const { materiaProduzidaComIa, rotuloDaImagem, rotulagemIaAtiva, ROTULO_IA_CARD, ROTULO_IA_MATERIA, POLITICA_IA_HREF, TIPOS_PRODUZIDOS_COM_IA } = await import('../app/(portal)/_lib/rotulagem-ia');
const { ArticleCard, IaTag } = await import('../app/(portal)/_components/ui');
const { imagemDoCard } = await import('../app/(portal)/_lib/ilustracao');
const { mapImage, mapListItem } = await import('../app/(portal)/_lib/api-source');
const { INFO_DOCS, politicaEditorial, SECAO_IA } = await import('../app/(portal)/_lib/institutional');
const { default: PoliticaEditorialPage } = await import('../app/(portal)/politica-editorial/page');

const MENCAO_IA = /(?<![\p{L}])IA(?![\p{L}])|intelig[êe]ncia artificial|gerad[ao] por IA|checagem autom/iu;

function artigo(p: Partial<Article> = {}): Article {
  return {
    slug: 'a', title: 'Título de teste', summary: 'Resumo', editoriaSlug: 'bancos', contentType: 'noticia', authorLabel: 'Redação Loyalty News',
    publishedAt: '2026-11-20T10:00:00-03:00', readingMinutes: 3, body: [], sources: [], corrections: [], tags: [], ...p,
  } as Article;
}
const html = (el: ReactElement) => renderToStaticMarkup(el);
const ilustracaoGerada = { src: '/api/publico/midia/ilu-1', alt: 'Ilustração conceitual: cena abstrata', credit: 'Loyalty News', label: ILLUSTRATION_LABEL, aiGenerated: true };

afterEach(() => {
  flag.rotulagemIa = false;
});

describe('sinal de autoria por IA (tipo + patrocínio)', () => {
  it('só notícia e análise, os tipos que a fábrica impõe; patrocinado nunca', () => {
    expect(TIPOS_PRODUZIDOS_COM_IA).toEqual(['noticia', 'analise']);
    for (const t of ['noticia', 'analise'] as ContentType[]) expect(materiaProduzidaComIa(artigo({ contentType: t }), true), t).toBe(true);
    for (const t of ['flash', 'entrevista', 'opiniao', 'estudo', 'patrocinado', 'cobertura_evento'] as ContentType[]) {
      expect(materiaProduzidaComIa(artigo({ contentType: t }), true), t).toBe(false);
    }
    expect(materiaProduzidaComIa(artigo({ sponsored: true }), true)).toBe(false);
  });

  it('flag desligada: nenhuma matéria leva selo', () => {
    for (const t of TIPOS_PRODUZIDOS_COM_IA) expect(materiaProduzidaComIa(artigo({ contentType: t }), false)).toBe(false);
  });

  it('a flag é lida em execução pelo resolvedor (runtimeFlags)', () => {
    expect(rotulagemIaAtiva()).toBe(false);
    flag.rotulagemIa = true;
    expect(rotulagemIaAtiva()).toBe(true);
  });
});

describe('rótulo da imagem', () => {
  it('ilustração gerada: "Ilustração conceitual" desligada, "Ilustração conceitual gerada por IA" ligada', () => {
    expect(rotuloDaImagem(ilustracaoGerada, false)).toBe(ILLUSTRATION_LABEL);
    expect(rotuloDaImagem(ilustracaoGerada, true)).toBe(ILLUSTRATION_LABEL_AI);
  });

  it('a ilustração padrão da vitrine (arte do Brandkit, F-04) não é gerada por IA: segue "Ilustração conceitual" mesmo ligada', () => {
    const padrao = imagemDoCard(artigo());
    expect(padrao?.src).toBe('/ilustracoes/pagamentos.svg');
    expect(padrao?.aiGenerated).toBeUndefined();
    expect(rotuloDaImagem(padrao, true)).toBe(ILLUSTRATION_LABEL);
  });

  it('foto de terceiro não ganha rótulo', () => {
    expect(rotuloDaImagem({ label: null }, true)).toBeNull();
    expect(rotuloDaImagem(undefined, true)).toBeUndefined();
  });

  it('a fonte api marca a ilustração gerada pela origem (matéria) ou pelo rótulo do Backend (listagem)', () => {
    expect(mapImage({ url: '/u', origem: 'ilustracao_gerada', credito: 'Loyalty News', textoAlternativo: 'x' })!.aiGenerated).toBe(true);
    expect(mapImage({ url: '/u', origem: 'fonte_terceiro', credito: 'X', textoAlternativo: 'x', link: 'https://f.example' })!.aiGenerated).toBeUndefined();
    expect(mapImage({ url: '/u', credito: 'Loyalty News', textoAlternativo: 'x', rotulo: ILLUSTRATION_LABEL })!.aiGenerated).toBe(true);
    expect(mapImage({ url: '/u', credito: 'X', textoAlternativo: 'x', rotulo: null })!.aiGenerated).toBeUndefined();
  });
});

describe('card', () => {
  const item = mapListItem({
    slug: 'm1', titulo: 'Matéria com ilustração', resumo: 'R', editoria: 'bancos', assinatura: 'Redação Loyalty News', publicadoEm: '2026-11-20T10:00:00-03:00',
    tipoConteudo: 'noticia', imagem: { url: '/api/publico/midia/ilu-1', textoAlternativo: 'Ilustração conceitual: cena', credito: 'Loyalty News', rotulo: ILLUSTRATION_LABEL },
  });

  it('desligada: o card é o de antes, sem invólucro, sem selo e sem menção a IA', () => {
    const out = html(ArticleCard({ article: item }));
    expect(out.startsWith('<article class="ln-card')).toBe(true);
    expect(out).toContain(`<span class="ln-card__imglabel">${ILLUSTRATION_LABEL}</span>`);
    expect(out).not.toContain('data-testid="ia-tag"');
    expect(out.replace(/<[^>]+>/g, ' ')).not.toMatch(MENCAO_IA);
  });

  it('ligada: selo curto fora do <article> (fora da área clicável) e ilustração "gerada por IA"', () => {
    flag.rotulagemIa = true;
    const out = html(ArticleCard({ article: item }));
    expect(out.startsWith('<div class="pt-card-ia"><article class="ln-card')).toBe(true);
    expect(out).toContain(`</article><p class="pt-ia-tag pt-ia-tag--card" data-testid="ia-tag">`);
    expect(out).toContain(ROTULO_IA_CARD);
    expect(out).toContain(`<span class="ln-card__imglabel">${ILLUSTRATION_LABEL_AI}</span>`);
    // ícone decorativo escondido do leitor de tela
    expect(out).toMatch(/<svg class="pt-ia-tag__icon"[^>]*aria-hidden="true"/);
  });

  it('ligada: entrevista, opinião e patrocinado seguem sem selo', () => {
    flag.rotulagemIa = true;
    for (const p of [{ contentType: 'entrevista' as const }, { contentType: 'opiniao' as const }, { contentType: 'patrocinado' as const, sponsored: true }]) {
      expect(html(ArticleCard({ article: artigo(p) }))).not.toContain('data-testid="ia-tag"');
    }
  });
});

describe('selo da matéria', () => {
  it('frase completa, com link para a seção de IA da política editorial e complemento para leitor de tela', () => {
    const out = html(IaTag({ variant: 'materia' }));
    expect(out).toContain('data-testid="ia-label"');
    expect(out).toContain(`href="${POLITICA_IA_HREF}"`);
    expect(POLITICA_IA_HREF).toBe('/politica-editorial#ia');
    expect(out).toContain(ROTULO_IA_MATERIA);
    expect(ROTULO_IA_MATERIA).toBe('Conteúdo produzido com IA e checagem automática · Loyalty News');
    expect(out).toContain('<span class="ln-sr-only">: veja como produzimos na política editorial</span>');
  });
});

describe('política editorial', () => {
  it('desligada: o mesmo documento de antes, sem seção de IA', () => {
    expect(politicaEditorial(false)).toBe(INFO_DOCS['politica-editorial']);
    const out = html(PoliticaEditorialPage());
    expect(out).not.toContain('id="ia"');
    expect(out.replace(/<[^>]+>/g, ' ').replace(/LoyaltyTech (e|&amp;) IA/g, '')).not.toMatch(MENCAO_IA);
  });

  it('ligada: seção "Uso de inteligência artificial" com âncora #ia, logo depois de Autoria', () => {
    flag.rotulagemIa = true;
    const d = politicaEditorial(true);
    const titulos = d.sections.map((s) => s.heading);
    expect(titulos.indexOf('Uso de inteligência artificial')).toBe(titulos.indexOf('Autoria') + 1);
    expect(d.sections.length).toBe(INFO_DOCS['politica-editorial']!.sections.length + 1);
    const out = html(PoliticaEditorialPage());
    expect(out).toContain('<section id="ia"');
    expect(out).toContain('<h2>Uso de inteligência artificial</h2>');
  });

  it('o texto só afirma o que o código aplica: geração autônoma, checagem por provedor distinto, regras determinísticas e canal de correção', () => {
    const t = JSON.stringify(SECAO_IA);
    expect(t).toMatch(/publicadas de forma autônoma/);
    expect(t).toMatch(/provedor diferente do que redigiu/); // factory/publish.ts: fc.provider !== draft.modelProvider
    expect(t).toMatch(/literalmente na fonte citada, com o autor da fala/); // rules.ts checkClaims/checkBodyGrounding (invented_quote)
    expect(t).toMatch(/8 palavras seguidas[^"]*\(6, se for blog/); // rules.ts COPY_RUN_LIMIT / COPY_RUN_LIMIT_SECONDARY
    expect(t).toMatch(/fonte primária/); // rules.ts checkAnchoring
    expect(t).toMatch(/Ilustração conceitual gerada por IA/);
    expect(t).toMatch(/página de correções[^"]*contato@loyaltynews\.com\.br/);
    // nada de nome de modelo, provedor ou ferramenta
    expect(t).not.toMatch(/openai|anthropic|claude|gpt|gemini|midjourney|dall|flux|prompt/i);
  });
});

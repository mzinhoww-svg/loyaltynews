import { describe, expect, it, vi, afterEach } from 'vitest';
import { EVENTOS_LN, enviarEvento, limparPropriedades, origemDe } from './eventos';

describe('eventos LN', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('só deixa passar chaves previstas e nada que pareça e-mail', () => {
    expect(limparPropriedades({ program_slug: 'livelo', email: 'a@b.c', origem: 'x@y', n: 3, ativo: true, filtro: undefined, valor: Number.NaN }))
      .toEqual({ program_slug: 'livelo', n: 3, ativo: true });
  });

  it('LN Pro: eventos da vitrine e chaves produto e recurso', () => {
    expect(EVENTOS_LN).toEqual(expect.arrayContaining(['pro_vitrine_vista', 'pro_produto_clicado', 'premium_recurso_visto']));
    expect(limparPropriedades({ produto: 'market_data', recurso: 'md_previsao', plano: 'x' })).toEqual({ produto: 'market_data', recurso: 'md_previsao' });
  });

  it('os 6 eventos que faltavam da especificação e suas chaves', () => {
    expect(EVENTOS_LN).toEqual(expect.arrayContaining([
      'previsao_vista', 'cadastro_abandonado', 'patrocinado_impressao', 'patrocinado_clique', 'afiliado_clique', 'webinar_inscricao', 'estudo_download',
    ]));
    expect(limparPropriedades({
      chave: 'livelo|smiles', n_ocorrencias: 5, espaco_id: 'SIDEBAR_1', local: '/', link_id: 'l1', pagina: '/noticia/x',
      webinar_slug: 'w', consentiu_patrocinador: false, estudo_slug: 'e', perfil: 'visitante', ultima_etapa: 2, nome: 'Fulano',
    })).toEqual({
      chave: 'livelo|smiles', n_ocorrencias: 5, espaco_id: 'SIDEBAR_1', local: '/', link_id: 'l1', pagina: '/noticia/x',
      webinar_slug: 'w', consentiu_patrocinador: false, estudo_slug: 'e', perfil: 'visitante', ultima_etapa: 2,
    });
  });

  it('corta texto longo', () => {
    expect(String(limparPropriedades({ program_slugs: 'a'.repeat(300) }).program_slugs)).toHaveLength(100);
  });

  it('classifica a origem pela página anterior do próprio site', () => {
    const h = 'www.loyaltynews.com.br';
    expect(origemDe('https://www.loyaltynews.com.br/programas', h)).toBe('lista');
    expect(origemDe('https://www.loyaltynews.com.br/programas?q=livelo', h)).toBe('busca');
    expect(origemDe('https://www.loyaltynews.com.br/busca?q=x', h)).toBe('busca');
    expect(origemDe('https://www.loyaltynews.com.br/campanhas/x', h)).toBe('campanha');
    expect(origemDe('https://www.loyaltynews.com.br/noticias', h)).toBe('noticia');
    expect(origemDe('https://outro.site/programas', h)).toBe('direto');
    expect(origemDe('', h)).toBe('direto');
  });

  it('sem aceite de cookies (sem gtag) não envia nada; com aceite envia limpo', () => {
    const w: { gtag?: (...a: unknown[]) => void } = {};
    vi.stubGlobal('window', w);
    expect(() => enviarEvento('programa_aberto', { program_slug: 'x' })).not.toThrow();
    const g = vi.fn();
    w.gtag = g;
    enviarEvento('programa_aberto', { program_slug: 'x', nome: 'Fulano' });
    expect(g).toHaveBeenCalledWith('event', 'programa_aberto', { program_slug: 'x' });
  });
});

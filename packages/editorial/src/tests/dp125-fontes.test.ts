// DP-125 (proprietário, 07/12/2026): novas fontes oficiais em português (varejo, viagem, regulação). Todas desabilitadas até a revisão humana.
import { describe, expect, it } from 'vitest';
import { isRetiredEnglishSecondary } from '../factory/collect';
import { pathInPrefix, normalizePrefix } from '../collector/ssrf';
import { SEED_SOURCES } from '../sources/seed';
import { SHARED_HOSTS, SourceRegistry, eligibility } from '../sources/registry';
import { sourceTier } from '../types';
import type { Source } from '../types';

const NOVAS = ['agencia-sebrae', 'abear', 'cade', 'bndes-noticias'] as const;
const get = (id: string): Source => { const s = SEED_SOURCES.find((x) => x.id === id); if (!s) throw new Error(`fonte ${id} não está no seed`); return s; };

describe('DP-125: fontes oficiais novas', () => {
  it('estão no seed, são primárias e não são fonte internacional em inglês', () => {
    for (const id of NOVAS) {
      const s = get(id);
      expect(sourceTier(s.kind), id).toBe('primary');
      expect(s.editorias, id).not.toContain('global');
      expect(isRetiredEnglishSecondary(s), id).toBe(false);
      expect(s.verification?.notes, id).toMatch(/DP-125/);
    }
  });

  it('são em português: domínio brasileiro e listagem/sitemap fora de caminhos em inglês', () => {
    for (const id of NOVAS) {
      const s = get(id);
      expect(s.host.endsWith('.br'), id).toBe(true);
      for (const u of [s.listingUrl, s.feedUrl, s.sitemapPathPrefix].filter(Boolean) as string[]) expect(u, id).not.toMatch(/\/en(\/|$|-)/);
    }
    expect(get('cade').sitemapPathPrefix).toBe('/cade/pt-br/assuntos/noticias/');
  });

  it('BNDES: sitemap com lastmod, só /noticia/ e sem a página de seção; a cláusula de automação dos termos fica registrada', () => {
    const s = get('bndes-noticias');
    expect(s.feedUrl).toBeNull();
    expect(s.sitemapUrl).toBe('https://agenciadenoticias.bndes.gov.br/sitemap.xml');
    expect(s.sitemapPathPrefix).toBe('/noticia/');
    expect(s.sitemapPathExclude).toEqual(['^/noticia/index\\.html$']);
    const ex = s.sitemapPathExclude!.map((p) => new RegExp(p));
    expect(ex.some((r) => r.test('/noticia/index.html'))).toBe(true);
    expect(ex.some((r) => r.test('/noticia/BNDES-e-Desenbahia-aprovam-R$-25-milhoes-para-cooperativas-agricolas-da-Bahia/'))).toBe(false);
    expect(s.verification?.termsExcerpt).toMatch(/sistema\/aplicação automatizada/);
    expect(s.notes).toMatch(/revisão humana/);
  });

  it('têm feed ou sitemap com prefixo de notícias, no mesmo host da fonte', () => {
    for (const id of NOVAS) {
      const s = get(id);
      expect(Boolean(s.feedUrl || (s.sitemapUrl && s.sitemapPathPrefix)), id).toBe(true);
      for (const u of [s.feedUrl, s.sitemapUrl, s.listingUrl].filter(Boolean) as string[]) {
        const url = new URL(u);
        expect(url.protocol, `${id} ${u}`).toBe('https:');
        expect(url.hostname, `${id} ${u}`).toBe(s.host);
        expect(pathInPrefix(url.pathname, normalizePrefix(s.pathPrefix)), `${id} ${u}`).toBe(true);
      }
    }
  });

  it('passam pela validação do SourceRegistry e seguem desabilitadas, com termos pendentes', () => {
    const reg = new SourceRegistry(SEED_SOURCES);
    for (const id of NOVAS) {
      const s = reg.get(id)!;
      expect(s, id).toBeDefined();
      expect(s.enabled, id).toBe(false);
      expect(s.termsStatus, id).toBe('pending');
      expect(s.urlVerified, id).toBe(false);
      expect(s.robotsRespected, id).toBe(true);
      expect(s.paywall, id).toBe('none');
      expect(s.imageRights, id).toBeNull();
      expect(s.verification?.researchedBy, id).toBe('ln-editorial-engineer');
      expect(s.verification?.level, id).toBe('lido');
      expect(s.verification?.robots, id).toBe('permitido');
      expect(eligibility(s).ok, id).toBe(false);
    }
  });

  it('as do gov.br têm pathPrefix (host compartilhado) e, liberadas no teste, ficam elegíveis', () => {
    const gov = NOVAS.map(get).filter((s) => SHARED_HOSTS.includes(s.host));
    expect(gov.map((s) => s.id)).toEqual(['cade']);
    for (const s of gov) {
      expect(normalizePrefix(s.pathPrefix), s.id).toBe('/cade');
      expect(s.sitemapPathPrefix?.startsWith(`${normalizePrefix(s.pathPrefix)}/`), s.id).toBe(true);
      expect(eligibility({ ...s, enabled: true, termsStatus: 'approved', urlVerified: true })).toEqual({ ok: true });
      expect(eligibility({ ...s, enabled: true, termsStatus: 'approved', urlVerified: true, pathPrefix: null })).toEqual({ ok: false, reasons: ['shared_host_needs_path_prefix'] });
    }
  });
});

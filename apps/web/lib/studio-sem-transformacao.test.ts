import { describe, expect, it } from 'vitest';
import config, { cacheControlDe } from '../next.config';

// F-CSP-STUDIO: o Cloudflare na frente do site troca e-mails do HTML (a sessão do Studio mostra o e-mail da conta) e injeta
// /cdn-cgi/scripts/.../email-decode.min.js, script sem nonce que a política de conteúdo reprova (relato `script-src-elem` no staging).
// Pela documentação do Cloudflare, "Email Obfuscation" não se aplica a respostas com `Cache-Control: no-transform`.
const STUDIO = ['/studio', '/studio/entrar', '/studio/conta', '/studio/crm', '/studio/cms/pautas', '/studio/campanhas/x'];

describe('F-CSP-STUDIO: a borda não reescreve as respostas do Studio', () => {
  it('toda rota do Studio sai com no-store e no-transform', () => {
    for (const p of STUDIO) {
      const diretivas = (cacheControlDe(p) ?? '').split(',').map((d) => d.trim());
      expect(diretivas, p).toContain('no-store');
      expect(diretivas, p).toContain('no-transform');
    }
  });

  it('o headers() do next.config.ts entrega essa regra para /studio', async () => {
    const regra = (await config('phase-production-server').headers!()).find((r) => r.source === '/studio/:path*' && r.headers.some((h) => h.key === 'Cache-Control'));
    expect(regra?.headers.find((h) => h.key === 'Cache-Control')?.value).toBe('no-store, no-transform');
  });

  it('o portal não muda (o e-mail público dele é protegido no próprio HTML, não por cabeçalho)', () => {
    for (const p of ['/', '/noticias', '/noticia/x', '/intelligence', '/sitemap.xml']) expect(cacheControlDe(p) ?? '', p).not.toContain('no-transform');
  });
});

import { expect, test } from '@playwright/test';

/**
 * Erro #418 visto no staging (28/11): o Cloudflare troca e-mails do HTML por um link "[email protected]" e o React não encontra o texto
 * que renderizou. Aqui a mesma troca é simulada sobre o HTML do servidor local, respeitando o que o Cloudflare não toca (scripts,
 * noscript, textarea, head e trechos entre <!--email_off--> e <!--/email_off-->). Com a troca, nenhuma página pode acusar erro.
 */
const mode = process.env.PORTAL_MODE ?? 'empty';
const INTOCADO = /(<!--email_off-->[\s\S]*?<!--\/email_off-->|<script\b[\s\S]*?<\/script>|<noscript\b[\s\S]*?<\/noscript>|<textarea\b[\s\S]*?<\/textarea>|<head\b[\s\S]*?<\/head>)/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const TROCA = '<a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="00">[email&#160;protected]</a>';

function reescrever(html: string): string {
  return html
    .split(INTOCADO)
    .map((trecho, i) => {
      if (i % 2) return trecho;
      // Dentro das marcas: só o href "mailto:"; fora delas: o texto.
      return trecho
        .split(/(<[^>]*>)/)
        .map((p, j) => (j % 2 ? p.replace(/href="mailto:[^"]*"/g, 'href="/cdn-cgi/l/email-protection#00"') : p.replace(EMAIL, TROCA)))
        .join('');
    })
    .join('');
}

const ROTAS = ['/', '/editoria/mercado', ...(mode === 'mock' ? ['/noticia/mock-mercado-1'] : []), '/sobre', '/contato', '/privacidade', '/correcoes', '/midia-kit'];

test.describe(`hidratação com a troca de e-mail do Cloudflare (${mode})`, () => {
  test.skip(mode === 'api', 'a fonte vazia e a mock cobrem as páginas');

  for (const rota of ROTAS) {
    test(`${rota}: sem erro de hidratação e com o e-mail legível`, async ({ page }) => {
      const erros: string[] = [];
      page.on('pageerror', (e) => erros.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error' && /#418|#423|#425|hydrat/i.test(m.text())) erros.push(m.text()); });
      await page.route((u) => u.pathname === rota, async (route) => {
        const resposta = await route.fetch();
        await route.fulfill({ response: resposta, body: reescrever(await resposta.text()) });
      });
      await page.goto(rota, { waitUntil: 'load' });
      // O rodapé hidratado (grupo marcado pelo cliente) é o sinal de que o React já passou pela página.
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('footer *')].some((e) => Object.keys(e).some((k) => k.startsWith('__reactFiber'))))).toBe(true);
      await page.waitForTimeout(800);
      expect(erros, rota).toEqual([]);
      await expect(page.getByRole('contentinfo')).toContainText('contato@loyaltynews.com.br');
      await expect(page.getByText('[email protected]')).toHaveCount(0);
    });
  }
});

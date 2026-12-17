import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import path from 'node:path';

/**
 * Leitura da matéria (especificação do LN UI/UX Director, 28/11): corpo gravado com CRLF vira parágrafos e subtítulos, "Em resumo"
 * depois do 1º parágrafo, fontes com nome e "Acessado em", sem imagem não há espaço reservado. Medido a 390 e 1280 px.
 */
const mode = process.env.PORTAL_MODE ?? 'empty';
const SHOTS = path.resolve(import.meta.dirname, '..', 'screenshots', 'leitura');

test.describe('matéria: leitura', () => {
  test.skip(mode !== 'api', 'a matéria longa com CRLF vem do servidor MOCK da API');

  for (const largura of [390, 1280]) {
    test(`@${largura}: estrutura, medidas, fontes e axe`, async ({ page }, info) => {
      test.skip(info.project.name !== (largura < 768 ? 'mobile' : 'desktop'), 'uma largura por projeto');
      await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
      await page.goto('/noticia/api-leitura');
      await page.evaluate(() => document.fonts.ready);
      const corpo = page.locator('.pt-body');

      // CRLF: subtítulos como h2, nenhum "###" visível, um parágrafo por bloco.
      await expect(corpo.locator(':scope > h2')).toHaveText(['Primeiro subtítulo (MOCK)', 'Segundo subtítulo (MOCK)', 'Terceiro subtítulo (MOCK)']);
      await expect(corpo.locator(':scope > p')).toHaveCount(5);
      await expect(corpo.locator(':scope > blockquote')).toHaveText('Citação de destaque (MOCK).');
      expect(await page.locator('main').innerText()).not.toContain('###');

      // "Em resumo": uma vez, logo abaixo do título e das ações de compartilhar (redesenho 16/12), antes do corpo.
      await expect(page.locator('.pt-resumo')).toHaveCount(1);
      await expect(page.locator('.pt-article > .pt-compartilhar + aside.pt-resumo')).toHaveCount(1);
      // Compartilhar (dono, 17/12): ícones com nome acessível e alvo de 44 px.
      for (const nome of ['Compartilhar no LinkedIn (abre em nova aba)', 'Compartilhar no WhatsApp (abre em nova aba)']) {
        const icone = page.getByRole('link', { name: nome });
        await expect(icone).toBeVisible();
        const caixa = (await icone.boundingBox())!;
        expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(43.5);
      }
      await expect(page.getByRole('button', { name: 'Copiar link' })).toBeVisible();
      await expect(corpo.locator('aside.pt-resumo')).toHaveCount(0);
      await expect(page.getByRole('complementary', { name: 'Em resumo' }).locator('p')).toHaveText(
        'Resumo de teste (MOCK): o que a matéria de exemplo diz, em duas frases. Nada aqui é fato.',
      );

      // Assinatura uma vez; trilha sem o título à vista, mas com ele para leitor de tela.
      await expect(page.locator('.pt-article .pt-byline').getByText('Redação Loyalty News')).toHaveCount(1);
      const ultima = page.locator('.pt-article .ln-breadcrumb__item').last();
      await expect(ultima).toContainText('Regra de teste');
      expect((await ultima.boundingBox())!.width).toBeLessThanOrEqual(1);

      // Fontes: nome no link, endereço que distingue as duas, "Acessado em"; alvo de toque.
      const fontes = page.locator('#fontes + ul > li');
      await expect(fontes.nth(0).locator('a, span.pt-meta')).toHaveText(['Presidência da República — Planalto', 'planalto.gov.br · mock-novo.htm', 'Acessado em 19 de novembro de 2026']);
      await expect(fontes.nth(1).locator('a, span.pt-meta')).toHaveText([
        'Presidência da República — Planalto (decreto revogado)', 'planalto.gov.br · mock-revogado.htm', 'Acessado em 19 de novembro de 2026',
      ]);
      for (const link of await fontes.locator('a').all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(largura < 768 ? 44 : 32);

      // Sem imagem: nada reservado; o texto começa logo abaixo da assinatura.
      await expect(page.getByTestId('article-image')).toHaveCount(0);
      const assinatura = (await page.locator('.pt-article .pt-byline').boundingBox())!;
      const primeiro = (await corpo.locator(':scope > p').first().boundingBox())!;
      expect(primeiro.y - (assinatura.y + assinatura.height)).toBeLessThanOrEqual(32);

      const medidas = await page.evaluate(() => {
        const p = document.querySelector<HTMLElement>('.pt-body > p')!;
        const texto = p.firstChild as Text;
        const linhas = new Map<number, number>();
        const r = document.createRange();
        for (let i = 0; i < texto.length; i++) {
          r.setStart(texto, i);
          r.setEnd(texto, i + 1);
          const c = r.getClientRects()[0];
          if (c) linhas.set(Math.round(c.top), (linhas.get(Math.round(c.top)) ?? 0) + 1);
        }
        const cheias = [...linhas.values()].slice(0, -1).sort((a, b) => a - b);
        const estilo = getComputedStyle(p);
        return {
          caracteresPorLinha: cheias[Math.floor(cheias.length / 2)]!,
          linhasCheias: cheias.length,
          fonte: parseFloat(estilo.fontSize),
          coluna: document.querySelector('.pt-article')!.getBoundingClientRect().width,
          rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      info.annotations.push({ type: 'medidas', description: JSON.stringify(medidas) });
      console.log(`medidas @${largura}: ${JSON.stringify(medidas)}`);
      expect(medidas.linhasCheias).toBeGreaterThan(2);
      expect(medidas.caracteresPorLinha, 'mediana das linhas cheias').toBeLessThanOrEqual(75);
      expect(medidas.fonte).toBe(largura < 768 ? 18 : 19);
      expect(medidas.coluna).toBeLessThanOrEqual(640.5);
      expect(medidas.rolagem, 'sem rolagem horizontal').toBeLessThanOrEqual(0);

      await page.screenshot({ path: path.join(SHOTS, `materia-${largura}.png`), fullPage: true });
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const violacoes = axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
      expect(violacoes, violacoes.join(' ; ')).toEqual([]);
    });
  }
});

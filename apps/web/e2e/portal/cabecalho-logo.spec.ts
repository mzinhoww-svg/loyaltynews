import { expect, test, type Page } from '@playwright/test';

/**
 * O logo do cabeçalho nunca é espremido pelo menu (22/12/2026: com o menu completo e "Minha conta" ele caiu para 35 px a 1280+ e para zero
 * entre 1024 e 1180 px, com rolagem lateral). O build de teste tem poucas flags ligadas, então o teste monta na barra o menu completo de
 * produção, com o rótulo mais longo da conta (leitor logado).
 */
async function menuCompleto(page: Page) {
  await page.evaluate(async () => {
    const barra = document.querySelector('.ln-header__bar')!;
    const lista = barra.querySelector('.ln-header__main-list')!;
    const itens = ['Programas', 'Campanhas', 'Agenda', 'Market Data', 'Intelligence', 'Pro'];
    lista.querySelectorAll(':scope > li:not(.ln-header__menu)').forEach((li) => li.remove());
    for (const texto of itens) {
      const li = document.createElement('li');
      li.innerHTML = `<a class="ln-header__item" href="/">${texto}</a>`;
      lista.append(li);
    }
    const acoes = barra.querySelector('.ln-header__actions')!;
    acoes.querySelector('.pt-conta-acesso')?.remove();
    acoes.insertAdjacentHTML('beforeend', '<a class="pt-conta-acesso" href="/conta"><svg width="18" height="18" aria-hidden="true"></svg><span class="pt-conta-acesso__texto">Minha conta</span></a>');
    barra.querySelectorAll('.ln-header__entrar').forEach((e) => e.remove());
    acoes.insertAdjacentHTML('afterend', '<a class="ln-header__entrar" href="/midia-kit">Anuncie</a>');
    barra.querySelector('.ln-header__cta')!.textContent = 'Assinar The Loyal';
    await document.fonts.ready;
  });
}

for (const largura of [768, 1024, 1100, 1199, 1200, 1279, 1280, 1440, 1920]) {
  test(`${largura}px: logo legível e barra sem estouro com o menu completo`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await page.goto('/');
    await expect(page.locator('main#conteudo')).toBeVisible();
    await page.waitForLoadState('load');
    await menuCompleto(page);
    const m = await page.evaluate(() => {
      const barra = document.querySelector('.ln-header__bar')!;
      return {
        logo: document.querySelector('.ln-header__brand svg')!.getBoundingClientRect().width,
        sobraBarra: barra.scrollWidth - barra.clientWidth,
        sobraPagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(m.logo).toBeGreaterThanOrEqual(120);
    expect(m.sobraBarra).toBeLessThanOrEqual(0);
    expect(m.sobraPagina).toBeLessThanOrEqual(0);
    if (process.env.LN_FOTO_CABECALHO) await page.screenshot({ path: `${process.env.LN_FOTO_CABECALHO}/n-${largura}.png`, clip: { x: 0, y: 0, width: largura, height: 80 } });
  });
}

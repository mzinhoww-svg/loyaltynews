import { expect, test, type Page } from '@playwright/test';
import { comFlags, entrar, enviar } from './helpers';

// Refino do lançamento, pacote C, item 2 (tabelas): cabeçalho fixo na rolagem, densidade única e tons de status só com tokens.
// A lista do CMS precisa ter linhas: cria uma matéria e repete a linha no próprio DOM (só para o teste ter altura para rolar).

async function listaComLinhas(page: Page, titulo: string) {
  await page.goto('/studio/cms/nova');
  await page.getByLabel('Título', { exact: true }).fill(titulo);
  await page.getByLabel(/Resumo/).fill('Resumo curto da matéria da tabela do Studio.');
  await page.getByLabel('Editoria', { exact: true }).selectOption('bancos');
  await page.getByLabel('Corpo da matéria').fill('Texto completo da matéria da tabela do Studio.');
  await enviar(page, page.getByRole('button', { name: 'Criar rascunho' }));
  await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
  await page.goto('/studio/cms');
  await expect(page.getByRole('link', { name: titulo })).toBeVisible();
  await page.evaluate(() => {
    const corpo = document.querySelector('main table tbody')!;
    const modelo = corpo.querySelector('tr')!;
    for (let i = 0; i < 60; i++) corpo.appendChild(modelo.cloneNode(true));
  });
}

test('desktop: o cabeçalho da tabela fica fixo no topo enquanto a página rola', async ({ page, context }) => {
  await entrar(context, 'tab1', 'admin');
  await page.setViewportSize({ width: 1280, height: 700 });
  await listaComLinhas(page, 'Matéria da tabela com cabeçalho fixo desktop');
  const cab = page.locator('main table thead th').first();
  expect(await cab.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
  expect(await page.locator('main table').first().evaluate((el) => getComputedStyle(el).overflow)).not.toBe('hidden');
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(async () => Math.round((await cab.boundingBox())!.y)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(400); // a página rolou de verdade
});

test('celular (390 px): a lista de matérias empilha em blocos, sem quadro de rolagem, e a página não rola na horizontal', async ({ page, context }) => {
  await entrar(context, 'tab1', 'admin');
  await page.setViewportSize({ width: 390, height: 700 });
  await listaComLinhas(page, 'Matéria da tabela com cabeçalho fixo celular');
  const quadro = page.locator('main .st-quadro').first();
  // desde 23/12/2026 (app/studio/mesa.css) cada matéria vira um bloco: título em cima, dados embaixo, sem rolagem lateral nem interna
  const m = await quadro.evaluate((el) => {
    const linha = el.querySelector('tbody tr')!;
    const titulo = linha.querySelector('.st-col-titulo')!.getBoundingClientRect();
    const outras = [...linha.children].filter((c) => !c.classList.contains('st-col-titulo') && c.getBoundingClientRect().height > 0).map((c) => c.getBoundingClientRect().top);
    return { sobra: el.scrollWidth - el.clientWidth, sobraY: el.scrollHeight - el.clientHeight, larguraTitulo: titulo.width / el.clientWidth, abaixo: outras.length > 0 && outras.every((y) => y >= titulo.bottom - 1) };
  });
  expect(m.sobra).toBeLessThanOrEqual(1);
  expect(m.sobraY).toBeLessThanOrEqual(1);
  expect(m.larguraTitulo).toBeGreaterThan(0.8);
  expect(m.abaixo).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test.describe('tabela longa (módulo Organização, atrás da flag rituais)', () => {
  comFlags('rituais');
  test('celular (390 px): na tabela que não empilha, o cabeçalho fixa DENTRO do quadro de rolagem e a página não rola na horizontal', async ({ page, context }) => {
    await entrar(context, 'tab1', 'admin');
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto('/studio/organizacao'); // a lista de agentes vem da configuração versionada: tem altura para rolar sem preparar dados
    const quadro = page.getByRole('region', { name: 'Agentes', exact: true });
    expect(await quadro.locator('tbody tr').count()).toBeGreaterThan(20);
    await quadro.scrollIntoViewIfNeeded();
    expect(await quadro.evaluate((el) => getComputedStyle(el).overflowY)).toBe('auto');
    const topoDoQuadro = (await quadro.boundingBox())!.y;
    await quadro.evaluate((el) => (el.scrollTop = 600));
    const cab = quadro.locator('thead th').first();
    await expect.poll(async () => Math.abs((await cab.boundingBox())!.y - topoDoQuadro)).toBeLessThanOrEqual(2);
    expect(await quadro.evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test('fonte com endereço longo: não alarga a página em nenhuma largura e, no celular, cada dado mostra o nome da coluna', async ({ page, context }) => {
  await entrar(context, 'tab1', 'admin');
  await page.goto('/studio/fontes');
  const nome = 'Fonte da tabela com endereço longo';
  await page.getByLabel('Nome', { exact: true }).fill(nome);
  await page.getByLabel('URL pública').fill(`https://exemplo.com.br/${'comunicadosoficiais'.repeat(12)}`);
  await page.getByLabel('Pontos & Milhas').check();
  await enviar(page, page.getByRole('button', { name: 'Cadastrar fonte' }));
  const linha = page.locator('tr[data-fonte]').filter({ hasText: nome });
  await expect(linha).toBeVisible();
  for (const width of [360, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const m = await linha.evaluate((el) => ({
      pagina: document.documentElement.scrollWidth - window.innerWidth,
      fora: [...el.querySelectorAll('a, button')].filter((x) => x.getBoundingClientRect().right > window.innerWidth).length,
    }));
    expect(m, `largura ${width}`).toEqual({ pagina: expect.any(Number), fora: 0 });
    expect(m.pagina, `largura ${width}`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 390, height: 800 });
  const rotulos = await linha.locator('td[data-label]').evaluateAll((tds) => tds.map((td) => getComputedStyle(td, '::before').content));
  expect(rotulos).toHaveLength(4); // Tipo, Editorias, Termos e Estado
  for (const r of rotulos) expect(r).not.toBe('none');
});

test('densidade única e selos com tokens: células com o mesmo espaçamento, estado com o par -bg/-fg do mesmo tom', async ({ page, context }) => {
  await entrar(context, 'tab1', 'admin');
  await listaComLinhas(page, 'Matéria da tabela para a densidade e os selos');
  const ritmo = async (sel: string) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return `${c.paddingTop} ${c.paddingRight}`; });
  // cabeçalho e células de corpo: o mesmo respiro (8 px na vertical e 12 px na horizontal desde a 2.2.0, app/studio/oficina.css: linhas mais baixas, mais itens por tela)
  expect(await ritmo('main table thead th')).toBe('8px 12px');
  expect(await ritmo('main table tbody td')).toBe('8px 12px');
  // cada tom de selo vem do par de tokens: confere com uma sonda que resolve o token no navegador
  const ok = await page.evaluate(() => {
    // a sonda fica dentro de main: o Studio redefine os tokens dentro de .studio (mongarde.css), não na raiz
    const sonda = (v: string) => { const t = document.createElement('span'); t.style.color = `var(${v})`; document.querySelector('main')!.appendChild(t); const c = getComputedStyle(t).color; t.remove(); return c; };
    const casos: [string, string][] = [['rascunho', 'neutral'], ['em_checagem', 'warning'], ['bloqueado', 'danger'], ['aprovado', 'success'], ['publicado', 'info']];
    return casos.map(([cls, tom]) => {
      const el = document.createElement('span');
      el.className = `st-badge ${cls}`;
      document.querySelector('main')!.appendChild(el);
      const cs = getComputedStyle(el);
      const r = { cls, fundo: cs.backgroundColor === sonda(`--ln-color-${tom}-bg`), texto: cs.color === sonda(`--ln-color-${tom}-fg`) };
      el.remove();
      return r;
    });
  });
  for (const c of ok) {
    expect(c.fundo, `selo ${c.cls}: fundo fora do token`).toBe(true);
    expect(c.texto, `selo ${c.cls}: cor do texto fora do token`).toBe(true);
  }
});

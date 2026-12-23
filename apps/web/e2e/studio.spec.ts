import { expect, test } from '@playwright/test';
import { entrar, abrirTodosOsGrupos, comFlags } from './helpers';

// Módulos do Studio (lib/studio/modules.ts). Piloto, Entidades, Organogramas, Acompanhamento, Analytics, Organização, Reuniões e Decisões
// têm `ocultoSem`: o servidor de e2e sobe sem APP_ENV, com as flags de produto desligadas, e esses módulos somem (como em produção os que
// seguem desligados lá); o teste que percorre todos liga as flags.
const MODULOS: Array<[string, string]> = [
  ['cms', 'CMS editorial'],
  ['fontes', 'Banco de fontes'],
  ['publicacoes', 'Publicações'],
  ['agenda', 'Agenda e eventos'],
  ['home-menus', 'Home e menus'],
  ['seo', 'SEO'],
  ['midia', 'Biblioteca de mídia'],
  ['social', 'Redes sociais'],
  ['creative', 'Cards sociais'],
  ['entidades', 'Entidades'],
  ['organogramas', 'Organogramas'],
  ['executivos', 'Executivos'],
  ['radar', 'Radar de campanhas'],
  ['piloto', 'Leitura do piloto'],
  ['watchlists', 'Acompanhamento'],
  ['correcoes-titular', 'Pedidos do titular'],
  ['crm', 'CRM'],
  ['inventario', 'Inventário'],
  ['campanhas', 'Campanhas'],
  ['analytics', 'Analytics'],
  ['organizacao', 'Organização agêntica'],
  ['reunioes', 'Calendário de reuniões'],
  ['decisoes', 'Decisões e atas'],
  ['modelops', 'ModelOps'],
  ['finops', 'FinOps'],
  ['auditoria', 'Auditoria'],
];

// Nome do link no menu: o nome do módulo, às vezes seguido do selo de estado ("Publicações Desligado").
const noMenu = (nome: string) => new RegExp(`^${nome}( Desligado)?$`);

// Retirados no fechamento de 11/12/2026: fora do menu e 404 (código e dados ficam).
const RETIRADOS: Array<[string, string]> = [
  ['editorias', 'Editorias'],
  ['configuracoes', 'Configurações'],
  ['permissoes', 'Permissões'],
];

// Só aparecem com a flag ligada (`ocultoSem`).
const OCULTOS_SEM_FLAG: Array<[string, string, string]> = [
  ['piloto', 'Leitura do piloto', 'openbotDispatch'],
  ['entidades', 'Entidades', 'intelligenceDiretorio'],
  ['organogramas', 'Organogramas', 'intelligenceDiretorio'],
  ['watchlists', 'Acompanhamento', 'intelligenceDiretorio'],
  ['analytics', 'Analytics', 'analytics'],
  ['organizacao', 'Organização agêntica', 'rituais'],
  ['reunioes', 'Calendário de reuniões', 'rituais'],
  ['decisoes', 'Decisões e atas', 'rituais'],
];

test.describe('proteção de rota (negar por padrão)', () => {
  for (const rota of ['/studio', '/studio/cms', '/studio/cms/nova', '/studio/cms/checagem', '/studio/fontes', '/studio/finops', '/studio/nao-existe', '/studio/nao-existe/de/varios-niveis']) {
    test(`sem sessão ${rota} vai para acesso restrito`, async ({ page }) => {
      await page.goto(rota);
      await expect(page).toHaveURL(/\/studio\/entrar\?motivo=NO_SESSION/);
      await expect(page.getByRole('heading', { level: 1, name: 'Acesso restrito' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Módulos do Studio' })).toHaveCount(0);
    });
  }

  test('cookie de sessão forjado não vale: só a sessão real do Better Auth', async ({ page, context }) => {
    await context.addCookies([{ name: 'better-auth.session_token', value: 'forjado.assinatura', url: page.url() === 'about:blank' ? 'http://127.0.0.1:' + (process.env.E2E_PORT ?? 3100) : page.url() }]);
    await page.goto('/studio');
    await expect(page).toHaveURL(/NO_SESSION/);
  });

  test('sem MFA é negado', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin', false);
    await page.goto('/studio');
    await expect(page).toHaveURL(/motivo=NO_MFA/);
    await expect(page.getByRole('heading', { level: 1, name: /duas etapas/ })).toBeVisible();
  });

  test('papel sem permissão é negado no módulo', async ({ page, context }) => {
    await entrar(context, 'lia', 'leitor');
    await page.goto('/studio/finops');
    await expect(page).toHaveURL(/motivo=FORBIDDEN/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sem permissão' })).toBeVisible();
    await page.goto('/studio/cms/nova');
    await expect(page).toHaveURL(/motivo=FORBIDDEN/);
  });
});

test.describe('shell e navegação', () => {
  test('retirados e ocultos (flag desligada) ficam fora do menu e respondem 404', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio');
    const nav = page.getByRole('navigation', { name: 'Módulos do Studio' });
    await abrirTodosOsGrupos(page);
    await expect(nav.getByRole('link', { name: 'CMS editorial' })).toBeVisible();
    for (const [slug, nome] of [...RETIRADOS, ...OCULTOS_SEM_FLAG]) {
      await expect(nav.getByRole('link', { name: noMenu(nome) }), slug).toHaveCount(0);
      // telas com loading.tsx começam a transmitir antes do notFound(): o status pode sair 200, mas a página é a de não encontrada
      await page.goto(`/studio/${slug}`);
      await expect(page.getByRole('heading', { name: /404|not found|não encontrada/i }).first(), slug).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: nome, exact: true }), slug).toHaveCount(0);
    }
  });

  test.describe('com os módulos ocultos ligados', () => {
    comFlags(...new Set(OCULTOS_SEM_FLAG.map(([, , flag]) => flag)));

    test(`admin vê os ${MODULOS.length} módulos e abre cada um`, async ({ page, context }) => {
      await entrar(context, 'ana', 'admin');
      await page.goto('/studio');
      await expect(page.getByRole('heading', { level: 1, name: 'LN Studio' })).toBeVisible();
      const nav = page.getByRole('navigation', { name: 'Módulos do Studio' });
      await abrirTodosOsGrupos(page); // os grupos do menu são recolhíveis; só o da tela atual abre sozinho
      for (const [, nome] of MODULOS) await expect(nav.getByRole('link', { name: noMenu(nome) })).toBeVisible();
      for (const [, nome] of RETIRADOS) await expect(nav.getByRole('link', { name: noMenu(nome) })).toHaveCount(0);
      for (const [slug, nome] of MODULOS) {
        await page.goto(`/studio/${slug}`);
        await expect(page.getByRole('heading', { level: 1, name: nome }), slug).toBeVisible();
      }
    });
  });

  test('botão feito com link mantém o texto visível (cor do texto ≠ cor do fundo)', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio/cms');
    const primario = page.getByRole('link', { name: 'Nova matéria' });
    const cores = await primario.evaluate((el) => ({ texto: getComputedStyle(el).color, fundo: getComputedStyle(el).backgroundColor }));
    expect(cores.texto).not.toBe(cores.fundo);
    expect(cores.texto).toBe('rgb(255, 255, 255)');
    const secundario = page.getByRole('link', { name: 'Fila de checagem' });
    const sec = await secundario.evaluate((el) => ({ texto: getComputedStyle(el).color, fundo: getComputedStyle(el).backgroundColor }));
    expect(sec.texto).not.toBe(sec.fundo);
  });

  test('título da tela tem altura de linha folgada (não encosta nos botões abaixo)', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio/cms');
    const m = await page.locator('main h1').first().evaluate((el) => ({ linha: parseFloat(getComputedStyle(el).lineHeight), fonte: parseFloat(getComputedStyle(el).fontSize) }));
    expect(m.linha / m.fonte).toBeGreaterThanOrEqual(1.2);
  });

  // revisão visual P2-2: o usuário não vê nome de flag nem rótulo técnico; desligado e em uso não aparecem juntos
  test('painel, menu, CMS, fontes e entidades falam em português, sem nome de flag', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    for (const rota of ['/studio', '/studio/cms', '/studio/cms/checagem', '/studio/fontes', '/studio/fontes/fabrica', '/studio/entidades', '/studio/configuracoes', '/studio/permissoes']) {
      await page.goto(rota);
      await expect(page.locator('main h1').first()).toBeVisible();
      const texto = await page.locator('body').innerText();
      expect(texto, rota).not.toMatch(/\bflag\b|estado vazio/i);
    }
    await page.goto('/studio');
    await expect(page.locator('[data-estado-modulo="desligado"]').first()).toContainText('Desligado');
    await expect(page.locator('.st-card', { has: page.locator('[data-estado-modulo="desligado"]') }).getByText('Em uso')).toHaveCount(0);
    await abrirTodosOsGrupos(page);
    // no menu o selo é um StatusPill neutro (nunca só cor: tem glifo e texto)
    await expect(page.getByRole('navigation', { name: 'Módulos do Studio' }).locator('.ln-pill--neutral').filter({ hasText: 'Desligado' }).first()).toBeVisible();
  });

  test('flag desligada aparece no módulo', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio/social');
    // a tela diz o estado de cada canal automático (o servidor de e2e sobe sem APP_ENV: flags de produto desligadas)
    await expect(page.locator('main').getByText(/Posts automáticos: LinkedIn desligado .*The Loyal desligado/).first()).toBeVisible(); // no conteúdo da tela (o menu lateral recolhe os grupos)
    await page.goto('/studio/inexistente');
    await expect(page.getByRole('heading', { name: /404|not found|não encontrada/i }).first()).toBeVisible();
  });

  test('comercial só vê módulos comerciais', async ({ page, context }) => {
    await entrar(context, 'caio', 'comercial');
    await page.goto('/studio');
    const nav = page.getByRole('navigation', { name: 'Módulos do Studio' });
    await abrirTodosOsGrupos(page);
    await expect(nav.getByRole('link', { name: 'CRM' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'CMS editorial' })).toHaveCount(0);
    await page.goto('/studio/cms');
    await expect(page).toHaveURL(/motivo=FORBIDDEN/);
  });

  test('no celular o menu abre e fecha', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio');
    const nav = page.getByRole('navigation', { name: 'Módulos do Studio' });
    await expect(nav).toBeHidden();
    await page.getByRole('button', { name: 'Navegação' }).click();
    await expect(nav).toBeVisible();
  });
});

test('endereço inexistente: 404 dentro da moldura do Studio, com o menu e sem o cabeçalho do portal', async ({ page, context }) => {
  await entrar(context, 'ana', 'admin');
  for (const rota of ['/studio/nao-existe', '/studio/nao-existe/de/varios-niveis', '/studio/correcoes-titular/nao-existe-123']) {
    expect((await page.goto(rota))?.status(), rota).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada' }), rota).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Módulos do Studio' }), rota).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Voltar ao início do Studio' }), rota).toHaveAttribute('href', '/studio');
  }
});

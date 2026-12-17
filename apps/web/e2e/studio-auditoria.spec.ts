import { expect, test } from '@playwright/test';
import { comFlags, entrar } from './helpers';

// Auditoria: só admin; lê a trilha do banco (audit_log). Telas sem rota no Backend dizem que guardam na memória do processo.
test.describe('Auditoria', () => {
  test('só admin acessa', async ({ page, context }) => {
    for (const role of ['editor_chefe', 'revisor', 'comercial']) {
      await entrar(context, 'ana', role);
      await page.goto('/studio/auditoria');
      await expect(page).toHaveURL(/motivo=FORBIDDEN/);
    }
  });

  test('a trilha do banco mostra quem fez o quê, inclusive a própria consulta; filtros por quantidade e área', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio/auditoria');
    await expect(page.getByRole('heading', { level: 1, name: 'Auditoria' })).toBeVisible();
    // cada consulta à trilha é auditada (auditoria.consultada): na segunda visita a primeira já aparece
    await page.reload();
    const tabela = page.locator('main table.st-table');
    await expect(tabela).toBeVisible();
    await expect(tabela.getByRole('cell', { name: 'auditoria.consultada', exact: true }).first()).toBeVisible();
    await expect(tabela.locator('caption')).toContainText(/\d+ registro\(s\) no total/);

    await page.locator('#limit').selectOption('200');
    await Promise.all([page.waitForLoadState('load'), page.getByRole('button', { name: 'Filtrar' }).click()]);
    await expect(page).toHaveURL(/limit=200/);
    await expect(page.locator('#limit')).toHaveValue('200');

    // área = prefixo da ação: só linhas daquela área, ou o vazio declarado (nunca linhas de outra área)
    await page.locator('#area').selectOption('orcamento.');
    await Promise.all([page.waitForLoadState('load'), page.getByRole('button', { name: 'Filtrar' }).click()]);
    await expect(page).toHaveURL(/area=orcamento\./);
    const acoes = await page.locator('main table.st-table tbody tr td:nth-child(3)').allInnerTexts();
    if (acoes.length === 0) await expect(page.getByText('Nenhum registro para este filtro.')).toBeVisible();
    for (const acao of acoes) expect(acao).toMatch(/^orcamento\./);
  });

  test.describe('telas sem rota no Backend', () => {
    // Organização, Reuniões e Decisões só existem com a flag `rituais` (ocultoSem; desligada em produção)
    comFlags('rituais');

    test('telas em memória dizem de onde vêm os dados', async ({ page, context }) => {
      await entrar(context, 'ana', 'admin');
      for (const m of ['organizacao', 'reunioes', 'decisoes', 'modelops', 'finops']) {
        await page.goto(`/studio/${m}`);
        await expect(page.locator('[data-origem="memoria-do-processo"]')).toContainText('memória do processo do Studio');
      }
    });
  });
});

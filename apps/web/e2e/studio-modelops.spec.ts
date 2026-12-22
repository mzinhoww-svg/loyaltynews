import { expect, test } from '@playwright/test';
import { entrar } from './helpers';
// Teto do mês com o acréscimo aprovado pelo proprietário (dez/2026 160, jan/2027 180): a diferença soma na verba anthropic e em todos os degraus.
import { capForMonth } from '../../../packages/modelops/src/budget-steps';
import { monthKey } from '../../../packages/modelops/src/month';

test.describe('ModelOps e FinOps (@ln/modelops)', () => {
  test('só admin acessa', async ({ page, context }) => {
    await entrar(context, 'ana', 'editor_chefe');
    for (const m of ['modelops', 'finops']) {
      await page.goto(`/studio/${m}`);
      await expect(page).toHaveURL(/motivo=FORBIDDEN/);
    }
  });

  test('catálogo: política de produção da Fábrica rotulada, chamadas reais bloqueadas sem a flag, modelos com preço e data', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio/modelops');
    await expect(page.getByRole('heading', { level: 1, name: 'ModelOps' })).toBeVisible();
    // desde 6828278 o Studio mostra a política de produção (a mesma da Fábrica), não mais a proposta DP-02 v5
    await expect(page.getByText(/Política de modelos em produção \(a mesma da Fábrica\)/).first()).toBeVisible();
    await expect(page.getByText(/Versão 2\.1-producao-fabrica-v1/).first()).toBeVisible();
    await expect(page.locator('[data-reais="nao"]')).toHaveText('bloqueadas'); // a política libera produção, mas a flag modelosHabilitados está desligada no e2e
    expect(await page.locator('tr[data-modelo]').count()).toBeGreaterThanOrEqual(3); // a política de produção tem 3 modelos (1 Anthropic, 2 OpenAI)
    await expect(page.locator('tr[data-modelo]').first()).toContainText(/em 20\d\d-\d\d-\d\d|sem preço/);
  });

  test('simulação de rota: sem qualificação bloqueia com motivos; classe não pública bloqueia; determinística não usa modelo; não gasta', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio/modelops?task=editorial_draft&classe=public');
    const r = page.getByRole('region', { name: 'Resultado da simulação' });
    await expect(r).toHaveAttribute('data-status', 'blocked');
    await expect(r).toContainText('no_eligible_candidate');
    await expect(page.getByRole('list', { name: 'Motivos por candidato' })).toContainText('not_qualified');
    await expect(r).toContainText('nenhum custo foi reservado');

    await page.goto('/studio/modelops?task=editorial_draft&classe=personal');
    await expect(page.getByRole('region', { name: 'Resultado da simulação' })).toContainText('personal_no_approved_processor');

    await page.goto('/studio/modelops?task=source_ingestion&classe=public');
    await expect(page.getByRole('region', { name: 'Resultado da simulação' })).toHaveAttribute('data-status', 'deterministic');

    await page.goto('/studio/modelops?task=tarefa_inexistente');
    await expect(page.getByRole('region', { name: 'Resultado da simulação' })).toContainText('unknown_task');
    await page.goto('/studio/finops');
    await expect(page.locator('[data-consumo]')).not.toHaveText(/US\$ [1-9]/); // a simulação não consumiu nada (sem banco: indisponível; com banco: US$ 0.00)
  });

  test('finops: teto, verbas e degraus da política, consumo zero sem inventar projeção', async ({ page, context }) => {
    await entrar(context, 'ana', 'admin');
    await page.goto('/studio/finops');
    await expect(page.getByRole('heading', { level: 1, name: 'FinOps' })).toBeVisible();
    // teto e verbas da política de produção (packages/modelops/fixtures/model.policy.producao-fabrica-v1.json), mais o acréscimo do mês
    // (MONTHLY_CAP_OVERRIDES_USD): a política diz 150 e a verba anthropic 126; o acréscimo soma nos dois e no degrau de 84%.
    const extra = capForMonth(150, monthKey(new Date())) - 150;
    const usd = (v: number) => `US$ ${v.toFixed(2).replace('.', ',')}`;
    await expect(page.locator('[data-teto]')).toHaveText(usd(150 + extra));
    // sem banco no e2e: o consumo é "indisponível" (nunca um zero inventado); com banco e sem chamadas: "Sem consumo"
    await expect(page.locator('[data-consumo]')).toHaveText(/indisponível|US\$ 0,00/);
    await expect(page.locator('tr[data-provedor="openai"]')).toContainText('US$ 0,00');
    await expect(page.locator('tr[data-provedor="anthropic"]')).toContainText(usd(126 + extra));
    await expect(page.getByRole('list', { name: 'Degraus de gasto' })).toContainText(usd(126 + extra));
    await expect(page.getByText('Chamadas de modelo: desabilitadas')).toBeVisible();
    // com banco e consumo zero, a projeção do mês também é zero (nada inventado a partir de consumo que não houve)
    if ((await page.locator('[data-consumo]').innerText()).includes('US$ 0,00')) {
      await expect(page.getByText('Sem consumo: nenhuma chamada foi feita.')).toBeVisible();
      await expect(page.locator('[data-projecao]')).toHaveText('US$ 0,00');
    }
  });
});

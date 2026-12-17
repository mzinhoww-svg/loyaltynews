/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { callModel, type GatewayCall, SimulatedOpenRouterClient, validatePolicy } from '@ln/modelops';
import policyRaw from '@ln/modelops/policy';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import { budgetConfig, budgetGate, killFlags } from '../../_lib/orcamento';
import * as orcamento from './route';
import * as kill from './kill-switch/route';
import { dispatchTask, openbotFlagsFrom, OPENBOT_PERMISSIONS, type OpenBotDeps } from '@ln/openbot';
import { externalSpendForOpenbot, PgCallbackStore, PgCostLedger, PgHealthStore, PgLeaseQueue } from '@ln/workers/openbot-pg';

// O teto do mês vem do relógio do sistema (capForMonth): dezembro de 2026 tem teto próprio (US$ 160, card de 17/12/2026) e janeiro também.
// Estes testes conferem o teto-base de US$ 150, então fixam só a data do sistema num mês sem exceção.
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T12:00:00Z') }); });
afterAll(() => { vi.useRealTimers(); });


// Orçamento de modelos no Studio: leitura do mês e kill switch persistido (só admin, com MFA, motivo obrigatório, auditado).
let app: Awaited<ReturnType<typeof makeApp>>;
let admin: Actor;
let chefe: Actor;
let editor: Actor;
let leitor: Actor;

const get = (as: Actor | null) => call(orcamento.GET, 'GET', { path: '/api/studio/orcamento', as });
const post = (body: unknown, as: Actor | null) => call(kill.POST, 'POST', { path: '/api/studio/orcamento/kill-switch', body, as });
const reserve = (amountUsd: number, over: Record<string, unknown> = {}) =>
  budgetGate(app.db).reserve({
    taskId: 'editorial_draft', taskClass: 'essential', lane: 'text', provider: 'anthropic', model: 'anthropic/claude-sonnet-5.5', escalation: false, amountUsd, at: app.clock.now, ...over,
  } as any);

beforeAll(async () => {
  app = await makeApp();
  [admin, chefe, editor, leitor] = [await app.actor('admin'), await app.actor('editor_chefe'), await app.actor('editor'), await app.actor('leitor')];
}, 120_000);
afterAll(async () => {
  await app.close();
});

describe('GET /api/studio/orcamento', () => {
  it('acesso: sem sessão 401; só senha MFA_REQUIRED; editor e leitor 403; admin e editor-chefe leem', async () => {
    expect((await get(null)).status).toBe(401);
    expect((await get(await app.passwordOnly('admin'))).body.error.code).toBe('MFA_REQUIRED');
    expect((await get(editor)).status).toBe(403);
    expect((await get(leitor)).status).toBe(403);
    expect((await get(admin)).status).toBe(200);
    expect((await get(chefe)).status).toBe(200);
  });

  it('mês zerado: teto 150 (único), verbas da política de PRODUÇÃO, reserva 24, escalonamento 15, degraus 105/120/126/150 e kill switch desligado', async () => {
    const r = await get(admin);
    expect(r.body.data).toMatchObject({
      mes: '2026-11', tetoUsd: 150, tetoUnico: true, gastoUsd: 0, restanteUsd: 150, reservasAbertas: 0, reservasPendentes: 0,
      composicaoUsd: { modelops: 0, openbotRelatado: 0, openbotEmCurso: 0 },
      reservaAuditoriaUsd: { usado: 0, limite: 24 }, escalonamentoUsd: { usado: 0, limite: 15 },
      // DP-116: texto todo na Anthropic (verba 126); OpenRouter/openai sem verba
      porProvedorUsd: { openai: { usado: 0, limite: 0 }, anthropic: { usado: 0, limite: 126 }, deepseek: { usado: 0, limite: 0 } },
      degrausUsd: { premium: 105, naoEssencial: 120, essencial: 126, reserva: 150 },
      taxasDeRecargaUsd: 0, killSwitch: { global: { engaged: false }, routes: [] },
    });
    expect(budgetConfig().capMicro).toBe(150_000_000);
  });

  it('reflete o ledger persistido: reserva aberta e pendente contam; comprometido vale o custo real', async () => {
    const a = await reserve(10);
    const b = await reserve(4);
    expect(a.ok && b.ok).toBe(true);
    await budgetGate(app.db).markPending((b as any).reservationId, 'timeout', app.clock.now);
    await budgetGate(app.db).commit((a as any).reservationId, 6.5, app.clock.now);
    const r = (await get(admin)).body.data;
    expect(r).toMatchObject({ gastoUsd: 10.5, restanteUsd: 139.5, reservasAbertas: 0, reservasPendentes: 1 });
    expect(r.porProvedorUsd.anthropic.usado).toBe(10.5);
    expect(await app.db.$count(schema.budgetReservations)).toBe(2); // duas reservas (uma conciliada, uma pendente)
  });
});

describe('POST /api/studio/orcamento/kill-switch', () => {
  it('só admin (orcamento:update); editor-chefe, editor e leitor 403; sem sessão 401; só senha MFA_REQUIRED; nada gravado', async () => {
    const body = { acionar: true, motivo: 'teste de acesso ao kill switch' };
    expect((await post(body, null)).status).toBe(401);
    expect((await post(body, await app.passwordOnly('admin'))).body.error.code).toBe('MFA_REQUIRED');
    for (const as of [chefe, editor, leitor]) expect((await post(body, as)).status).toBe(403);
    expect(await app.db.$count(schema.budgetKillSwitch)).toBe(0);
  });

  it('entrada estrita: motivo obrigatório (≥ 5), escopo só global ou route:<nome>, campo extra recusado', async () => {
    for (const bad of [{ acionar: true }, { acionar: true, motivo: 'abc' }, { acionar: 'sim', motivo: 'motivo valido' }, { acionar: true, motivo: 'motivo valido', escopo: 'tudo' }, { acionar: true, motivo: 'motivo valido', extra: 1 }, { acionar: true, motivo: 'motivo valido', escopo: 'route:../x' }]) {
      const r = await post(bad, admin);
      expect(r.status, JSON.stringify(bad)).toBe(400);
    }
    expect(await app.db.$count(schema.budgetKillSwitch)).toBe(0);
  });

  it('acionar global: gravado com o usuário e o motivo; auditado; o portão recusa nova reserva; liberar/conciliar continuam; desligar volta ao normal', async () => {
    const on = await post({ acionar: true, motivo: 'gasto anômalo detectado' }, admin);
    expect(on.status).toBe(200);
    expect(on.body.data.global).toMatchObject({ engaged: true, reason: 'gasto anômalo detectado', actor: admin.id });
    expect((await get(admin)).body.data.killSwitch.global.engaged).toBe(true);
    expect(await reserve(1)).toMatchObject({ ok: false, reason: 'kill_switch' });
    const open = (await app.db.select().from(schema.budgetReservations)).find((e) => e.state === 'pendente')!;
    expect((await budgetGate(app.db).commit(open.id, 3, app.clock.now, 'gen-conciliacao')).ok).toBe(true);
    const logs = (await app.db.select().from(schema.auditLog)).filter((l) => l.action === 'orcamento.kill_switch_acionado');
    expect(logs).toMatchObject([{ actorId: admin.id, resource: 'orcamento', detalhe: { escopo: 'global', motivo: 'gasto anômalo detectado' } }]);
    const off = await post({ acionar: false, motivo: 'causa corrigida e conferida' }, admin);
    expect(off.body.data.global.engaged).toBe(false);
    expect((await reserve(1)).ok).toBe(true);
    expect((await app.db.select().from(schema.auditLog)).some((l) => l.action === 'orcamento.kill_switch_desligado')).toBe(true);
    // a linha do escopo guarda o estado vigente (e o autor); o histórico completo fica no audit_log, que é append-only
    expect(await app.db.$count(schema.budgetKillSwitch)).toBe(1);
    expect((await app.db.select().from(schema.auditLog)).filter((l) => l.action.startsWith('orcamento.kill_switch')).length).toBe(2);
  });

  it('SONDA: se a auditoria falha, a parada NÃO muda (mesma transação) e a resposta é um erro claro; sem auditoria não há parada', async () => {
    await app.db.execute(sql`CREATE FUNCTION ln_teste_falha_auditoria() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'falha simulada da auditoria'; END; $$ LANGUAGE plpgsql`);
    await app.db.execute(sql`CREATE TRIGGER ln_teste_falha_auditoria BEFORE INSERT ON audit_log FOR EACH ROW WHEN (NEW.action LIKE 'orcamento.kill_switch%') EXECUTE FUNCTION ln_teste_falha_auditoria()`);
    try {
      const antes = await app.db.$count(schema.budgetKillSwitch);
      const r = await post({ acionar: true, motivo: 'parada com auditoria quebrada' }, admin);
      expect(r.status).toBe(500);
      expect(r.body.error.code).toBe('KILL_SWITCH_NOT_APPLIED');
      expect(r.body.error.message).toMatch(/NÃO foi alterada/);
      expect(await app.db.$count(schema.budgetKillSwitch)).toBe(antes); // nada gravado
      expect((await get(admin)).body.data.killSwitch.global.engaged).toBe(false);
      expect((await reserve(1)).ok).toBe(true); // o gateway segue funcionando: a parada não ficou pela metade
      // desligar também é atômico com a auditoria: com a parada ligada por fora e a auditoria quebrada, desligar falha e a parada continua
      await app.db.execute(sql`INSERT INTO budget_kill_switch (scope, active, reason) VALUES ('global', true, 'ligada por fora para o teste') ON CONFLICT (scope) DO UPDATE SET active = true`);
      const off = await post({ acionar: false, motivo: 'tentativa de desligar sem auditoria' }, admin);
      expect(off.status).toBe(500);
      expect((await get(admin)).body.data.killSwitch.global.engaged).toBe(true);
      await app.db.execute(sql`UPDATE budget_kill_switch SET active = false WHERE scope = 'global'`);
    } finally {
      await app.db.execute(sql`DROP TRIGGER ln_teste_falha_auditoria ON audit_log`);
      await app.db.execute(sql`DROP FUNCTION ln_teste_falha_auditoria()`);
    }
    // com a auditoria de volta, a mesma chamada funciona e deixa as duas coisas (parada e auditoria)
    const ok = await post({ acionar: true, motivo: 'parada com auditoria saudável' }, admin);
    expect(ok.status).toBe(200);
    expect((await app.db.select().from(schema.auditLog)).filter((l) => l.action === 'orcamento.kill_switch_acionado' && (l.detalhe as { motivo?: string })?.motivo === 'parada com auditoria saudável')).toHaveLength(1);
    await post({ acionar: false, motivo: 'fim do teste da sonda' }, admin);
  });

  it('parada por rota aparece no estado (e o histórico mantém as duas mudanças)', async () => {
    const r = await post({ escopo: 'route:economy', acionar: true, motivo: 'rota economy instável' }, admin);
    expect(r.body.data.routes).toMatchObject([{ route: 'economy', reason: 'rota economy instável', actor: admin.id }]);
    const r2 = await post({ escopo: 'route:economy', acionar: false, motivo: 'rota economy estável' }, admin);
    expect(r2.body.data.routes).toEqual([]);
  });
});

describe('gateway de modelos sobre o ledger persistente', () => {
  const QUALIFIED = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'openai-text-review', 'openai-text-review-alt'];
  const callOf = async (over: Partial<GatewayCall> = {}): Promise<GatewayCall> => ({
    task: 'editorial_draft', dataClasses: ['public'], unpublished: false, mode: 'simulation', qualifiedModelIds: QUALIFIED, zdrVerifiedModelIds: [], now: app.clock.now,
    messages: [{ role: 'user', content: 'teste' }],
    estimate: { promptTokens: 1000, cacheWriteTokens: 0, cacheReadTokens: 0, maxOutputTokens: 500, uncertain: false },
    ...(await killFlags(app.db)), ...over,
  });
  const policy = () => validatePolicy(policyRaw).policy!;

  it('caminho feliz: reserva e conciliação ficam gravadas no PostgreSQL (e contam no mês)', async () => {
    const client = new SimulatedOpenRouterClient();
    const antes = await app.db.$count(schema.budgetReservations);
    const out = await callModel({ policy: policy(), gate: budgetGate(app.db), client }, await callOf());
    expect(out.status).toBe('ok');
    const novas = (await app.db.select().from(schema.budgetReservations)).slice(antes);
    expect(novas).toHaveLength(1);
    expect(novas[0]!.route).toBe('economy'); // rota da política registrada para auditoria
    expect(novas[0]!.state).toBe('conciliada');
    expect(novas[0]!.generationId).toBe((out as { response: { id: string } }).response.id); // prova da cobrança: id da geração no provedor
  });

  it('com a parada global ativa o gateway NÃO chama o modelo: lê a parada do banco sozinho (sem o chamador informar), nenhuma reserva nova, nada gasto', async () => {
    await post({ acionar: true, motivo: 'parada de emergência do teste' }, admin);
    const client = new SimulatedOpenRouterClient();
    const antes = await app.db.$count(schema.budgetReservations);
    const out = await callModel({ policy: policy(), gate: budgetGate(app.db), client }, await callOf({ killGlobal: false, killedRoutes: [] }));
    expect(out).toMatchObject({ status: 'blocked', reason: 'kill_global' });
    // defesa em profundidade: mesmo reservando direto no portão, a parada global recusa
    expect(await reserve(1)).toMatchObject({ ok: false, reason: 'kill_switch' });
    expect(client.calls.length).toBe(0);
    expect(await app.db.$count(schema.budgetReservations)).toBe(antes);
    await post({ acionar: false, motivo: 'fim do teste de parada' }, admin);
    expect((await callModel({ policy: policy(), gate: budgetGate(app.db), client }, await callOf())).status).toBe('ok');
  });

  it('parada de rota vem do banco para o roteador, sem o chamador informar (a rota economy fica bloqueada, as outras não)', async () => {
    await post({ escopo: 'route:economy', acionar: true, motivo: 'rota economy parada no teste' }, admin);
    const client = new SimulatedOpenRouterClient();
    const out = await callModel({ policy: policy(), gate: budgetGate(app.db), client }, await callOf({ killGlobal: false, killedRoutes: [] }));
    expect(out).toMatchObject({ status: 'blocked', reason: 'kill_route' });
    expect(client.calls.length).toBe(0);
    await post({ escopo: 'route:economy', acionar: false, motivo: 'rota economy liberada' }, admin);
  });
});

describe('conciliação e taxa de compra persistidas', () => {
  it('pendente conciliado grava a geração; refill_fee é gravada e fica fora do teto', async () => {
    const { reconcilePending } = await import('@ln/modelops');
    const policy = validatePolicy(policyRaw).policy!;
    const r = await reserve(3);
    const id = (r as { reservationId: string }).reservationId;
    await budgetGate(app.db).markPending(id, 'timeout', app.clock.now);
    const out = await reconcilePending({ policy, gate: budgetGate(app.db), client: new SimulatedOpenRouterClient() }, id, async () => ({ kind: 'charged', costUsd: 2, generationId: 'gen-777' }), app.clock.now);
    expect(out).toBe('committed');
    const commit = (await app.db.select().from(schema.budgetReservations)).find((e) => e.id === id)!;
    expect(commit).toMatchObject({ state: 'conciliada', generationId: 'gen-777', actualMicrousd: 2_000_000 });
    const antes = (await budgetGate(app.db).snapshot(app.clock.now)).totalMicro;
    await budgetGate(app.db).recordRefillFee(10, app.clock.now);
    expect((await app.db.select().from(schema.budgetRefillFees)).some((e) => e.amountMicrousd === 10_000_000)).toBe(true);
    expect((await budgetGate(app.db).snapshot(app.clock.now)).totalMicro).toBe(antes); // fora do teto (DP-11)
  });
});

// L-13: UM teto de US$ 150 para os dois ledgers (budget_* do modelops e openbot_cost_entries do OpenBot), conferido dos dois lados.
describe('teto único: modelops + OpenBot (L-13)', () => {
  let app2: Awaited<ReturnType<typeof makeApp>>;
  let adm: Actor;
  beforeAll(async () => {
    app2 = await makeApp();
    adm = await app2.actor('admin');
  }, 120_000);
  afterAll(async () => {
    await app2.close();
  });
  const res = (amountUsd: number, over: Record<string, unknown> = {}) =>
    budgetGate(app2.db).reserve({ taskId: 'editorial_draft', taskClass: 'essential', lane: 'text', provider: 'anthropic', model: 'claude-sonnet-5-5', escalation: false, amountUsd, at: app2.clock.now, ...over } as any);
  const deps = async (): Promise<OpenBotDeps> => ({
    queue: new PgLeaseQueue(app2.db as any), ledger: new PgCostLedger(app2.db as any, app2.deps.now), health: new PgHealthStore(app2.db as any), callbacks: new PgCallbackStore(app2.db as any),
    secrets: () => [], flags: () => openbotFlagsFrom({ overrides: { openbotDispatch: true }, kill: false }), now: app2.deps.now,
    externalSpendMicro: externalSpendForOpenbot(app2.db as any, app2.deps.now),
  });
  const dispatch = async (key: string, maxCostMicro: number) =>
    dispatchTask(await deps(), { id: 'teste', permissions: [OPENBOT_PERMISSIONS.dispatch] }, { kind: 'editorial_draft', profileId: 'writer_pontos', refId: key, idempotencyKey: key, dataClass: 'public', maxCostMicro });

  it('custo relatado e tarefa em curso do OpenBot entram no total de /api/studio/orcamento; o BudgetGate recusa o que passaria do degrau/teto', async () => {
    const q = new PgLeaseQueue(app2.db as any);
    const t = (await q.enqueue({ kind: 'editorial_draft', profileId: 'writer_pontos', refId: 'art-l13', idempotencyKey: 'l13-a', dataClass: 'public', maxCostMicro: 15_000_000 }, app2.clock.now)).task;
    await new PgCostLedger(app2.db as any, app2.deps.now).record({ executionId: 'l13-e1', taskId: t.id, leaseId: 'l1', model: 'm', generationIds: ['g'], promptTokens: 1, completionTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costMicro: 90_000_000 }, 150_000_000, app2.clock.now);
    let d = (await call(orcamento.GET, 'GET', { path: '/api/studio/orcamento', as: adm })).body.data;
    expect(d).toMatchObject({ tetoUsd: 150, gastoUsd: 105, restanteUsd: 45, composicaoUsd: { modelops: 0, openbotRelatado: 90, openbotEmCurso: 15 } });
    expect((await res(18)).ok).toBe(true); // 105 + 18 = 123 <= 126 (degrau essencial)
    expect(await res(6)).toMatchObject({ ok: false, reason: 'step_ceiling' }); // 129 > 126: recusado por causa do gasto do OpenBot
    d = (await call(orcamento.GET, 'GET', { path: '/api/studio/orcamento', as: adm })).body.data;
    expect(d).toMatchObject({ gastoUsd: 123, restanteUsd: 27, composicaoUsd: { modelops: 18, openbotRelatado: 90, openbotEmCurso: 15 } });
    expect(d.porProvedorUsd.anthropic.usado).toBe(18); // a verba por provedor é só do modelops
  });

  it('o despacho do OpenBot soma o gasto do modelops (e as próprias tarefas em curso): o que não cabe no teto único é recusado', async () => {
    // agregado 123: sobram 27; uma tarefa de 30 não cabe, uma de 27 cabe
    const no = await dispatch('l13-b', 30_000_000);
    expect(no.status).toBe(409);
    expect((no.body as any).error.code).toBe('BUDGET_EXHAUSTED');
    expect((await dispatch('l13-c', 27_000_000)).status).toBe(201);
    // a nova tarefa em curso (27) já conta dos dois lados: agregado 150, nada mais cabe em nenhum dos dois
    expect((await dispatch('l13-d', 1)).status).toBe(409);
    expect(await res(0.01, { taskId: 'wf08_correction', taskClass: 'reserve' })).toMatchObject({ ok: false });
    const d = (await call(orcamento.GET, 'GET', { path: '/api/studio/orcamento', as: adm })).body.data;
    expect(d).toMatchObject({ gastoUsd: 150, restanteUsd: 0, composicaoUsd: { modelops: 18, openbotRelatado: 90, openbotEmCurso: 42 } });
  });

  it('sem conseguir ler o gasto de fora, o OpenBot NÃO despacha (falha fechada)', async () => {
    const broken = { ...(await deps()), externalSpendMicro: async () => { throw new Error('banco fora'); } };
    const r = await dispatchTask(broken, { id: 'teste', permissions: [OPENBOT_PERMISSIONS.dispatch] }, { kind: 'editorial_draft', profileId: 'writer_pontos', refId: 'l13-e', idempotencyKey: 'l13-e', dataClass: 'public', maxCostMicro: 1 });
    expect(r.status).toBe(503);
    expect((r.body as any).error.code).toBe('BUDGET_UNAVAILABLE');
  });
});

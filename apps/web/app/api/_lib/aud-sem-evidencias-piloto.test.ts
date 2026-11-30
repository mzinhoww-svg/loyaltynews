/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON e linhas MOCK da prova */
/**
 * Prova independente (auditoria fase 01, 29/11/2026) dos itens SEM EVIDENCIAS S71 (leitura do piloto)
 * e S72 (importacao do leitor 2 e planilha). Banco PGlite em memoria, rotas reais; nada em producao.
 *
 * Limite declarado: a TELA do Studio (server actions) e a rota GET /studio/piloto/planilha usam
 * `next/headers` e nao sao chamaveis neste teste de rota; aqui se provam a API que as alimenta e a
 * composicao da planilha (mesmas funcoes usadas pela rota). A rota HTTP real e coberta por
 * e2e/studio-y3-piloto-planilha.spec.ts, nao executado nesta prova.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleArticle } from '@ln/editorial/testing';
import { PILOT_CSV_COLUMNS } from '@ln/openbot';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { PgPilotRowStore } from '@ln/workers/openbot-pg';
import { call, makeApp, type Actor } from './testkit';
import { dispatchEditorial as d } from './editorial';
import * as linhasRoute from '../studio/openbot/piloto/linhas/route';
import { COLUNAS_EXTRAS, linhasDaAmostra, planilhaCsv } from '../../../lib/studio/piloto-planilha';
import { validarFolha } from '../../../lib/studio/piloto-importacao';

const S = (p: string) => `/api/studio/editorial${p}`;
const OK = { fatosNasEvidencias: true, tom: true, nadaInventado: true };
const MATERIAS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10'] as const;
const LEITOR2 = ['a1', 'a4', 'a6', 'a9'] as const;

let app: Awaited<ReturnType<typeof makeApp>>;
let store: PgEditorialStore;
let rows: PgPilotRowStore;
let admin: Actor;
let revisor: Actor;

const leitura = (materia: string, achados: unknown[], veredito: 'aprovado' | 'bloqueado' = 'aprovado', leitor = 1, as: Actor = admin) =>
  call(d, 'POST', { path: S(`/piloto/${materia}/leitura`), body: { leitor, achados, checklist: OK, veredito }, as });

beforeAll(async () => {
  app = await makeApp();
  store = new PgEditorialStore(app.db);
  rows = new PgPilotRowStore(app.db);
  [admin, revisor] = [await app.actor('admin'), await app.actor('revisor')];

  for (const m of MATERIAS) await store.putArticle(sampleArticle(`art-${m}`, { status: 'aprovado' }));

  // Linhas finais do piloto (como o OpenBot grava): uma de rascunho e uma de revisao para a1.
  const base = {
    kind: 'editorial_draft', article_id: 'art-a1', source_id: 'mock-ri', account: 'claude', declared_model: 'MOCK', prompt_version: 'editorial-0.3',
    ended_at: '2026-11-23T12:05:00.000Z', attempt: 1, outcome: 'completed', packet_chars: 1200, tokens_measured: false, published_attempt: false,
    tarifada_api_call: false, secret_in_log: false, tool_outside_contract: false,
  };
  await rows.upsert({ ...base, task_id: 'mock-a1-draft', stage: 'draft', started_at: '2026-11-23T12:00:00.000Z', output_valid: true } as never);
  await rows.upsert({
    ...base, task_id: 'mock-a1-review', stage: 'review', started_at: '2026-11-23T12:10:00.000Z', gate_verdict: 'approved', gate_reasons: ['ok'],
    cross_provider_ok: true, output_valid: true, notes: '=MOCK nota',
  } as never);

  // Mapa das 10 materias do piloto (feito uma vez; e imutavel).
  const mapa = Object.fromEntries(MATERIAS.map((m) => [m, `art-${m}`]));
  const r = await call(d, 'POST', { path: S('/piloto/mapa'), body: mapa, as: admin });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
}, 180_000);
afterAll(async () => {
  await app.close();
});

describe('S71 - leitura do piloto', () => {
  it('mapa das 10 materias + leitura do leitor 1: tela/API gravam achados e o fechamento conta lidas e altas', async () => {
    // Uma alta em a1: obriga veredito bloqueado e vira "nao sustentado" na planilha.
    const r1 = await leitura('a1', [{ trecho: 'a taxa e de 3%', tipo: 'numero', gravidade: 'alta', evidenciaId: 'ev_1' }], 'bloqueado');
    expect(r1.status, JSON.stringify(r1.body)).toBe(201);
    for (const m of MATERIAS.filter((x) => x !== 'a1')) {
      expect((await leitura(m, [])).status, m).toBe(201);
    }

    // Repetir a leitura da mesma materia/leitor nao sobrescreve (imutavel).
    expect((await leitura('a2', [])).status).toBe(409);

    const lista = await call(d, 'GET', { path: S('/piloto'), as: admin });
    expect(lista.status).toBe(200);
    expect(lista.body.items).toHaveLength(10);
    expect(lista.body.items.every((i: any) => String(i.articleId).startsWith('art-'))).toBe(true);
    expect(lista.body.items.find((i: any) => i.materia === 'a1')).toMatchObject({
      articleId: 'art-a1', estado: 'leitor1_registrou', leituras: { leitor1: true, leitor2: false },
    });
    expect(lista.body.fechamento).toMatchObject({ lidas: 10, altas: 1, medias: 0, baixas: 0 });

    // Auditoria append-only guarda o mapa e as leituras.
    const log = await store.listAudit();
    expect(log.filter((e) => e.action === 'piloto.mapped')).toHaveLength(10);
    expect(log.filter((e) => e.action === 'piloto.leitura').map((e) => e.target).sort()).toEqual(MATERIAS.map((m) => `${m}:1`).sort());
    expect(JSON.parse(log.find((e) => e.action === 'piloto.leitura' && e.target === 'a1:1')!.detail!)).toMatchObject({ materia: 'a1', leitor: 1, altas: 1 });

    // A leitura tambem alimenta a linha final do piloto (parada), nao so a tela.
    expect((await rows.all()).find((r) => r.task_id === 'mock-a1-review')).toMatchObject({ unsupported_facts: 1, unsupported_high: 1 });
  }, 90_000);
});

describe('S72 - importacao do leitor 2 e planilha', () => {
  it('importa a folha do leitor 2 (a1/a4/a6/a9) sem vazar trecho/nota; o painel passa a lida e registra divergencia', async () => {
    const folha = [
      'materia,trecho,tipo,gravidade,evidencia_id,nota,fatos_nas_evidencias,tom,nada_inventado,veredito',
      'a1,SEGREDO trecho do QA 3,nome,media,ev_1,NOTA SECRETA,sim,sim,sim,aprovado',
      'a4,,,,,,sim,sim,sim,aprovado',
      'a6,,,,,,sim,sim,sim,aprovado',
      'a9,,,,,,sim,sim,sim,aprovado',
    ].join('\n');
    const v = validarFolha(folha);
    if (!v.ok) {
      expect(v.ok, v.erro).toBe(true);
      return;
    }

    const sha = 'c'.repeat(64);
    const arquivo = { nome: 'folha-qa3.csv', sha256: sha, linhas: v.linhas.length };
    const reg = await call(d, 'POST', { path: S('/piloto/importacao/registro'), body: { arquivo, leitor2Nome: 'QA 3', materias: [...LEITOR2] }, as: admin });
    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    // Mesmo hash: idempotente; hash diferente para materia ja coberta: recusado.
    expect((await call(d, 'POST', { path: S('/piloto/importacao/registro'), body: { arquivo, leitor2Nome: 'QA 3', materias: [...LEITOR2] }, as: admin })).status).toBe(200);
    expect((await call(d, 'POST', { path: S('/piloto/importacao/registro'), body: { arquivo: { ...arquivo, sha256: 'd'.repeat(64) }, leitor2Nome: 'QA 3', materias: [...LEITOR2] }, as: admin })).status).toBe(409);

    // Revisor nao importa; admin importa.
    expect((await call(d, 'POST', { path: S('/piloto/importacao'), body: { arquivo, leitor2Nome: 'QA 3', leituras: v.leituras }, as: revisor })).status).toBe(403);
    const imp = await call(d, 'POST', { path: S('/piloto/importacao'), body: { arquivo, leitor2Nome: 'QA 3', leituras: v.leituras }, as: admin });
    expect(imp.status, JSON.stringify(imp.body)).toBe(201);
    expect(imp.body.importadas).toHaveLength(4);
    expect(imp.body.importadas.find((x: any) => x.materia === 'a1')).toMatchObject({ unsupportedFacts: 1, medias: 1, altas: 0 });
    expect(JSON.stringify(imp.body)).not.toContain('SEGREDO');
    expect(JSON.stringify(imp.body)).not.toContain('NOTA SECRETA');
    // Reimportar a mesma folha: recusado, sem duplicar.
    expect((await call(d, 'POST', { path: S('/piloto/importacao'), body: { arquivo, leitor2Nome: 'QA 3', leituras: v.leituras }, as: admin })).status).toBe(409);

    const l2 = await call(d, 'GET', { path: S('/piloto/a1/leituras'), as: admin });
    expect(l2.status).toBe(200);
    expect(l2.body.ocultas).toBe(0);
    expect(l2.body.leituras.find((x: any) => x.leitor === 2)).toMatchObject({
      origem: 'importacao', leitor2Nome: 'QA 3', arquivo: { sha256: sha, linhas: 4 },
    });
    const lista = await call(d, 'GET', { path: S('/piloto'), as: admin });
    for (const m of LEITOR2) {
      expect(lista.body.items.find((i: any) => i.materia === m)).toMatchObject({ estado: 'lida', leituras: { leitor1: true, leitor2: true } });
    }
    expect(lista.body.fechamento.divergencias).toContain('a1');

    const log = await store.listAudit();
    expect(log.find((e) => e.action === 'piloto.folha_recebida')).toMatchObject({ target: sha, userId: admin.id });
    expect(log.filter((e) => e.action === 'piloto.importado')).toHaveLength(1);
  }, 90_000);

  it('planilha: mesmas funcoes da rota geram CSV com 31 colunas do piloto + 7 extras, leitura 1/2 e neutralizacao de formula', async () => {
    const lin = await call(linhasRoute.GET as never, 'GET', { path: '/api/studio/openbot/piloto/linhas', as: admin });
    expect(lin.status, JSON.stringify(lin.body)).toBe(200);
    expect(lin.body.items.map((x: any) => x.task_id)).toContain('mock-a1-review');

    const materias = (await call(d, 'GET', { path: S('/piloto'), as: admin })).body.items;
    const leituras: Record<string, any[]> = {};
    for (const m of materias) {
      if (!m.articleId) continue;
      leituras[m.materia] = (await call(d, 'GET', { path: S(`/piloto/${m.materia}/leituras`), as: admin })).body.leituras;
    }
    const medidas = linhasDaAmostra(lin.body.items, lin.body.sampleStartedAt);
    const csv = planilhaCsv(medidas, materias, leituras, lin.body.sampleStartedAt);

    const linhas = csv.trim().split('\n');
    if (linhas[0]!.startsWith('#')) linhas.shift();
    const cab = linhas[0]!.split(',');
    expect(cab.slice(0, PILOT_CSV_COLUMNS.length)).toEqual([...PILOT_CSV_COLUMNS]);
    expect(cab.slice(PILOT_CSV_COLUMNS.length)).toEqual([...COLUNAS_EXTRAS]);

    const reviewLine = linhas.find((l) => l.startsWith('mock-a1-review,'))!;
    const review = Object.fromEntries(cab.map((c, i) => [c, reviewLine.split(',')[i] ?? '']));
    expect(review).toMatchObject({
      task_id: 'mock-a1-review',
      materia: 'a1',
      unsupported_facts: '1',
      unsupported_high: '1',
      leitor1_veredito: 'bloqueado',
      leitor2_veredito: 'aprovado',
      leitor2_unsupported_medium: '1',
      leitor2_origem: 'importacao',
      notes: "'=MOCK nota", // formula neutralizada
    });
    const draftLine = linhas.find((l) => l.startsWith('mock-a1-draft,'))!;
    const draft = Object.fromEntries(cab.map((c, i) => [c, draftLine.split(',')[i] ?? '']));
    expect(draft.unsupported_facts).toBe(''); // leitura nao vai para a linha de rascunho
  }, 90_000);
});

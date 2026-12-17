import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { NOTA_VERSAO } from '@ln/editorial';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { call, makeApp } from '../_lib/testkit';
import { dispatchEditorial as d } from '../_lib/editorial';
import { REAVALIACAO_AUDIT_ACAO } from '../_lib/editorial/reavaliacao';

// Fila de revisão das barradas reavaliadas (17/12/2026): leitura com indicadores, decisões em lote somente-acréscimo e auditadas.
let app: Awaited<ReturnType<typeof makeApp>>;
let store: PgEditorialStore;
let admin: Awaited<ReturnType<typeof app.actor>>;
let revisor: Awaited<ReturnType<typeof app.actor>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let comercial: Awaited<ReturnType<typeof app.actor>>;
const S = (p: string) => `/api/studio/editorial${p}`;

async function linha(id: string, nota: number, faixa: string, proposta: string, editoria: string, motivo: string) {
  const record = {
    original: { articleId: id, titulo: `Título ${id}`, url: `https://x.com.br/${id}`, sourceId: 'passageiro-de-primeira', fonte: 'Passageiro de Primeira', publicadoNaFonte: '2026-12-16T00:00:00Z', blockers: ['unanchored'] },
    nota: { secundarias: ['pontos'], provisoria: false, antiga: false, justificativa: 'fidelidade 30/30', oportunidade: 'mudanca_regra', empresas: ['Itaú'], tags: ['milhas'] },
  };
  await app.db.execute(sql`INSERT INTO editorial_reavaliacao (article_id, versao, at, nota, faixa, proposta, editoria, source_id, motivo_original, record)
    VALUES (${id}, ${NOTA_VERSAO}, now(), ${nota}, ${faixa}, ${proposta}, ${editoria}, 'passageiro-de-primeira', ${motivo}, ${JSON.stringify(record)}::json)`);
}

beforeAll(async () => {
  app = await makeApp();
  store = new PgEditorialStore(app.db);
  [admin, revisor, editor, comercial] = [await app.actor('admin'), await app.actor('revisor'), await app.actor('editor'), await app.actor('comercial')];
  await linha('r1', 88, 'alta', 'reentrada', 'bancos', 'sem_ancora');
  await linha('r2', 65, 'relevante', 'revisao', 'pontos', 'antiga');
  await linha('r3', 45, 'monitoramento', 'monitorar', 'travel', 'fora_do_tema');
}, 120_000);
afterAll(async () => { await app.close(); });

describe('rotas /reavaliacao', () => {
  it('RBAC: sem sessão 401, comercial barrado; editor lê mas não decide', async () => {
    expect((await call(d, 'GET', { path: S('/reavaliacao') })).status).toBe(401);
    expect((await call(d, 'GET', { path: S('/reavaliacao'), as: comercial })).status).toBe(403);
    expect((await call(d, 'GET', { path: S('/reavaliacao'), as: editor })).status).toBe(200);
    expect((await call(d, 'POST', { path: S('/reavaliacao/decisao'), body: { articleIds: ['r1'], decisao: 'aprovar' }, as: editor })).status).toBe(403);
  });
  it('lista por nota com indicadores e filtros', async () => {
    const r = await call(d, 'GET', { path: S('/reavaliacao'), as: revisor });
    expect(r.status).toBe(200);
    expect(r.body.items.map((i: { articleId: string }) => i.articleId)).toEqual(['r1', 'r2', 'r3']);
    expect(r.body.indicadores).toMatchObject({ total: 3, porFaixa: { alta: 1, relevante: 1, monitoramento: 1 }, porMotivo: { sem_ancora: 1 } });
    expect(r.body.items[0]).toMatchObject({ titulo: 'Título r1', editoria: 'bancos', secundarias: ['pontos'], decisao: null });
    const f = await call(d, 'GET', { path: S('/reavaliacao'), query: { faixa: 'relevante' }, as: revisor });
    expect(f.body.items.map((i: { articleId: string }) => i.articleId)).toEqual(['r2']);
  });
  it('decisão em lote: grava, audita, ignora id desconhecido e a mais recente vale', async () => {
    const r = await call(d, 'POST', { path: S('/reavaliacao/decisao'), body: { articleIds: ['r1', 'r2', 'nao-existe'], decisao: 'aprovar' }, as: revisor });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ registradas: 2, ignoradas: ['nao-existe'] });
    await call(d, 'POST', { path: S('/reavaliacao/decisao'), body: { articleIds: ['r2'], decisao: 'monitorar', motivo: 'esperar confirmação oficial' }, as: admin });
    const l = await call(d, 'GET', { path: S('/reavaliacao'), as: revisor });
    const por = Object.fromEntries(l.body.items.map((i: { articleId: string; decisao: string | null }) => [i.articleId, i.decisao]));
    expect(por).toEqual({ r1: 'aprovar', r2: 'monitorar', r3: null });
    expect(l.body.indicadores.porDecisao).toMatchObject({ aprovar: 1, monitorar: 1, pendente: 1 });
    const pend = await call(d, 'GET', { path: S('/reavaliacao'), query: { decisao: 'pendente' }, as: revisor });
    expect(pend.body.items.map((i: { articleId: string }) => i.articleId)).toEqual(['r3']);
    const aud = (await store.listAudit()).filter((a) => a.action === REAVALIACAO_AUDIT_ACAO);
    expect(aud).toHaveLength(3);
  });
  it('decisão inválida é 400', async () => {
    expect((await call(d, 'POST', { path: S('/reavaliacao/decisao'), body: { articleIds: [], decisao: 'aprovar' }, as: admin })).status).toBe(400);
    expect((await call(d, 'POST', { path: S('/reavaliacao/decisao'), body: { articleIds: ['r1'], decisao: 'publicar' }, as: admin })).status).toBe(400);
  });
  it('exportar devolve todas as linhas (sem o teto de 100 da tela), com a decisão vigente', async () => {
    const r = await call(d, 'GET', { path: S('/reavaliacao/exportar'), as: revisor });
    expect(r.status).toBe(200);
    expect(r.body.items.map((i: { articleId: string }) => i.articleId)).toEqual(['r1', 'r2', 'r3']);
    expect(r.body.items[0]).toMatchObject({ titulo: 'Título r1', secundarias: 'pontos', empresas: 'Itaú', decisao: 'aprovar', proposta: 'reentrada' });
    expect((await call(d, 'GET', { path: S('/reavaliacao/exportar'), as: comercial })).status).toBe(403);
  });
});

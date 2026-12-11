/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// L-04b: identidade de serviço do OpenBot no Studio. Assinatura HMAC do corpo com segredo próprio; escopo mínimo (ler fila, despublicar com motivo).
// Testes negativos por rota: sem segredo no servidor (404), sem assinatura, assinatura errada, fora da janela, ação trocada, sessão humana não vale.
// Banco PGlite de teste; dados MOCK; sem rede.
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { signBody } from '@ln/openbot';
import { makeApp } from '../../_lib/testkit';
import { OPENBOT_SERVICE_ACTOR } from '../../_lib/editorial/servico-openbot';
import { setMetricsSourceForTest } from '../../_lib/social/metrics';
import * as servico from './[...path]/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let admin: Awaited<ReturnType<typeof app.actor>>;
const SECRET = 'sec_' + 'f00dcafe'.repeat(6);
const OUTRO = 'sec_' + 'deadbeef'.repeat(6);
const BASE = 'http://localhost:3000/api/servico/openbot';

async function pedir(rota: string, corpo: unknown, opts: { secret?: string | null; ts?: number; cookie?: string; body?: string } = {}) {
  const body = opts.body ?? JSON.stringify(corpo);
  const ts = opts.ts ?? app.clock.now.getTime();
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (opts.secret !== null) {
    headers['x-ln-timestamp'] = String(ts);
    headers['x-ln-signature'] = signBody(opts.secret ?? SECRET, ts, body);
  }
  if (opts.cookie) headers.cookie = opts.cookie;
  const res = await servico.POST(new Request(`${BASE}/${rota}`, { method: 'POST', headers, body }));
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}

async function artigo(id: string, status: 'rascunho' | 'publicado' | 'corrigido' | 'despublicado') {
  await app.db.insert(schema.articles).values({
    id, slug: `slug-${id}`, titulo: `MOCK ${id}`, editoria: 'pontos', status, resumo: 'Resumo curto.', corpo: 'Corpo MOCK.', publicadoEm: status === 'rascunho' ? null : new Date('2026-12-01T10:00:00Z'),
  });
}

beforeAll(async () => {
  app = await makeApp({ publicacaoPortal: true });
  admin = await app.actor('admin');
  await artigo('pub-1', 'publicado');
  await artigo('pub-2', 'publicado');
  await artigo('cor-1', 'corrigido');
  await artigo('ras-1', 'rascunho');
}, 120_000);
afterAll(async () => app.close());
beforeEach(() => { process.env.LN_OPENBOT_STUDIO_HMAC_SECRET = SECRET; });
afterEach(() => { delete process.env.LN_OPENBOT_STUDIO_HMAC_SECRET; delete process.env.LN_OPENBOT_STUDIO_HMAC_SECRET_PREVIOUS; });

const status = async (id: string) => (await app.db.select().from(schema.articles).where(eq(schema.articles.id, id)))[0]!.status;

describe('autenticação (testes negativos por rota)', () => {
  for (const [rota, corpo] of [['fila', { acao: 'fila' }], ['despublicacao', { acao: 'despublicar', articleId: 'pub-2', motivo: 'motivo de teste suficiente' }], ['metricas', { acao: 'metricas' }]] as const) {
    it(`${rota}: sem segredo no servidor a rota não existe (404)`, async () => {
      delete process.env.LN_OPENBOT_STUDIO_HMAC_SECRET;
      expect((await pedir(rota, corpo)).status).toBe(404);
    });
    it(`${rota}: sem assinatura, com segredo errado, ou fora da janela = 401`, async () => {
      expect((await pedir(rota, corpo, { secret: null })).status).toBe(401);
      expect((await pedir(rota, corpo, { secret: OUTRO })).status).toBe(401);
      expect((await pedir(rota, corpo, { ts: app.clock.now.getTime() - 10 * 60_000 })).status).toBe(401);
    });
    it(`${rota}: sessão humana de admin sem assinatura não autentica`, async () => {
      expect((await pedir(rota, corpo, { secret: null, cookie: admin.cookie })).status).toBe(401);
    });
  }
  it('assinatura de um corpo não vale para outro corpo', async () => {
    const ts = app.clock.now.getTime();
    const lido = JSON.stringify({ acao: 'fila' });
    const res = await servico.POST(new Request(`${BASE}/despublicacao`, {
      method: 'POST', headers: { 'x-ln-timestamp': String(ts), 'x-ln-signature': signBody(SECRET, ts, lido) },
      body: JSON.stringify({ acao: 'despublicar', articleId: 'pub-2', motivo: 'motivo de teste suficiente' }),
    }));
    expect(res.status).toBe(401);
    expect(await status('pub-2')).toBe('publicado');
  });
  it('ação do corpo diferente da rota = 422, sem efeito', async () => {
    const r = await pedir('despublicacao', { acao: 'fila' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('WRONG_ACTION');
  });
  it('segredo anterior (rotação) ainda vale', async () => {
    process.env.LN_OPENBOT_STUDIO_HMAC_SECRET = OUTRO;
    process.env.LN_OPENBOT_STUDIO_HMAC_SECRET_PREVIOUS = SECRET;
    expect((await pedir('fila', { acao: 'fila' })).status).toBe(200);
  });
  it('rota fora do escopo não existe', async () => {
    expect((await pedir('publicacao', { acao: 'publicar' })).status).toBe(404);
  });
});

describe('escopo', () => {
  it('fila: lista metadados por estado, sem corpo', async () => {
    const r = await pedir('fila', { acao: 'fila', status: ['publicado'] });
    expect(r.status).toBe(200);
    const ids = r.body.data.map((x: any) => x.id).sort();
    expect(ids).toEqual(['pub-1', 'pub-2']);
    expect(r.body.data[0]).not.toHaveProperty('corpo');
  });
  it('despublicar: exige motivo; publicado → despublicado com transição e trilha da identidade de serviço', async () => {
    expect((await pedir('despublicacao', { acao: 'despublicar', articleId: 'pub-1', motivo: 'curto' })).status).toBe(400);
    const r = await pedir('despublicacao', { acao: 'despublicar', articleId: 'pub-1', motivo: 'Fonte retirou o comunicado do ar.' });
    expect(r.status).toBe(200);
    expect(await status('pub-1')).toBe('despublicado');
    const [t] = await app.db.select().from(schema.articleTransitions).where(eq(schema.articleTransitions.articleId, 'pub-1'));
    expect(t).toMatchObject({ de: 'publicado', para: 'despublicado', actorId: OPENBOT_SERVICE_ACTOR, nota: 'Fonte retirou o comunicado do ar.' });
  });
  it('corrigido também despublica; rascunho e já despublicado são recusados (409)', async () => {
    expect((await pedir('despublicacao', { acao: 'despublicar', articleId: 'cor-1', motivo: 'Erro grave confirmado pela fonte.' })).status).toBe(200);
    expect((await pedir('despublicacao', { acao: 'despublicar', articleId: 'ras-1', motivo: 'Tentativa fora do escopo permitido.' })).status).toBe(409);
    expect((await pedir('despublicacao', { acao: 'despublicar', articleId: 'pub-1', motivo: 'Segunda tentativa repetida aqui.' })).status).toBe(409);
    expect(await status('ras-1')).toBe('rascunho');
  });
  it('versão esperada diferente = 409 sem efeito', async () => {
    const r = await pedir('despublicacao', { acao: 'despublicar', articleId: 'pub-2', motivo: 'Motivo com versão errada.', versaoEsperada: 99 });
    expect(r.status).toBe(409);
    expect(await status('pub-2')).toBe('publicado');
  });
});

describe('métricas', () => {
  afterEach(() => setMetricsSourceForTest(undefined));
  it('conta publicadas por janela, editoria e estado; LinkedIn não configurado não inventa número', async () => {
    setMetricsSourceForTest(null);
    const r = await pedir('metricas', { acao: 'metricas' });
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(d.linkedin).toEqual({ status: 'nao_configurada' });
    expect(d.portal.porEstado.rascunho).toBe(1);
    expect(d.portal.ultimos30dias.total).toBe(d.portal.porEstado.publicado + (d.portal.porEstado.corrigido ?? 0));
    expect(d.portal.ultimos30dias.porEditoria.pontos).toBe(d.portal.ultimos30dias.total);
    expect(JSON.stringify(d)).not.toContain('Corpo MOCK');
    expect(d.custoDoMes).toMatchObject({ tetoMicro: 150_000_000, agregadoMicro: 0 });
  });
  it('LinkedIn vem da fonte de leitura; falha vira indisponível', async () => {
    setMetricsSourceForTest({ read: async () => ({ status: 'ok' }) as any });
    expect((await pedir('metricas', { acao: 'metricas' })).body.data.linkedin.status).toBe('ok');
    setMetricsSourceForTest({ read: async () => { throw new Error('x'); } });
    expect((await pedir('metricas', { acao: 'metricas' })).body.data.linkedin).toEqual({ status: 'indisponivel' });
  });
  it('corpo com campo extra é recusado', async () => {
    expect((await pedir('metricas', { acao: 'metricas', extra: 1 })).status).toBe(400);
  });
});

// L-15: retirada de item coletado pelo Studio. POST /api/studio/editorial/collected/withdraw, mesma função de domínio do comando do operador
// (withdrawCollected). Só chefia (admin, editor-chefe), com MFA; auditada (audit_log da rota e editorial_audit com ator e motivo).
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { INBOX_FINDING, RAW_TEXT_ACTION, type ArticleRecord } from '@ln/editorial';
import { sampleArticle } from '@ln/editorial/testing';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { call, makeApp } from '../_lib/testkit';
import { dispatchEditorial as d } from '../_lib/editorial';

let app: Awaited<ReturnType<typeof makeApp>>;
let store: PgEditorialStore;
let admin: Awaited<ReturnType<typeof app.actor>>;
let chefe: Awaited<ReturnType<typeof app.actor>>;
let editor: Awaited<ReturnType<typeof app.actor>>;
let revisor: Awaited<ReturnType<typeof app.actor>>;
let leitor: Awaited<ReturnType<typeof app.actor>>;
let comercial: Awaited<ReturnType<typeof app.actor>>;

const P = '/api/studio/editorial/collected/withdraw';

const caixa = (id: string, sourceId: string, url: string): ArticleRecord => ({
  articleId: id, editoria: 'pontos', status: 'rascunho', blockers: [], reviews: [], recheckCount: 0, updatedAt: '2026-11-21T00:00:00.000Z',
  findings: [{ code: INBOX_FINDING, message: 'item coletado' }],
  evidences: [{ id: `ev-${id}`, sourceId, url, canonicalUrl: url, fetchedAt: '2026-11-21T00:00:00.000Z', contentSha256: 'a'.repeat(64), title: 'Título coletado', text: 'Texto coletado', publishedAt: null, suspicious: false, suspiciousReasons: [] }],
});
const texto = async (id: string) => (await store.getArticle(id))!.evidences[0]!.text;

beforeAll(async () => {
  app = await makeApp();
  store = new PgEditorialStore(app.db);
  [admin, chefe, editor, revisor, leitor, comercial] = [
    await app.actor('admin'), await app.actor('editor_chefe'), await app.actor('editor'), await app.actor('revisor'), await app.actor('leitor'), await app.actor('comercial'),
  ];
  await store.putArticle(caixa('cx-1', 'mestre-das-milhas', 'https://mestre.example/post-1'));
  await store.putArticle(caixa('cx-2', 'mestre-das-milhas', 'https://mestre.example/post-2'));
  await store.putArticle(caixa('cx-3', 'abemf', 'https://www.abemf.example/nota?utm_source=x'));
  // matéria já redigida da mesma fonte: a retirada não toca
  await store.putArticle(sampleArticle('redigida', { evidences: [{ ...caixa('x', 'mestre-das-milhas', 'https://mestre.example/post-9').evidences[0]! }] }));
}, 120_000);
afterAll(async () => {
  await app.close();
});

describe('autenticação, MFA e papel (negativos)', () => {
  const corpo = { fonte: 'mestre-das-milhas', confirmar: true, motivo: 'Pedido do titular do site.' };
  it('sem sessão 401; só senha 403 MFA_REQUIRED', async () => {
    expect((await call(d, 'POST', { path: P, body: corpo })).status).toBe(401);
    const solo = await app.passwordOnly('editor_chefe');
    const r = await call(d, 'POST', { path: P, body: corpo, as: solo });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('MFA_REQUIRED');
  });
  it('editor, revisor, leitor e comercial: 403 FORBIDDEN, e nada é apagado nem auditado', async () => {
    for (const quem of [editor, revisor, leitor, comercial]) {
      const r = await call(d, 'POST', { path: P, body: corpo, as: quem });
      expect(r.status, quem.email).toBe(403);
      expect(r.body.error.code).toBe('FORBIDDEN');
    }
    expect(await texto('cx-1')).toBe('Texto coletado');
    expect((await store.listAudit()).some((a) => a.action === RAW_TEXT_ACTION)).toBe(false);
    expect(await app.db.select().from(schema.auditLog).where(eq(schema.auditLog.action, 'editorial.collected.withdraw'))).toEqual([]);
  });
});

describe('simulação e retirada', () => {
  it('entrada inválida 400: sem alvo, dois alvos, http, fonte com maiúscula, campo estranho, retirada sem motivo', async () => {
    for (const body of [
      {}, { fonte: 'a', url: 'https://x.example/a' }, { url: 'http://x.example/a' }, { fonte: 'Mestre' }, { fonte: 'a', tudo: true },
      { fonte: 'mestre-das-milhas', confirmar: true }, { fonte: 'mestre-das-milhas', confirmar: true, motivo: 'ok' },
    ]) {
      expect((await call(d, 'POST', { path: P, body, as: chefe })).status, JSON.stringify(body)).toBe(400);
    }
    expect(await texto('cx-1')).toBe('Texto coletado');
  });
  it('simulação (sem confirmar) só conta: nada muda e o domínio não audita apagamento', async () => {
    const r = await call(d, 'POST', { path: P, body: { fonte: 'mestre-das-milhas' }, as: chefe });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ alvo: { fonte: 'mestre-das-milhas' }, itens: 2, confirmado: false });
    expect(await texto('cx-1')).toBe('Texto coletado');
    expect((await store.listAudit()).some((a) => a.action === RAW_TEXT_ACTION)).toBe(false);
  });
  it('editor-chefe retira por fonte com motivo: só a caixa de pautas, auditado com ator e motivo', async () => {
    const r = await call(d, 'POST', { path: P, body: { fonte: 'mestre-das-milhas', confirmar: true, motivo: 'Pedido de retirada do site.' }, as: chefe });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ alvo: { fonte: 'mestre-das-milhas' }, itens: 2, confirmado: true });
    for (const id of ['cx-1', 'cx-2']) {
      const a = (await store.getArticle(id))!;
      expect(a.evidences[0]).toMatchObject({ text: '', title: '' });
    }
    expect(await texto('cx-3')).toBe('Texto coletado');
    expect((await store.getArticle('redigida'))!.evidences[0]!.text).toBe('Texto coletado');
    const dom = (await store.listAudit()).filter((a) => a.action === RAW_TEXT_ACTION);
    expect(dom).toHaveLength(1);
    expect(dom[0]).toMatchObject({ userId: chefe.id, target: 'collector' });
    expect(dom[0]!.detail).toContain('alvo: fonte mestre-das-milhas');
    expect(dom[0]!.detail).toContain('motivo: Pedido de retirada do site.');
    const rota = await app.db.select().from(schema.auditLog).where(and(eq(schema.auditLog.action, 'editorial.collected.withdraw'), eq(schema.auditLog.actorId, chefe.id)));
    expect(rota.length).toBeGreaterThanOrEqual(2); // simulação e retirada
  });
  it('admin retira por endereço (mesma página sem www e sem rastreamento); repetir não casa nada', async () => {
    const r = await call(d, 'POST', { path: P, body: { url: 'https://abemf.example/nota', confirmar: true, motivo: 'Pedido do autor da página.' }, as: admin });
    expect(r.body).toEqual({ alvo: { url: 'https://abemf.example/nota' }, itens: 1, confirmado: true });
    expect(await texto('cx-3')).toBe('');
    const outra = await call(d, 'POST', { path: P, body: { url: 'https://abemf.example/nota', confirmar: true, motivo: 'Pedido do autor da página.' }, as: admin });
    expect(outra.body.itens).toBe(0);
  });
});

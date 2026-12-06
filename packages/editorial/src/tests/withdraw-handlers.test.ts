// L-15: handler de retirada de item coletado (Studio). RBAC do domínio (só chefia, com MFA), entrada fechada e a mesma função do comando
// do operador (withdrawCollected), agora com ator e motivo na auditoria. O comando (sem ator) continua gravando a auditoria como antes.
import { describe, expect, it } from 'vitest';
import { InMemoryEditorialStore, type ArticleRecord } from '../api/store';
import type { Actor, HandlerCtx } from '../api/common';
import { withdrawCollectedItems } from '../api/withdraw-handlers';
import { RAW_TEXT_ACTION, withdrawCollected } from '../factory/raw-text';
import { INBOX_FINDING } from '../factory/inbox';

const NOW = new Date('2026-11-24T10:00:00Z');
const user = (role: string, mfa = true): Actor => ({ userId: `u-${role}`, roles: [role], mfa });
const ctx = (actor: Actor | null, store: InMemoryEditorialStore): HandlerCtx => ({ actor, store, now: () => NOW, newId: () => 'id' });

const caixa = (id: string, sourceId = 'mestre-das-milhas'): ArticleRecord => ({
  articleId: id, editoria: 'pontos', status: 'rascunho', blockers: [], reviews: [], recheckCount: 0, updatedAt: '2026-11-21T00:00:00.000Z',
  findings: [{ code: INBOX_FINDING, message: 'item coletado' }],
  evidences: [{ id: `ev-${id}`, sourceId, url: `https://x.example/${id}`, canonicalUrl: `https://x.example/${id}`, fetchedAt: '2026-11-21T00:00:00.000Z', contentSha256: 'a'.repeat(64), title: 'T', text: 'Texto', publishedAt: null, suspicious: false, suspiciousReasons: [] }],
});

async function loja() {
  const s = new InMemoryEditorialStore();
  await s.putArticle(caixa('a'));
  await s.putArticle(caixa('b', 'abemf'));
  return s;
}

describe('withdrawCollectedItems: RBAC do domínio', () => {
  it('sem ator 401, sem MFA 401, e editor, revisor, leitor e comercial 403: nada muda', async () => {
    const s = await loja();
    const corpo = { fonte: 'mestre-das-milhas', confirmar: true, motivo: 'Pedido de retirada.' };
    expect((await withdrawCollectedItems(ctx(null, s), corpo)).status).toBe(401);
    const semMfa = await withdrawCollectedItems(ctx(user('admin', false), s), corpo);
    expect(semMfa.status).toBe(401);
    expect(JSON.stringify(semMfa.body)).toContain('MFA_REQUIRED');
    for (const r of ['editor', 'revisor', 'leitor', 'comercial']) expect((await withdrawCollectedItems(ctx(user(r), s), corpo)).status, r).toBe(403);
    expect((await s.getArticle('a'))!.evidences[0]!.text).toBe('Texto');
    expect(await s.listAudit()).toEqual([]);
  });
  it('chefia simula e retira; motivo obrigatório para retirar; auditoria com ator e motivo', async () => {
    const s = await loja();
    const chefe = ctx(user('editor_chefe'), s);
    expect((await withdrawCollectedItems(chefe, { fonte: 'mestre-das-milhas', confirmar: true })).status).toBe(400);
    expect((await withdrawCollectedItems(chefe, { fonte: 'mestre-das-milhas' })).body).toEqual({ alvo: { fonte: 'mestre-das-milhas' }, itens: 1, confirmado: false });
    expect(await s.listAudit()).toEqual([]);
    const r = await withdrawCollectedItems(chefe, { fonte: 'mestre-das-milhas', confirmar: true, motivo: 'Pedido do site.' });
    expect(r).toEqual({ status: 200, body: { alvo: { fonte: 'mestre-das-milhas' }, itens: 1, confirmado: true } });
    expect((await s.getArticle('a'))!.evidences[0]!.text).toBe('');
    expect((await s.getArticle('b'))!.evidences[0]!.text).toBe('Texto');
    const [a] = await s.listAudit();
    expect(a).toMatchObject({ userId: 'u-editor_chefe', action: RAW_TEXT_ACTION, target: 'collector' });
    expect(a!.detail).toBe('pedido de retirada; evidências: 1; alvo: fonte mestre-das-milhas; motivo: Pedido do site.');
    expect((await withdrawCollectedItems(ctx(user('admin'), s), { url: 'https://x.example/b', confirmar: true, motivo: 'Pedido do autor.' })).body).toMatchObject({ itens: 1 });
  });
  it('comando do operador (sem ator): auditoria igual à de antes', async () => {
    const s = await loja();
    expect(await withdrawCollected(s, NOW, { sourceId: 'abemf' })).toBe(1);
    expect(await s.listAudit()).toEqual([{ at: NOW.toISOString(), userId: null, action: RAW_TEXT_ACTION, target: 'collector', detail: 'pedido de retirada; evidências: 1' }]);
  });
});

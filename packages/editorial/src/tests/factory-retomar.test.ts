import { test } from 'vitest';
import assert from 'node:assert/strict';
import { InMemoryEditorialStore } from '../api/store';
import { SourceRegistry } from '../sources/registry';
import { InMemoryAuditLog } from '../pipeline/stages';
import { runFactory } from '../factory/run';
import type { Collector } from '../collector/collector';
import type { Evidence, Source } from '../types';
import { MOCK_SOURCE } from '../../fixtures/mock-web.mock';
import { reviewSource, setSourceEnabled } from '../api/source-handlers';
import type { Actor } from '../api/handlers';

// Recuperação de barradas (17/12/2026): a aprovada por pessoa na fila de reavaliação entra antes das novas, ocupa vaga e passa pelo modelo.
const NOW = new Date('2026-12-17T12:00:00Z');
const VER = { level: 'lido', researchedBy: 'ln-editorial-engineer', robots: 'permitido', robotsNote: 'MOCK', termsExcerpt: null, termsFetchedAt: null, consultedAt: null, imageRightsNote: 'não informado', notes: 'MOCK' } as const;
const ok = (s: Source): Source => ({ ...s, enabled: false, termsStatus: 'pending', urlVerified: false, robotsRespected: true, paywall: 'none', verification: VER });
const ev = (sourceId: string, path: string, publishedAt: string, tier?: 'secondary'): Evidence => ({
  id: `ev_${path}`, sourceId, url: `https://${sourceId}.example/${path}`, canonicalUrl: `https://${sourceId}.example/${path}`, fetchedAt: NOW.toISOString(),
  contentSha256: path.padEnd(64, '0'), title: `Título ${path}`, text: `Texto distinto da matéria ${path} `.repeat(20), publishedAt, suspicious: false, suspiciousReasons: [],
  ...(tier ? { sourceTier: tier } : {}),
});

test('retomada vai primeiro, pula os filtros sem modelo e entra na triagem; a nova fica para depois quando só há uma vaga', async () => {
  const sala = ok({ ...MOCK_SOURCE, id: 'sala', kind: 'press_room', host: 'sala.example', feedUrl: 'https://sala.example/feed' });
  const collector = { collectFeed: async () => ({ evidences: [ev('sala', 'nova', '2026-12-17T10:00:00Z')], skipped: [] }) } as unknown as Collector;
  const chamadas: string[] = [];
  const gateway = { invoke: async (r: { task?: string; jobId?: string }) => { chamadas.push(String(r.task ?? '')); return { ok: false as const, refusal: 'budget_exhausted' as const, detail: 'teste' }; } };
  const store = new InMemoryEditorialStore(); const registry = new SourceRegistry([sala]);
  const chefe: Actor = { userId: 'chefe', roles: ['editor_chefe'], mfa: true }; const admin: Actor = { userId: 'admin', roles: ['admin'], mfa: true };
  const ctx = (actor: Actor) => ({ actor, store, sources: registry, now: () => NOW, newId: () => 'id' });
  assert.equal((await reviewSource(ctx(chefe), { sourceId: 'sala', termsStatus: 'approved', termsNote: 'Termos oficiais lidos pelo revisor responsável.', urlVerified: true, robotsChecked: true, paywall: 'none' })).status, 200);
  assert.equal((await setSourceEnabled(ctx(admin), { sourceId: 'sala', enabled: true })).status, 200);
  // barrada antiga (mais de 7 dias), aprovada por pessoa: sem a retomada o filtro de atualidade a barraria de novo
  const antiga = ev('sala', 'antiga', '2026-11-01T00:00:00Z');
  const rep = await runFactory({ store, registry, collector, gateway: gateway as never, audit: new InMemoryAuditLog(), flags: { editorialCollector: true, editorialPipeline: true }, now: () => NOW },
    { maxArticles: 1, maxAgeDays: 7, retomar: [{ articleId: 'art_antiga', editoria: 'bancos', evidences: [antiga] }] });
  assert.equal(rep.articles.length, 1);
  assert.equal(rep.articles[0]!.articleId, 'art_antiga');
  assert.equal(rep.articles[0]!.retomada, true);
  assert.deepEqual(rep.articles[0]!.stages, ['triage']);
  assert.equal(rep.stale.length, 0);
  assert.equal(rep.deferred.length, 1, 'a nova fica para a próxima vaga');
  const aud = (await store.listAudit()).find((a) => a.target === 'art_antiga');
  assert.match(aud?.detail ?? '', /retomada da reavaliação/);
});

test('blog retomado sem página oficial ganha o aviso blog_unconfirmed para a revisão', async () => {
  const blog = ok({ ...MOCK_SOURCE, id: 'blog', kind: 'blog', host: 'blog.example', feedUrl: 'https://blog.example/feed' });
  const collector = { collectFeed: async () => ({ evidences: [], skipped: [] }) } as unknown as Collector;
  const gateway = { invoke: async () => ({ ok: false as const, refusal: 'budget_exhausted' as const, detail: 'teste' }) };
  const store = new InMemoryEditorialStore();
  const rep = await runFactory({ store, registry: new SourceRegistry([blog]), collector, gateway: gateway as never, audit: new InMemoryAuditLog(), flags: { editorialCollector: true, editorialPipeline: true }, now: () => NOW },
    { retomar: [{ articleId: 'art_blog', editoria: 'pontos', evidences: [ev('blog', 'post', '2026-12-16T00:00:00Z', 'secondary')] }] });
  assert.equal(rep.articles[0]!.retomada, true);
  assert.ok(rep.articles[0]!.findings.some((f) => f.startsWith('blog_unconfirmed')));
});

test('acervo (semColeta): roda só as retomadas, sem chamar o coletor', async () => {
  const sala = ok({ ...MOCK_SOURCE, id: 'sala', kind: 'press_room', host: 'sala.example', feedUrl: 'https://sala.example/feed' });
  let coletas = 0;
  const collector = { collectFeed: async () => { coletas++; return { evidences: [ev('sala', 'nova', '2026-12-17T10:00:00Z')], skipped: [] }; } } as unknown as Collector;
  const gateway = { invoke: async () => ({ ok: false as const, refusal: 'budget_exhausted' as const, detail: 'teste' }) };
  const store = new InMemoryEditorialStore();
  const rep = await runFactory({ store, registry: new SourceRegistry([sala]), collector, gateway: gateway as never, audit: new InMemoryAuditLog(), flags: { editorialCollector: true, editorialPipeline: true }, now: () => NOW },
    { semColeta: true, maxArticles: 1, retomar: [{ articleId: 'art_acervo', editoria: 'pontos', evidences: [ev('sala', 'velha', '2026-10-01T00:00:00Z')] }] });
  assert.equal(coletas, 0);
  assert.deepEqual(rep.sources, []);
  assert.deepEqual(rep.articles.map((a) => a.articleId), ['art_acervo']);
  assert.equal(rep.articles[0]!.retomada, true);
});

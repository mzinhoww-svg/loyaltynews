import { test } from 'vitest';
import assert from 'node:assert/strict';
import { PRIORIDADE_POR_TIPO, sourcePriority } from '../sources/priority';
import { SEED_SOURCES } from '../sources/seed';

test('prioridade: setor primeiro, governo por último, desconhecido no fim', () => {
  assert.equal(sourcePriority({ kind: 'loyalty_program' }), 1);
  assert.equal(sourcePriority({ kind: 'press_room' }), 1);
  assert.equal(sourcePriority({ kind: 'regulator' }), 2);
  assert.equal(sourcePriority({ kind: 'blog' }), 3);
  assert.equal(sourcePriority({ kind: 'government' }), 4);
  assert.equal(sourcePriority(undefined), 5);
  assert.ok(Math.max(...Object.values(PRIORIDADE_POR_TIPO)) === PRIORIDADE_POR_TIPO.government);
});

test('Câmara e Senado ficam com a prioridade mínima no cadastro', () => {
  for (const id of ['camara-noticias', 'senado-noticias']) {
    const s = SEED_SOURCES.find((x) => x.id === id);
    assert.ok(s, id);
    assert.equal(sourcePriority(s), 4, id);
  }
});

import { InMemoryEditorialStore } from '../api/store';
import { SourceRegistry } from '../sources/registry';
import { InMemoryAuditLog } from '../pipeline/stages';
import { runFactory } from '../factory/run';
import type { Collector } from '../collector/collector';
import type { Evidence, Source } from '../types';
import { MOCK_SOURCE } from '../../fixtures/mock-web.mock';
import { reviewSource, setSourceEnabled } from '../api/source-handlers';
import type { Actor } from '../api/handlers';

const NOW = new Date('2026-11-25T12:00:00Z');
const VER = { level: 'lido', researchedBy: 'ln-editorial-engineer', robots: 'permitido', robotsNote: 'MOCK', termsExcerpt: null, termsFetchedAt: null, consultedAt: null, imageRightsNote: 'não informado', notes: 'MOCK' } as const;
const ok = (s: Source): Source => ({ ...s, enabled: false, termsStatus: 'pending', urlVerified: false, robotsRespected: true, paywall: 'none', verification: VER });
const ev = (sourceId: string, path: string, publishedAt: string): Evidence => ({
  id: `ev_${path}`, sourceId, url: `https://${sourceId}.example/${path}`, canonicalUrl: `https://${sourceId}.example/${path}`, fetchedAt: NOW.toISOString(),
  contentSha256: path.padEnd(64, '0'), title: `Título ${path}`, text: `Texto distinto da matéria ${path} `.repeat(20), publishedAt, suspicious: false, suspiciousReasons: [],
});

test('fila da Fábrica: com uma vaga, a sala de imprensa entra antes do governo, mesmo com o item do governo mais recente', async () => {
  const press = ok({ ...MOCK_SOURCE, id: 'sala', kind: 'press_room', host: 'sala.example', feedUrl: 'https://sala.example/feed' });
  const gov = ok({ ...MOCK_SOURCE, id: 'camara', kind: 'government', host: 'camara.example', feedUrl: 'https://camara.example/feed' });
  const evidences: Record<string, Evidence[]> = {
    camara: [ev('camara', 'gov-novo', '2026-11-25T11:00:00Z')],
    sala: [ev('sala', 'press-antigo', '2026-11-24T09:00:00Z')],
  };
  const collector = { collectFeed: async (s: Source) => ({ evidences: evidences[s.id] ?? [], skipped: [] }) } as unknown as Collector;
  const gateway = { invoke: async () => ({ ok: false as const, refusal: 'budget_exhausted' as const, detail: 'teste' }) };
  const store = new InMemoryEditorialStore(); const registry = new SourceRegistry([gov, press]);
  const chefe: Actor = { userId: 'chefe', roles: ['editor_chefe'], mfa: true }; const admin: Actor = { userId: 'admin', roles: ['admin'], mfa: true };
  for (const id of ['camara', 'sala']) {
    const ctx = (actor: Actor) => ({ actor, store, sources: registry, now: () => NOW, newId: () => 'id' });
    assert.equal((await reviewSource(ctx(chefe), { sourceId: id, termsStatus: 'approved', termsNote: 'Termos oficiais lidos pelo revisor responsável.', urlVerified: true, robotsChecked: true, paywall: 'none' })).status, 200);
    assert.equal((await setSourceEnabled(ctx(admin), { sourceId: id, enabled: true })).status, 200);
  }
  const rep = await runFactory({
    store, registry, collector, gateway: gateway as never,
    audit: new InMemoryAuditLog(), flags: { editorialCollector: true, editorialPipeline: true }, now: () => NOW,
  }, { maxArticles: 1 });
  assert.equal(rep.articles.length, 1);
  assert.equal(rep.articles[0]!.sourceId, 'sala');
  assert.equal(rep.deferred.length, 1, 'o item do governo fica para depois');
});

test('DP-133: o CADE (regulador) vai para o fim da fila; os demais reguladores seguem no nível 2', () => {
  assert.equal(sourcePriority({ id: 'cade', kind: 'regulator' }), 4);
  assert.equal(sourcePriority({ id: 'anatel', kind: 'regulator' }), 2);
  assert.equal(sourcePriority({ kind: 'regulator' }), 2);
});

test('refino das editorias (17/12/2026): blogs de milhas à frente da imprensa geral, sem virar fonte oficial (nível ≤ 2)', () => {
  assert.equal(sourcePriority({ kind: 'blog', id: 'passageiro-de-primeira' }), 2.5);
  assert.equal(sourcePriority({ kind: 'blog', id: 'melhores-cartoes' }), 2.5);
  assert.equal(sourcePriority({ kind: 'trade_media', id: 'panrotas' }), 3);
  assert.ok(sourcePriority({ kind: 'blog', id: 'mestre-das-milhas' }) > 2);
});

import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import type { Db } from '@ln/auth';
import { SEED_SOURCES, SourceRegistry, effectiveSource, eligibility, setSourceEnabled } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { APROVACOES, aplicarAprovacoes, type AprovacaoFontes } from './fontes-aprovadas';

const registry = new SourceRegistry(SEED_SOURCES);
const ap = (ids: string[]): AprovacaoFontes[] => [{ ...APROVACOES[0]!, ids }];

describe('fontes aprovadas pelo proprietário (DP-125)', () => {
  it('habilita fonte sem estado no CMS, pelo caminho do Studio, e é idempotente', async () => {
    const t = await createTestDb();
    const store = new PgEditorialStore(t.db as unknown as Db);
    expect(await aplicarAprovacoes(store, ap(['bcb']), registry)).toEqual([{ sourceId: 'bcb', outcome: 'enabled' }]);
    const st = await store.getSourceState('bcb');
    expect(st?.review?.reviewer).toBe('proprietario-dp125');
    expect(eligibility(effectiveSource(registry.get('bcb')!, st)).ok).toBe(true);
    expect(await aplicarAprovacoes(store, ap(['bcb']), registry)).toEqual([]); // já tem estado: nada a fazer
    await t.client.close();
  });

  it('não reabilita fonte que alguém desabilitou no Studio', async () => {
    const t = await createTestDb();
    const store = new PgEditorialStore(t.db as unknown as Db);
    await aplicarAprovacoes(store, ap(['bcb']), registry);
    const ctx = { actor: { userId: 'chefe', roles: ['editor_chefe'], mfa: true }, store, now: () => new Date('2026-12-07T16:00:00Z'), newId: () => crypto.randomUUID(), sources: registry };
    expect((await setSourceEnabled(ctx, { sourceId: 'bcb', enabled: false })).status).toBe(200);
    expect(await aplicarAprovacoes(store, ap(['bcb']), registry)).toEqual([]);
    expect((await store.getSourceState('bcb'))?.enabled).toBe(false);
    await t.client.close();
  });

  it('id fora do cadastro é recusado; fonte retirada (desativada) nunca fica elegível', async () => {
    const t = await createTestDb();
    const store = new PgEditorialStore(t.db as unknown as Db);
    expect(await aplicarAprovacoes(store, ap(['nao-existe']), registry)).toMatchObject([{ outcome: 'refused' }]);
    for (const id of ['passagens-promo', 'accor-newsroom']) {
      const s = registry.get(id)!;
      expect(s.desativada?.decisao).toBe('DP-125');
      expect(eligibility({ ...s, enabled: true, termsStatus: 'approved', urlVerified: true, paywall: 'none' })).toMatchObject({ ok: false, reasons: ['source_retired'] });
    }
    await t.client.close();
  });

  it('toda fonte da lista DP-125 está no cadastro e não é a do pesquisador', () => {
    for (const id of APROVACOES.flatMap((a) => a.ids)) {
      expect(registry.get(id), id).toBeTruthy();
      expect(registry.get(id)!.verification?.researchedBy).not.toBe('proprietario-dp125');
    }
  });
});

describe('DP-125: as fontes novas passam pelo caminho do Studio', () => {
  it('cada fonte da lista é habilitada e fica elegível', async () => {
    const t = await createTestDb();
    const store = new PgEditorialStore(t.db as unknown as Db);
    const rows = await aplicarAprovacoes(store, APROVACOES, registry);
    expect(rows.map((r) => `${r.sourceId}:${r.outcome}${r.reason ? `(${r.reason})` : ''}`)).toEqual(APROVACOES.flatMap((a) => a.ids).map((id) => `${id}:enabled`));
    for (const id of APROVACOES.flatMap((a) => a.ids)) expect(eligibility(effectiveSource(registry.get(id)!, await store.getSourceState(id))).ok, id).toBe(true);
    await t.client.close();
  });
});

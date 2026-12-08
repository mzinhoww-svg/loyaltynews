import { describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { SEED_SOURCES, SourceRegistry, sourceFingerprint, type Source } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { ruleWatchStatus, ruleWatchTask } from './rule-watch';

async function habilitar(db: Db, ids: string[]) {
  const store = new PgEditorialStore(db);
  for (const id of ids) {
    const s = SEED_SOURCES.find((x) => x.id === id)!;
    await store.putSourceState({ sourceId: id, enabled: true, termsStatus: 'approved', urlVerified: true, paywall: 'none', updatedAt: '2026-12-01T00:00:00Z', updatedBy: 'admin',
      review: { reviewer: 'admin', at: '2026-12-01T00:00:00Z', termsStatus: 'approved', termsNote: '', urlVerified: true, robotsChecked: true, paywall: 'none', fingerprint: sourceFingerprint(s) } });
  }
}

const TXT = [
  'A transferência de pontos do parceiro para o programa segue a paridade de 1 ponto para 1 milha, salvo campanha.',
  'As milhas creditadas têm validade de 24 meses contados a partir da data do crédito na conta do participante.',
].join('\n');

describe('detector de mudança de regra (M1-6)', () => {
  it('só a partir das 4h de Brasília, uma leitura por página por dia; base na 1ª leitura; mudança registrada na seguinte', async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    await habilitar(db, ['latampass-regulamentos', 'livelo-programa']);
    let texto = TXT;
    const lidas: string[] = [];
    const collector = { collectUrl: async (s: Source, url: string) => {
      lidas.push(url);
      if (s.id === 'livelo-programa') return { skip: { url, code: 'robots_disallow', detail: '/regulamentos' } };
      return { evidence: { text: texto } };
    } };
    const task = ruleWatchTask({ db, collector: collector as never, registry: new SourceRegistry(SEED_SOURCES) });
    expect(await task.run(new Date('2026-12-08T06:00:00Z'))).toEqual({ foraDoHorario: 1 });
    expect(await task.run(new Date('2026-12-08T08:00:00Z'))).toMatchObject({ paginasLidas: 2, paginasNovas: 2, mudancas: 0, falhas: 1 });
    expect(lidas).toHaveLength(3);
    expect(await task.run(new Date('2026-12-08T09:00:00Z'))).toMatchObject({ paginasLidas: 0, jaLidasHoje: 3 });

    texto = TXT.replace('24 meses', '12 meses');
    expect(await task.run(new Date('2026-12-09T08:00:00Z'))).toMatchObject({ paginasLidas: 2, mudancas: 2 });
    const st = await ruleWatchStatus(db);
    expect(st.mudancas).toHaveLength(2);
    expect(st.mudancas[0]).toMatchObject({ sourceId: 'latampass-regulamentos', added: 1, removed: 1, topics: ['validade'] });
    expect(st.paginas.find((p) => p.sourceId === 'livelo-programa')).toMatchObject({ contentHash: null, lastError: 'robots_disallow: /regulamentos' });
    // a página não guarda o texto, só as impressões
    const [pg] = await t.db.select().from(schema.rulePages).limit(1);
    expect(JSON.stringify(pg)).not.toContain('meses contados');
  });
});

import { InMemoryEditorialStore, type ArticleRecord } from '@ln/editorial';
import { InMemoryUploadLedger, linkedinClaimKey } from '@ln/growth';
import { describe, expect, it } from 'vitest';
import { guardarMotivo, MAX_POR_VEZ, motivoKey, reconciliarLinkedIn } from './linkedin-pendencias';

const AGORA = new Date('2026-12-21T23:00:00Z');
const h = (n: number) => new Date(AGORA.getTime() - n * 3_600_000).toISOString();
const materia = (id: string, publicada: string, extra: Partial<ArticleRecord> = {}): ArticleRecord =>
  ({ articleId: id, editoria: 'travel', evidences: [], status: 'publicado', costMicroUsd: 0, updatedAt: publicada, publication: { publishedAt: publicada, receiptId: 'r', isMock: false }, ...extra }) as unknown as ArticleRecord;

async function cena(ms: ArticleRecord[]) {
  const store = new InMemoryEditorialStore();
  for (const m of ms) await store.putArticle(m);
  const ledger = new InMemoryUploadLedger();
  const postadas: string[] = [];
  const rodar = (now = AGORA) => reconciliarLinkedIn({ store, ledger, log: () => undefined, now: () => now, postar: async (a) => { postadas.push(a.articleId); await guardarMotivo(ledger, a.articleId, 'posted', now); } });
  return { ledger, postadas, rodar };
}

describe('pendências do LinkedIn', () => {
  it('matéria publicada sem registro (gancho perdido) é tentada uma vez só', async () => {
    const c = await cena([materia('a', h(5))]);
    await c.rodar(); await c.rodar();
    expect(c.postadas).toEqual(['a']);
  });
  it('fica de fora: recém-publicada, com mais de 3 dias, do acervo e simulada', async () => {
    const c = await cena([
      materia('nova', h(0.1)), materia('velha', h(80)), materia('acervo', h(5), { retroativa: { dataOriginal: h(900), origem: 'acervo' } }),
      materia('mock', h(5), { publication: { publishedAt: h(5), receiptId: 'r', isMock: true } as never }),
    ]);
    expect(await c.rodar()).toEqual({ olhadas: 0, tentadas: 0, restantes: 0 });
  });
  it('reserva já feita nunca vira segundo post; o registro que faltava é completado', async () => {
    const c = await cena([materia('ok', h(5)), materia('cortada', h(5))]);
    for (const id of ['ok', 'cortada']) await c.ledger.putIfAbsent(linkedinClaimKey(id), { imageId: 'x', at: h(5) });
    await c.ledger.putIfAbsent(`${linkedinClaimKey('ok')}:ok`, { imageId: 'urn', at: h(5) });
    await c.rodar();
    expect(c.postadas).toEqual([]);
    expect((await c.ledger.get(motivoKey('ok')))?.imageId).toBe('posted');
    expect((await c.ledger.get(motivoKey('cortada')))?.imageId).toBe('falhou:tentativa_interrompida');
  });
  it('motivo passageiro volta depois de 3 h; decisão sobre a matéria não volta; "duplicado" não apaga o que se sabia', async () => {
    const c = await cena([materia('foto', h(8)), materia('foto-agora', h(8)), materia('termo', h(8))]);
    await guardarMotivo(c.ledger, 'foto', 'sem_imagem', new Date(h(4)));
    await guardarMotivo(c.ledger, 'foto-agora', 'sem_imagem', new Date(h(1)));
    await guardarMotivo(c.ledger, 'termo', 'termo_proibido', new Date(h(7)));
    await guardarMotivo(c.ledger, 'termo', 'duplicado', new Date(h(1)));
    await c.rodar();
    expect(c.postadas).toEqual(['foto']);
    expect((await c.ledger.get(motivoKey('termo')))?.imageId).toBe('termo_proibido');
  });
  it('atrasadas saem aos poucos, das mais novas para as mais antigas', async () => {
    const c = await cena([5, 6, 7, 8, 9].map((n) => materia(`m${n}`, h(n))));
    expect(await c.rodar()).toEqual({ olhadas: 5, tentadas: MAX_POR_VEZ, restantes: 5 - MAX_POR_VEZ });
    expect(c.postadas).toEqual(['m5', 'm6', 'm7']);
    await c.rodar();
    expect(c.postadas).toHaveLength(5);
  });
});

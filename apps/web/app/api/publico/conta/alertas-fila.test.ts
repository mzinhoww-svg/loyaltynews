// LN 2027, Fase 3 (LN-3.06): fila de alertas. Verificar campanha no Studio enfileira quem segue o programa (origem ou destino) e/ou o
// tipo; dedupe (mesma campanha não volta); respeita alerta pausado e consentimento revogado; um e-mail por pessoa por dia; nada enviado.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { makeApp } from '../../_lib/testkit';
import { alertasDoDia, enfileirarAlertasDaCampanha } from '../../_lib/ln-alertas';

const ENV = { LN_CONTA_SEGREDO: 'segredo-de-teste-da-conta-ln-com-32-ou-mais' };
let app: Awaited<ReturnType<typeof makeApp>>;
const agora = new Date('2026-12-17T12:00:00Z');
beforeAll(async () => {
  app = await makeApp({ lnConta: true });
  const db = app.db;
  const t = new Date('2026-12-01T00:00:00Z');
  await db.insert(schema.lnPrograms).values([
    { id: 'p-livelo', slug: 'livelo', name: 'Livelo', kind: 'banco', status: 'publicado', updatedAt: t, publishedAt: t, published: {}, motorProgramId: 'livelo' },
    { id: 'p-smiles', slug: 'smiles', name: 'Smiles', kind: 'aerea', status: 'publicado', updatedAt: t, publishedAt: t, published: {}, motorProgramId: 'smiles' },
    { id: 'p-azul', slug: 'azul', name: 'Azul', kind: 'aerea', status: 'publicado', updatedAt: t, publishedAt: t, published: {}, motorProgramId: 'azul' },
  ]);
  const camp = (id: string, origin: string, destination: string, kind = 'transfer_bonus') => ({
    id, pairKey: `${kind}|${origin}|${destination}`, kind, origin, destination, beneficiary: null, bonusPct: 80, allPartners: false, flash: false,
    firstSeenAt: t, firstSeenPrecision: 'day', lastSeenAt: t, officialConfirmed: false, retroactive: false, label: `${origin} → ${destination}`,
    signalCount: 1, firstSourceId: 'redacao', firstUrl: 'https://fonte.example', status: 'vigente', score: 50, updatedAt: t,
  });
  await db.insert(schema.loyaltyCampaigns).values([camp('c1', 'livelo', 'smiles'), camp('c2', 'livelo', 'azul'), camp('c3', 'esfera', 'azul', 'points_purchase')]);
  const leitor = (id: string) => ({ id, email: `${id}@example.org`, etapa: 5, criadoEm: t, atualizadoEm: t });
  await db.insert(schema.lnLeitores).values([leitor('00000000-0000-4000-8000-000000000001'), leitor('00000000-0000-4000-8000-000000000002'), leitor('00000000-0000-4000-8000-000000000003'), leitor('00000000-0000-4000-8000-000000000004')]);
  const [a, b, c, d] = ['1', '2', '3', '4'].map((n) => `00000000-0000-4000-8000-00000000000${n}`) as [string, string, string, string];
  await db.insert(schema.lnAlertas).values([
    { id: 'a1', leitorId: a, programId: 'p-smiles', tipo: null, ativo: true, criadoEm: t },                 // segue o destino
    { id: 'a2', leitorId: b, programId: null, tipo: 'transfer_bonus', ativo: true, criadoEm: t },           // só o tipo
    { id: 'a3', leitorId: c, programId: 'p-livelo', tipo: 'points_purchase', ativo: true, criadoEm: t },    // programa certo, tipo errado
    { id: 'a4', leitorId: d, programId: 'p-livelo', tipo: null, ativo: false, criadoEm: t },                // pausado
  ]);
  const ok = (leitorId: string, aceito: boolean, em: Date) => ({ id: `${leitorId}-${aceito}`, leitorId, finalidade: 'alertas_campanhas', contextoId: '', aceito, textoVersao: 'v', textoExibido: 'x', origem: 'cadastro', criadoEm: em });
  await db.insert(schema.lnConsentimentos).values([ok(a, true, t), ok(b, true, t), ok(c, true, t), ok(d, true, t)]);
});
afterAll(async () => app.close());

describe('fila de alertas', () => {
  it('enfileira quem bate (programa de origem ou destino, tipo), ignora pausado e tipo diferente; dedupe', async () => {
    expect(await enfileirarAlertasDaCampanha(app.db, 'c1', agora)).toBe(2); // leitor 1 (Smiles) e leitor 2 (tipo)
    expect(await enfileirarAlertasDaCampanha(app.db, 'c1', agora)).toBe(0); // mesma campanha não volta
    expect(await enfileirarAlertasDaCampanha(app.db, 'c2', agora)).toBe(1); // só o tipo
    expect(await enfileirarAlertasDaCampanha(app.db, 'c3', agora)).toBe(0); // compra de pontos da Esfera: leitor 3 segue Livelo
  });

  it('um e-mail por pessoa por dia, com descadastro; quem revogou depois sai', async () => {
    let previas = await alertasDoDia(app.db, '2026-12-17', 'https://www.loyaltynews.com.br', ENV);
    expect(previas.map((p) => p.n).sort()).toEqual([1, 2]);
    const dois = previas.find((p) => p.n === 2)!;
    expect(dois.email.assunto).toBe('2 campanhas novas nos seus programas');
    expect(dois.email.cabecalhos['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    await app.db.insert(schema.lnConsentimentos).values({ id: 'rev', leitorId: dois.leitorId, finalidade: 'alertas_campanhas', contextoId: '', aceito: false, textoVersao: 'v', textoExibido: 'x', origem: 'conta', criadoEm: agora });
    previas = await alertasDoDia(app.db, '2026-12-17', 'https://www.loyaltynews.com.br', ENV);
    expect(previas.map((p) => p.n)).toEqual([1]);
    expect(await app.db.select().from(schema.lnEmailSaida)).toEqual([]); // nada enviado
  });
});

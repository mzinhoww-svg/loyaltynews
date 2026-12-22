/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { esquecerCache } from '@/lib/cache-leitura';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import * as lista from './route';
import * as item from './[id]/route';
import * as transicao from './[id]/transicao/route';
import * as patrocinio from './[id]/patrocinio/route';
import * as publicos from '../../publico/promocoes/route';
import * as publico from '../../publico/promocoes/[slug]/route';
import * as doPrograma from '../../publico/promocoes/programa/[programa]/route';

// LN 2027, Fase 2: campanhas do motor + curadoria da redação, papéis, patrocínio, descarte e previsão pelo cálculo único.
// Só os dados fixos deste teste: sem o histórico curado, que a previsão pública também soma (coberto em contexto-campanha.test.ts).
process.env.LN_HISTORICO_CURADO = 'off';
let app: Awaited<ReturnType<typeof makeApp>>;
let redator: Actor, chefe: Actor, comercial: Actor, leitor: Actor;

const motor = (id: string, inicio: string, fim: string | null, extra: Record<string, unknown> = {}) => ({
  id, pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct: 80,
  allPartners: false, flash: false, firstSeenAt: new Date(inicio), firstSeenPrecision: 'day', lastSeenAt: new Date(inicio), validFrom: new Date(inicio),
  validTo: fim ? new Date(fim) : null, officialConfirmed: true, retroactive: false, label: 'Livelo → Smiles', signalCount: 2, firstSourceId: 'src-1',
  firstUrl: 'https://programa.example/regulamento', status: fim && fim < '2026-11-22' ? 'encerrada' : 'vigente', updatedAt: new Date(inicio), ...extra,
});

beforeAll(async () => {
  app = await makeApp({ lnCampanhas: true });
  [redator, chefe, comercial, leitor] = await Promise.all([app.actor('editor'), app.actor('editor_chefe'), app.actor('comercial'), app.actor('leitor')]);
  await (app.db as any).insert(schema.loyaltyCampaigns).values([
    motor('m1', '2026-05-01T15:00:00Z', '2026-05-05T15:00:00Z'),
    motor('m2', '2026-07-01T15:00:00Z', '2026-07-05T15:00:00Z'),
    motor('m3', '2026-09-01T15:00:00Z', '2026-09-05T15:00:00Z'),
    motor('m4', '2026-11-20T15:00:00Z', '2026-11-30T15:00:00Z'),
    motor('lixo', '2026-11-21T15:00:00Z', null, { pairKey: 'transfer_bonus|esfera|azul', origin: 'esfera', destination: 'azul', label: 'Esfera → Azul' }),
  ]);
  await (app.db as any).insert(schema.lnBrands).values({ id: 'b1', slug: 'patrocinador', officialName: 'Patrocinador Exemplo', status: 'pendente', createdAt: new Date(), updatedAt: new Date() });
}, 180_000);
afterAll(async () => app.close());

const pub = async () => (await call(publicos.GET, 'GET')).body.data;

describe('promoções dos programas: Studio', () => {
  it('lista com indicadores; todos os papéis leem', async () => {
    const r = await call(lista.GET, 'GET', { as: leitor });
    expect(r.status).toBe(200);
    expect(r.body.data.indicadores).toMatchObject({ ativas: 2, proximas: 0, paraVerificar: 2 });
  });

  it('redator descarta leitura errada (com motivo); some do site e da contagem', async () => {
    expect((await call(transicao.POST, 'POST', { body: { para: 'descartada' }, as: redator, params: { id: 'lixo' } })).status).toBe(400);
    expect((await call(transicao.POST, 'POST', { body: { para: 'descartada', motivo: 'Leitura errada da fonte' }, as: redator, params: { id: 'lixo' } })).status).toBe(200);
    const d = await pub();
    expect(d.campanhas.map((c: any) => c.chave)).not.toContain('transfer_bonus|esfera|azul');
    expect(d.contagens).toEqual({ ativas: 1, proximas: 0, historico: 3 });
  });

  it('comercial não confere nem edita conteúdo; só marca patrocínio, e só a chefia aprova o selo', async () => {
    expect((await call(transicao.POST, 'POST', { body: { para: 'verificada' }, as: comercial, params: { id: 'm4' } })).status).toBe(403);
    expect((await call(item.PATCH, 'PATCH', { body: { condicoes: 'x' }, as: comercial, params: { id: 'm4' } })).status).toBe(403);
    expect((await call(patrocinio.POST, 'POST', { body: { acao: 'marcar', marcaId: 'b1' }, as: comercial, params: { id: 'm4' } })).status).toBe(200);
    let c = (await pub()).campanhas.find((x: any) => x.status === 'ativa');
    expect(c.patrocinador).toBeNull(); // pendente não mostra selo
    expect((await call(patrocinio.POST, 'POST', { body: { acao: 'aprovar' }, as: comercial, params: { id: 'm4' } })).status).toBe(403);
    expect((await call(patrocinio.POST, 'POST', { body: { acao: 'aprovar' }, as: chefe, params: { id: 'm4' } })).status).toBe(200);
    c = (await pub()).campanhas.find((x: any) => x.status === 'ativa');
    expect(c.patrocinador).toEqual({ nome: 'Patrocinador Exemplo', slug: 'patrocinador' });
  });

  it('redator confere e acrescenta condições; detalhe público traz histórico da chave e a previsão sem número', async () => {
    expect((await call(transicao.POST, 'POST', { body: { para: 'verificada' }, as: redator, params: { id: 'm4' } })).status).toBe(200);
    expect((await call(item.PATCH, 'PATCH', { body: { condicoes: 'Só para clientes do clube.', segmentos: ['Clube'] }, as: redator, params: { id: 'm4' } })).status).toBe(200);
    const ativa = (await pub()).campanhas.find((x: any) => x.status === 'ativa');
    expect(ativa.verificadaEm).not.toBeNull();
    const d = await call(publico.GET, 'GET', { params: { slug: ativa.slug } });
    expect(d.status).toBe(200);
    expect(d.body.data.campanha.condicoes).toBe('Só para clientes do clube.');
    expect(d.body.data.historico).toHaveLength(3);
    // campanha ativa na chave: sem previsão (mostra a real)
    expect(d.body.data.previsao.existe).toBe(false);
    expect(JSON.stringify(d.body.data)).not.toContain('chance30d');
    expect(JSON.stringify(d.body.data)).not.toContain('verificadaPor');
  });

  it('registro manual: fonte obrigatória, fim ≥ início, aviso de campanha repetida na chave', async () => {
    const base = { tipo: 'transfer_bonus', origem: 'livelo', destino: 'smiles', bonusMin: 70, bonusMax: 90, inicio: '2026-11-25', fim: '2026-11-28', fonte: 'https://programa.example/nova' };
    expect((await call(lista.POST, 'POST', { body: { ...base, fonte: 'http://inseguro.example' }, as: redator })).status).toBe(400);
    expect((await call(lista.POST, 'POST', { body: { ...base, fim: '2026-11-20' }, as: redator })).status).toBe(400);
    expect((await call(lista.POST, 'POST', { body: base, as: redator })).status).toBe(409);
    expect((await call(lista.POST, 'POST', { body: base, as: comercial })).status).toBe(403);
    const r = await call(lista.POST, 'POST', { body: { ...base, origem: 'esfera', destino: 'latampass', inicio: '2026-12-01', fim: '2026-12-05' }, as: redator });
    expect(r.status).toBe(201);
    const d = await pub();
    const nova = d.campanhas.find((c: any) => c.destino?.id === 'latampass');
    expect([nova.status, nova.bonus, nova.inicio.slice(0, 10)]).toEqual(['proxima', 90, '2026-12-01']);
  });

  it('a campanha muda de aba sozinha com a data', async () => {
    app.clock.now = new Date('2026-12-02T15:00:00Z');
    const d = await pub();
    expect(d.campanhas.find((c: any) => c.destino?.id === 'latampass').status).toBe('ativa');
    expect(d.campanhas.find((c: any) => c.slug.startsWith('livelo-smiles-transferencia-2026-11-20')).status).toBe('encerrada');
    app.clock.now = new Date('2026-11-22T12:00:00Z');
  });

  it('página do programa: ativas e previsão compacta pelo cálculo único', async () => {
    app.clock.now = new Date('2027-01-10T15:00:00Z');
    const r = await call(doPrograma.GET, 'GET', { params: { programa: 'smiles' } });
    expect(r.status).toBe(200);
    expect(r.body.data.ativas).toHaveLength(0);
    const p = r.body.data.previsoes.find((x: any) => x.chave === 'transfer_bonus|livelo|smiles');
    expect(p.previsao).toMatchObject({ existe: true, n: 4, versao: 'previsao-v2' });
    expect(p.previsao.faixa).not.toBeNull();
    app.clock.now = new Date('2026-11-22T12:00:00Z');
  });

  it('flag desligada: 404 nas rotas públicas', async () => {
    app.deps.flags.lnCampanhas = false;
    expect((await call(publicos.GET, 'GET')).status).toBe(404);
    app.deps.flags.lnCampanhas = true;
  });
});

describe('cache de leitura (R2)', () => {
  const antes = new Date('2026-11-25T15:00:00Z');
  let relogio: Date;
  beforeAll(() => { relogio = app.clock.now; vi.stubEnv('LN_CACHE_LEITURA', 'on'); esquecerCache(); });
  afterAll(() => { app.clock.now = relogio; esquecerCache(); vi.unstubAllEnvs(); });
  const detalhe = async (slug: string) => (await call(publico.GET, 'GET', { params: { slug } })).body.data;

  it('lista e detalhe usam a mesma base guardada, e a campanha deixa de ser ativa na virada do dia sem nova leitura', async () => {
    app.clock.now = antes;
    const c = (await pub()).campanhas.find((x: any) => x.chave === 'transfer_bonus|livelo|smiles' && x.status === 'ativa');
    expect(c).toBeTruthy();
    // gravada direto no banco, sem passar pelo Studio: só aparece quando a base for relida
    await (app.db as any).insert(schema.loyaltyCampaigns).values(motor('r2-nova', '2026-11-24T15:00:00Z', '2026-12-20T15:00:00Z', { pairKey: 'transfer_bonus|esfera|smiles', origin: 'esfera' }));
    const tem = async () => (await pub()).campanhas.some((x: any) => x.chave === 'transfer_bonus|esfera|smiles');
    expect(await tem()).toBe(false);
    expect((await detalhe(c.slug)).campanha.status).toBe('ativa');

    app.clock.now = new Date('2026-12-02T15:00:00Z'); // venceu em 30/11
    expect(await tem()).toBe(false); // continua a base guardada
    expect((await pub()).campanhas.find((x: any) => x.slug === c.slug).status).toBe('encerrada');
    expect((await detalhe(c.slug)).campanha.status).toBe('encerrada');
    app.clock.now = antes;
  });

  it('descartar no Studio tira do site na hora', async () => {
    esquecerCache();
    const chaves = async () => (await pub()).campanhas.map((x: any) => x.chave);
    expect(await chaves()).toContain('transfer_bonus|esfera|smiles');
    expect((await call(transicao.POST, 'POST', { body: { para: 'descartada', motivo: 'Leitura errada da fonte' }, as: redator, params: { id: 'r2-nova' } })).status).toBe(200);
    expect(await chaves()).not.toContain('transfer_bonus|esfera|smiles');
  });

  it('flag desligada: 404 mesmo com a base guardada', async () => {
    await pub();
    app.deps.flags.lnCampanhas = false;
    try { expect((await call(publicos.GET, 'GET')).status).toBe(404); } finally { app.deps.flags.lnCampanhas = true; }
  });
});

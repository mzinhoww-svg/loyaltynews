// Auto-post no Instagram (onPublished). SÓ mLabs SIMULADO (transporte, PUT e rasterizador falsos): nenhuma chamada real, nenhum post real.
import { createHash } from 'node:crypto';
import { beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { FLAG_DEFAULTS, type FlagState } from '@ln/contracts';
import type { ArticleRecord } from '@ln/editorial';
import { DEFAULT_FLAGS } from '../flags';
import { LIVE_ACK } from '../mlabs/live';
import { SimulatedMlabsTransport, validateCreatePostArgs } from '../mlabs/transport.mock';
import { instagramScheduledMapper } from '../mlabs/create-post-instagram';
import { createSocialPublisher, PUBLISHER_SOCIAL, PublishRefused } from '../publisher/publisher';
import { InMemoryUploadLedger } from '../pipeline/raster-upload';
import { SimulatedRasterizer } from '../pipeline/raster-upload.mock';
import {
  buildInstagramAutoCaption, createInstagramAutoPostFromEnv, createInstagramAutoPostHook, postPublishedArticle, saoPauloDay, summaryLines,
  type AutoPostArticle, type AutoPostDeps, type AutoPostResult,
} from '../pipeline/instagram-autopost';
import { mockPublishedRecord } from '../../fixtures/published-article.mock';

const NOW = new Date('2026-12-05T15:00:00.000Z');
const IG_ON: FlagState = { ...FLAG_DEFAULTS, instagram: true };

const evidence = (id: string, url: string, over: Partial<ArticleRecord['evidences'][number]> = {}): ArticleRecord['evidences'][number] => ({
  id, sourceId: 'fonte-teste', url, canonicalUrl: url, fetchedAt: '2026-12-05T12:00:00.000Z', contentSha256: 'c'.repeat(64), title: 'Regulamento (teste)',
  text: 'texto de teste', publishedAt: null, suspicious: false, suspiciousReasons: [], ...over,
});

/** Matéria REAL publicada (não-mock), com evidência pública e slug: tipada como o ArticleRecord da Fábrica. */
function published(id = 'ART-2026-0100', over: Partial<ArticleRecord> = {}): ArticleRecord {
  const base = mockPublishedRecord();
  return {
    ...base,
    articleId: id,
    draft: { ...base.draft!, id, slug: `programa-exemplo-muda-regra-${id.toLowerCase()}`, resumo: 'O programa mudou a regra de validade dos pontos. A mudança foi anunciada no regulamento. Outra frase que não entra.' },
    evidences: [evidence('ev1', 'https://www.programa-exemplo.com.br/regulamento')],
    publication: { ...base.publication!, isMock: false, url: `https://www.loyaltynews.com.br/noticia/x-${id}` },
    ...over,
  };
}

let transport: SimulatedMlabsTransport;
let rasterizer: SimulatedRasterizer;
let ledger: InMemoryUploadLedger;
let sleeps: number[];
let results: AutoPostResult[];
let flags: FlagState;
let env: Record<string, string | undefined>;
let deps: AutoPostDeps;
const creates = () => transport.calls.filter((c) => c.tool === 'create_post');

beforeEach(() => {
  transport = new SimulatedMlabsTransport(() => NOW);
  rasterizer = new SimulatedRasterizer();
  ledger = new InMemoryUploadLedger();
  sleeps = [];
  results = [];
  flags = IG_ON;
  env = {};
  deps = {
    ledger, env, flags: () => flags, now: () => NOW, sleep: async (ms) => void sleeps.push(ms), onResult: (r) => void results.push(r),
    live: { transport, profileId: 'ext_PERFIL_DE_TESTE', rasterizer, putBytes: transport.putBytes },
  };
});

describe('contrato com a Fábrica', () => {
  test('ArticleRecord REAL (@ln/editorial) é aceito pelo tipo de entrada (conferido na compilação)', () => {
    const rec: AutoPostArticle = published();
    assert.equal(rec.articleId, 'ART-2026-0100');
  });
});

describe('caminho feliz (mLabs simulado)', () => {
  test('card → mídia (canal instagram) → create_post AGENDADO, args conforme o esquema real; legenda em português sem nada inventado', async () => {
    const r = await postPublishedArticle(published(), deps);
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.deepEqual(transport.calls.map((c) => c.tool), ['prepare_media_upload', 'get_media_upload', 'get_media_upload', 'create_post']);
    assert.deepEqual(transport.calls[0]!.args.channels, ['instagram']);
    assert.equal(transport.calls[0]!.args.mimeType, 'image/png');
    assert.equal(transport.media.puts, 1);
    assert.equal(rasterizer.calls, 1);

    const args = creates()[0]!.args;
    assert.deepEqual(validateCreatePostArgs(args, NOW), []);
    assert.deepEqual(Object.keys(args).sort(), ['channels', 'content', 'imageIds', 'profileId', 'requestId', 'scheduledAt', 'status']);
    assert.equal(args.status, 'scheduled');
    assert.deepEqual(args.channels, ['instagram']);
    assert.equal(args.profileId, 'ext_PERFIL_DE_TESTE');
    assert.equal(args.scheduledAt, '2026-12-05T15:10:00.000Z');
    assert.deepEqual(args.imageIds, ['SIM-IMG-SIM-UP-0001']);
    assert.match(String(args.requestId), /^ln-[0-9a-f]{40}$/);
    assert.equal(r.receipt.status, 'scheduled');
    assert.equal(r.receipt.simulated, false); // caminho real do adaptador, só que sobre o transporte simulado

    const lines = String(args.content).split('\n');
    assert.equal(lines[0], 'MOCK: Programa Exemplo muda regra de validade dos pontos');
    assert.equal(lines[2], 'O programa mudou a regra de validade dos pontos. A mudança foi anunciada no regulamento.');
    assert.ok(lines.includes('Editoria: Programas de Fidelidade'));
    assert.ok(lines.includes('Leia a matéria completa em https://www.loyaltynews.com.br/noticia/programa-exemplo-muda-regra-art-2026-0100 (link na bio)'));
    assert.equal(lines.at(-1), 'Redação Loyalty News · #ProgramasDeFidelidade #Fidelidade #LoyaltyNews');
    assert.equal(String(args.content).includes('Outra frase'), false);
    assert.deepEqual(results.map((x) => x.status), ['posted']);
    const h = createHash('sha256').update('ART-2026-0100').digest('hex').slice(0, 40);
    assert.equal((await ledger.get(`igpost:${h}:ok`))?.imageId, r.receipt.id); // resultado registrado no ledger durável
    assert.match((await ledger.get(`igpost:${h}`))!.imageId, /^reservado-/);
    assert.equal((await ledger.get('igpost-dia:2026-12-05:1'))?.imageId, h);
  });

  test('idempotente por matéria (registro durável compartilhado): reenvio, nova instância e chamadas paralelas não criam outro post', async () => {
    assert.equal((await postPublishedArticle(published(), deps)).status, 'posted');
    const again = await postPublishedArticle(published(), deps);
    assert.deepEqual([again.status, again.status === 'skipped' && again.reason], ['skipped', 'duplicado']);
    // outra execução (novo transporte), mesmo registro
    const t2 = new SimulatedMlabsTransport(() => NOW);
    const r2 = await postPublishedArticle(published(), { ...deps, live: { ...deps.live!, transport: t2, putBytes: t2.putBytes } });
    assert.equal(r2.status, 'skipped');
    assert.deepEqual(t2.calls, []);
    assert.equal(creates().length, 1);

    const [a, b] = await Promise.all([postPublishedArticle(published('ART-P'), deps), postPublishedArticle(published('ART-P'), deps)]);
    assert.deepEqual([a.status, b.status].sort(), ['posted', 'skipped']);
    assert.equal(creates().length, 2);
  });
});

describe('autonomia: limites e chaves', () => {
  test('limite diário LN_SOCIAL_MAX_DAILY (padrão 3); vaga não é gasta por duplicata; outro dia reabre', async () => {
    for (const id of ['A1', 'A2', 'A3']) assert.equal((await postPublishedArticle(published(id), deps)).status, 'posted');
    const fourth = await postPublishedArticle(published('A4'), deps);
    assert.deepEqual([fourth.status, fourth.status === 'skipped' && fourth.reason], ['skipped', 'limite_diario']);
    assert.equal(creates().length, 3);
    const tomorrow = new Date('2026-12-06T15:00:00.000Z');
    const t2 = new SimulatedMlabsTransport(() => tomorrow);
    const r = await postPublishedArticle(published('A4'), { ...deps, now: () => tomorrow, live: { ...deps.live!, transport: t2, putBytes: t2.putBytes } });
    assert.equal(r.status, 'posted');

    env.LN_SOCIAL_MAX_DAILY = '1';
    const l2 = new InMemoryUploadLedger();
    assert.equal((await postPublishedArticle(published('B1'), { ...deps, ledger: l2 })).status, 'posted');
    assert.equal((await postPublishedArticle(published('B1'), { ...deps, ledger: l2 })).status, 'skipped'); // duplicata não gasta vaga
    const b2 = await postPublishedArticle(published('B2'), { ...deps, ledger: l2 });
    assert.equal(b2.status === 'skipped' && b2.reason, 'limite_diario');
  });

  test('dia do limite é o de São Paulo', () => {
    assert.equal(saoPauloDay(new Date('2026-12-06T02:30:00.000Z')), '2026-12-05');
    assert.equal(saoPauloDay(new Date('2026-12-06T03:30:00.000Z')), '2026-12-06');
  });

  test('kill switch LN_SOCIAL_PAUSED=1 e flag de produto `instagram` desligada: nada sai, nada é reservado', async () => {
    env.LN_SOCIAL_PAUSED = '1';
    const p = await postPublishedArticle(published(), deps);
    assert.equal(p.status === 'skipped' && p.reason, 'pausado');
    delete env.LN_SOCIAL_PAUSED;
    flags = { ...FLAG_DEFAULTS };
    const f = await postPublishedArticle(published(), deps);
    assert.equal(f.status === 'skipped' && f.reason, 'flag_instagram_desligada');
    assert.deepEqual(transport.calls, []);
    flags = IG_ON;
    assert.equal((await postPublishedArticle(published(), deps)).status, 'posted'); // nada ficou reservado
  });

  test('flags padrão vêm de resolveFlags(env): sem ambiente `instagram` fica desligada; em produção liga só por commit (DP-115) e LN_FLAGS_ON=instagram é recusada', async () => {
    const rest: AutoPostDeps = { ...deps };
    delete rest.flags;
    const off = await postPublishedArticle(published(), { ...rest, env: {} });
    assert.equal(off.status === 'skipped' && off.reason, 'flag_instagram_desligada');
    const bad = await postPublishedArticle(published(), { ...rest, env: { APP_ENV: 'production', LN_FLAGS_ON: 'instagram' } });
    assert.equal(bad.status === 'skipped' && bad.reason, 'flags_invalidas');
    assert.deepEqual(transport.calls, []);
  });

  const cases: [string, () => ArticleRecord, string][] = [
    ['patrocinado', () => published('S1', { draft: { ...published('S1').draft!, patrocinado: true, rotuloPublieditorial: 'Publieditorial' } }), 'patrocinado'],
    ['tipo patrocinado', () => published('S2', { draft: { ...published('S2').draft!, tipoConteudo: 'patrocinado' } }), 'patrocinado'],
    ['correção (status corrigido)', () => published('C1', { status: 'corrigido' }), 'correcao'],
    ['correção (errata publicada)', () => published('C2', { notices: [{ caseId: 'k', kind: 'erratum', text: 'Errata', at: '2026-12-05T12:00:00.000Z' }] }), 'correcao'],
    ['correção (correctedAt)', () => published('C3', { publication: { ...published('C3').publication!, correctedAt: '2026-12-05T12:00:00.000Z' } }), 'correcao'],
    ['sem evidência', () => published('F1', { evidences: [] }), 'sem_fonte_real'],
    ['evidência de exemplo', () => published('F2', { evidences: [evidence('ev1', 'https://fonte.example/x')] }), 'sem_fonte_real'],
    ['evidência suspeita', () => published('F3', { evidences: [evidence('ev1', 'https://www.programa-exemplo.com.br/r', { suspicious: true })] }), 'sem_fonte_real'],
    ['matéria de demonstração', () => published('M1', { publication: { ...published('M1').publication!, isMock: true } }), 'mock'],
    ['não publicada', () => published('N1', { status: 'aprovado' as ArticleRecord['status'] }), 'materia_nao_publicada'],
    ['número sem fato com fonte', () => published('N2', { draft: { ...published('N2').draft!, headline: 'Programa muda validade para 36 meses' } }), 'regra_de_copy'],
    ['sem slug nem URL do portal', () => published('U1', { draft: { ...published('U1').draft!, slug: '' }, publication: { ...published('U1').publication!, url: 'https://staging.example/x' } }), 'sem_link_canonico'],
  ];
  for (const [name, mk, reason] of cases) {
    test(`não posta: ${name} → ${reason}`, async () => {
      const r = await postPublishedArticle(mk(), deps);
      assert.equal(r.status, 'skipped', JSON.stringify(r));
      assert.equal(r.status === 'skipped' && r.reason, reason);
      assert.deepEqual(transport.calls, []);
    });
  }

  test('sem configuração do mLabs (sem token/perfil): não envia', async () => {
    const r = await postPublishedArticle(published(), { ...deps, live: undefined });
    assert.equal(r.status === 'skipped' && r.reason, 'mlabs_nao_configurado');
  });
});

describe('falhas do mLabs: novas tentativas com espera e registro; nunca lança', () => {
  test('falha transitória: tenta de novo com espera crescente e o mesmo requestId (o mLabs não duplica)', async () => {
    transport.failNext = 2;
    const r = await postPublishedArticle(published(), deps);
    assert.equal(r.status, 'posted');
    assert.equal(r.status === 'posted' && r.attempts, 3);
    assert.deepEqual(sleeps, [2000, 8000]);
    assert.equal(transport.media.prepares, 1); // a mídia não sobe de novo
    const ids = new Set(creates().map((c) => c.args.requestId));
    assert.equal(ids.size, 1);
    assert.equal(transport.count('scheduled'), 1);
  });

  test('falha persistente: 1 + 3 tentativas, falha registrada, sem exceção; a matéria não é reenviada depois', async () => {
    transport.failNext = 99;
    const r = await postPublishedArticle(published(), deps);
    assert.equal(r.status, 'failed');
    assert.equal(r.status === 'failed' && r.attempts, 4);
    assert.deepEqual(sleeps, [2000, 8000, 30000]);
    assert.equal(transport.count('scheduled'), 0);
    const again = await postPublishedArticle(published(), deps);
    assert.equal(again.status === 'skipped' && again.reason, 'duplicado');
  });

  test('falha de mídia (PUT recusado) também tenta de novo e, esgotada, registra', async () => {
    transport.mediaFail = { putStatus: 500 };
    const r = await postPublishedArticle(published(), deps);
    assert.equal(r.status, 'failed');
    assert.match(r.status === 'failed' ? r.reason : '', /put_recusado/);
    assert.equal(creates().length, 0);
  });

  test('erro inesperado (registro fora do ar) vira resultado `failed`, nunca exceção; o gancho nunca rejeita', async () => {
    const broken = { get: async () => { throw new Error('banco fora'); }, putIfAbsent: async () => { throw new Error('banco fora'); }, delete: async () => undefined };
    const r = await postPublishedArticle(published(), { ...deps, ledger: broken });
    assert.equal(r.status, 'failed');
    const hook = createInstagramAutoPostHook({ ...deps, ledger: broken, onResult: () => { throw new Error('observador quebrado'); } });
    await hook(published());
    await hook(null as unknown as AutoPostArticle);
    assert.equal(creates().length, 0);
  });
});

describe('peças', () => {
  test('resumo: 1–2 frases da própria matéria, nunca cortadas no meio', () => {
    assert.equal(summaryLines('Uma frase só'), 'Uma frase só');
    assert.equal(summaryLines(`Primeira. ${'x'.repeat(300)}.`), 'Primeira.');
  });

  test('legenda: link do portal com aviso de link na bio e 3 hashtags', () => {
    const c = buildInstagramAutoCaption({ title: 'T', resumo: 'R.', editoriaNome: 'Pontos & Milhas', editoriaSlug: 'pontos', url: 'https://www.loyaltynews.com.br/noticia/t' });
    assert.match(c, /\(link na bio\)/);
    assert.equal((c.match(/#\S+/g) ?? []).length, 3);
  });

  test('mapeador do Instagram: só canal instagram, só com mídia enviada, sempre `scheduled` com data fixa', () => {
    const m = instagramScheduledMapper({ profileId: 'ext_X', uploads: { ref: { imageIds: ['i1'] } }, scheduledAt: '2026-12-05T15:10:00.000Z' });
    const base = { text: 't', imageRef: 'ref', mentions: [] };
    assert.throws(() => m.create({ ...base, channel: 'linkedin' }, 'k'));
    assert.throws(() => m.create({ ...base, channel: 'instagram', imageRef: 'outra' }, 'k'));
    assert.equal(m.create({ ...base, channel: 'instagram' }, 'k').args.status, 'scheduled');
  });

  test('flag do Instagram NÃO libera o LinkedIn real (cada canal exige a sua flag)', async () => {
    const t = new SimulatedMlabsTransport(() => NOW);
    const pub = createSocialPublisher({
      mode: 'live', transport: t, liveAck: LIVE_ACK, actor: PUBLISHER_SOCIAL, flags: () => ({ ...DEFAULT_FLAGS, growth_instagram_enabled: true }),
      payloadMapper: instagramScheduledMapper({ profileId: 'ext_X', uploads: {}, scheduledAt: '2026-12-05T15:10:00.000Z' }),
    });
    const art = { id: 'a', title: 't', editoria: 'e', url: 'https://www.loyaltynews.com.br/noticia/a', facts: [{ text: 'f', source: 's' }], gatesPassed: true, approvedImage: { ref: 'r', credit: 'Loyalty News' } };
    await assert.rejects(() => pub.publish(PUBLISHER_SOCIAL, { article: art, channel: 'linkedin', text: 'x', idempotencyKey: 'k', imageRef: 'r' }), (e: unknown) => e instanceof PublishRefused && e.reason === 'publicacao_real_desligada');
    assert.deepEqual(t.calls, []);
  });

  test('gancho a partir do ambiente: sem decisão para a flag `instagram`, nenhuma requisição sai (mesmo com token)', async () => {
    let fetches = 0;
    const fetchImpl = (async () => { fetches++; throw new Error('não deveria chamar'); }) as unknown as typeof fetch;
    const hook = createInstagramAutoPostFromEnv({ MLABS_MCP_TOKEN: 'tok-de-teste', MLABS_PROFILE_ID: 'ext_X' }, { ledger, rasterizer, fetchImpl });
    await hook(published());
    const noToken = createInstagramAutoPostFromEnv({}, { ledger, rasterizer, fetchImpl });
    await noToken(published());
    assert.equal(fetches, 0);
  });
});

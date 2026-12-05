// Auto-post na página LinkedIn "Loyalty News" (onPublished). SÓ mLabs SIMULADO (transporte falso): nenhuma chamada real, nenhum post real.
import { createHash } from 'node:crypto';
import { beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { FLAG_DEFAULTS, type FlagState } from '@ln/contracts';
import type { ArticleRecord } from '@ln/editorial';
import { requestIdFor } from '../mlabs/create-post-draft';
import {
  assertLinkedInOnlyChannels, ChannelNotAllowed, LINKEDIN_AUTOPOST_CHANNELS, linkedinOnlyTransport, linkedinScheduledLinkMapper,
} from '../mlabs/create-post-linkedin';
import type { McpTransport } from '../mlabs/live';
import { SimulatedMlabsTransport, validateCreatePostArgs } from '../mlabs/transport.mock';
import { InMemoryUploadLedger } from '../pipeline/raster-upload';
import {
  createLinkedInAutoPostFromEnv, createLinkedInAutoPostHook, forbiddenTermsIn, linkedinAutoPostKey, LOYALTY_NEWS_LINKEDIN_PROFILE_ID,
  postPublishedArticleLinkedIn, sourceCreditLine, type LinkedInAutoPostDeps, type LinkedInAutoPostResult,
} from '../pipeline/linkedin-autopost';
import type { AutoPostArticle } from '../pipeline/instagram-autopost';
import { mockPublishedRecord } from '../../fixtures/published-article.mock';

const NOW = new Date('2026-12-05T15:00:00.000Z');
const LI_ON: FlagState = { ...FLAG_DEFAULTS, linkedin: true };
const PROFILE = LOYALTY_NEWS_LINKEDIN_PROFILE_ID;
/** Canais que o perfil do mLabs também guarda (de outra empresa) e variações: NENHUM pode receber post. */
const OTHER_CHANNELS = ['instagram', 'instagram_reels', 'instagram_stories', 'facebook', 'facebook_reels', 'facebook_stories', 'youtube', 'youtube_shorts', 'tiktok', 'tiktok_business', 'linkedin_personal', 'pinterest', 'threads', 'twitter', 'google_my_business', 'LINKEDIN', ' linkedin', ''];
/** Nenhuma menção a IA, geração automática, modelo ou provedor no texto público (decisão do Founder, 05/12/2026). */
const FORBIDDEN_IN_POST: RegExp[] = [
  /\bIA\b/i, /\bAI\b/i, /intelig[eê]ncia\s+artificial/i, /artificial\s+intelligence/i, /gerad[oa]/i,
  /anthropic|claude|openai|chatgpt|\bgpt|openrouter|gemini|llama|mistral|deepseek|\bllm/i,
];

const evidence = (id: string, url: string, over: Partial<ArticleRecord['evidences'][number]> = {}): ArticleRecord['evidences'][number] => ({
  id, sourceId: 'fonte-teste', url, canonicalUrl: url, fetchedAt: '2026-12-05T12:00:00.000Z', contentSha256: 'c'.repeat(64), title: 'Regulamento (teste)',
  text: 'texto de teste', publishedAt: null, suspicious: false, suspiciousReasons: [], ...over,
});

function published(id = 'ART-2026-0100', over: Partial<ArticleRecord> = {}, draftOver: Partial<NonNullable<ArticleRecord['draft']>> = {}): ArticleRecord {
  const base = mockPublishedRecord();
  return {
    ...base,
    articleId: id,
    draft: {
      ...base.draft!, id, slug: `programa-exemplo-muda-regra-${id.toLowerCase()}`, headline: 'Programa Exemplo muda regra de validade dos pontos',
      resumo: 'O programa mudou a regra de validade dos pontos. A mudança foi anunciada no regulamento. Outra frase que não entra.', ...draftOver,
    },
    evidences: [evidence('ev1', 'https://www.programa-exemplo.com.br/regulamento')],
    publication: { ...base.publication!, isMock: false, url: `https://www.loyaltynews.com.br/noticia/x-${id}` },
    ...over,
  };
}

let transport: SimulatedMlabsTransport;
let ledger: InMemoryUploadLedger;
let sleeps: number[];
let results: LinkedInAutoPostResult[];
let flags: FlagState;
let env: Record<string, string | undefined>;
let deps: LinkedInAutoPostDeps;
const creates = () => transport.calls.filter((c) => c.tool === 'create_post');

beforeEach(() => {
  transport = new SimulatedMlabsTransport(() => NOW);
  ledger = new InMemoryUploadLedger();
  sleeps = [];
  results = [];
  flags = LI_ON;
  env = {};
  deps = {
    ledger, env, flags: () => flags, now: () => NOW, sleep: async (ms) => void sleeps.push(ms), onResult: (r) => void results.push(r),
    live: { transport, profileId: PROFILE },
  };
});

describe('contrato com a Fábrica', () => {
  test('ArticleRecord REAL (@ln/editorial) é aceito pelo tipo de entrada', () => {
    const rec: AutoPostArticle = published();
    assert.equal(rec.articleId, 'ART-2026-0100');
  });
});

describe('caminho feliz (mLabs simulado)', () => {
  test('create_post AGENDADO só no canal linkedin, perfil da página, urlData canônica, SEM mídia, labels vazias, requestId da chave', async () => {
    const r = await postPublishedArticleLinkedIn(published(), deps);
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.deepEqual(transport.calls.map((c) => c.tool), ['create_post']); // nenhum upload de mídia, nenhuma leitura
    const args = creates()[0]!.args;
    assert.deepEqual(validateCreatePostArgs(args, NOW), []);
    assert.deepEqual(Object.keys(args).sort(), ['channels', 'content', 'labels', 'profileId', 'requestId', 'scheduledAt', 'status', 'urlData']);
    assert.deepEqual(args.channels, ['linkedin']);
    assert.equal(args.profileId, 'ext_ODYzMTI2NA.I6v-jezzftWp5_p1DsTt6C');
    assert.equal(args.status, 'scheduled');
    assert.equal(args.scheduledAt, '2026-12-05T15:10:00.000Z');
    assert.deepEqual(args.labels, []);
    for (const k of ['imageIds', 'videoIds', 'documentIds', 'mediaUrls', 'imageObjects', 'videoObjects']) assert.equal(args[k], undefined, k);
    const canonical = 'https://www.loyaltynews.com.br/noticia/programa-exemplo-muda-regra-art-2026-0100';
    assert.deepEqual(args.urlData, {
      url: canonical, urlTitle: 'Programa Exemplo muda regra de validade dos pontos',
      urlDescription: 'O programa mudou a regra de validade dos pontos. A mudança foi anunciada no regulamento.',
    });
    assert.equal(r.idempotencyKey, 'ART-2026-0100:linkedin:auto:v1');
    assert.equal(args.requestId, requestIdFor('ART-2026-0100:linkedin:auto:v1'));
    assert.equal(r.receipt.status, 'scheduled');

    const content = String(args.content);
    const lines = content.split('\n');
    assert.equal(lines[0], 'Programa Exemplo muda regra de validade dos pontos');
    assert.equal(lines[2], 'O programa mudou a regra de validade dos pontos. A mudança foi anunciada no regulamento.');
    assert.ok(lines.includes('Fonte: programa-exemplo.com.br'));
    assert.ok(lines.some((l) => l.startsWith(`Leia a matéria completa: ${canonical}?utm_source=linkedin`)));
    assert.equal(lines.at(-1), 'Redação Loyalty News · #ProgramasDeFidelidade #Fidelidade #LoyaltyNews');
    assert.equal(content.includes('Outra frase'), false);
    assert.ok(content.length < 3000);

    const h = createHash('sha256').update(linkedinAutoPostKey('ART-2026-0100')).digest('hex').slice(0, 40);
    assert.equal((await ledger.get(`lipost:${h}:ok`))?.imageId, r.receipt.id);
    assert.match((await ledger.get(`lipost:${h}`))!.imageId, /^reservado-/);
    assert.equal((await ledger.get('lipost-dia:2026-12-05:1'))?.imageId, h);
    assert.deepEqual(results.map((x) => x.status), ['posted']);
  });

  test('o texto público NÃO menciona IA, geração automática, modelo nem provedor (nem o antigo rótulo de IA)', async () => {
    const recs = [published(), published('ART-TECH', {}, { editoria: 'tech', headline: 'Programa Exemplo lança aplicativo de pontos' })];
    for (const rec of recs) {
      const r = await postPublishedArticleLinkedIn(rec, deps);
      assert.equal(r.status, 'posted', JSON.stringify(r));
    }
    assert.equal(creates().length, 2);
    for (const c of creates()) {
      const all = [String(c.args.content), JSON.stringify(c.args.urlData)].join('\n');
      for (const re of FORBIDDEN_IN_POST) assert.doesNotMatch(all, re);
      assert.equal(all.includes('Conteúdo produzido'), false);
      assert.equal(all.includes('checagem automatizada'), false);
    }
    const tech = String(creates()[1]!.args.content);
    assert.match(tech, /utm_content=tech/); // UTM pelo slug da editoria, nunca "LoyaltyTech & IA"
    assert.equal(tech.split('\n').at(-1), 'Redação Loyalty News · #LoyaltyTech #LoyaltyNews'); // #IA da editoria fica de fora
  });

  test('matéria cujo texto público citaria IA, "gerado" ou um provedor NÃO vai (termo_proibido)', async () => {
    const cases = [
      published('T1', {}, { headline: 'Programa Exemplo usa IA no atendimento' }),
      published('T2', {}, { headline: 'Programa Exemplo adota inteligência artificial' }),
      published('T3', {}, { resumo: 'O relatório foi gerado pelo programa. Mais nada.' }),
      published('T4', {}, { headline: 'Programa Exemplo fecha parceria com a OpenAI' }),
      published('T5', {}, { resumo: 'O programa anunciou um assistente com AI. Fim.' }),
    ];
    for (const rec of cases) {
      const r = await postPublishedArticleLinkedIn(rec, deps);
      assert.equal(r.status === 'skipped' && r.reason, 'termo_proibido', JSON.stringify(r));
    }
    assert.deepEqual(transport.calls, []);
    // fronteira de palavra: "Itália", "média", "dia" não são "IA"
    assert.deepEqual(forbiddenTermsIn('Viagem à Itália: a média do dia subiu; aiaia'), []);
    assert.notDeepEqual(forbiddenTermsIn('Uso de ia.'), []);
  });

  test('idempotente por matéria: reenvio, nova instância e chamadas paralelas não criam outro post', async () => {
    assert.equal((await postPublishedArticleLinkedIn(published(), deps)).status, 'posted');
    const again = await postPublishedArticleLinkedIn(published(), deps);
    assert.equal(again.status === 'skipped' && again.reason, 'duplicado');
    const t2 = new SimulatedMlabsTransport(() => NOW);
    const r2 = await postPublishedArticleLinkedIn(published(), { ...deps, live: { transport: t2, profileId: PROFILE } });
    assert.equal(r2.status, 'skipped');
    assert.deepEqual(t2.calls, []);
    const [a, b] = await Promise.all([postPublishedArticleLinkedIn(published('ART-P'), deps), postPublishedArticleLinkedIn(published('ART-P'), deps)]);
    assert.deepEqual([a.status, b.status].sort(), ['posted', 'skipped']);
    assert.equal(creates().length, 2);
  });
});

describe('allowlist de canal: só linkedin, nunca os canais da outra empresa', () => {
  test('a allowlist é exatamente ["linkedin"]', () => {
    assert.deepEqual([...LINKEDIN_AUTOPOST_CHANNELS], ['linkedin']);
    assert.doesNotThrow(() => assertLinkedInOnlyChannels(['linkedin']));
    for (const c of OTHER_CHANNELS) assert.throws(() => assertLinkedInOnlyChannels([c]), ChannelNotAllowed, c);
    for (const bad of [[], ['linkedin', 'instagram'], ['instagram', 'linkedin'], ['linkedin', 'linkedin'], 'linkedin', null, undefined]) {
      assert.throws(() => assertLinkedInOnlyChannels(bad), ChannelNotAllowed);
    }
  });

  test('mapeador: recusa outro canal na criação e payload de outro canal', () => {
    for (const c of OTHER_CHANNELS) {
      assert.throws(() => linkedinScheduledLinkMapper({ profileId: PROFILE, channel: c, previews: {}, scheduledAt: '2026-12-05T15:10:00.000Z' }), ChannelNotAllowed);
    }
    const m = linkedinScheduledLinkMapper({ profileId: PROFILE, previews: { r: { url: 'https://www.loyaltynews.com.br/noticia/a' } }, scheduledAt: '2026-12-05T15:10:00.000Z' });
    assert.throws(() => m.create({ channel: 'instagram', text: 't', imageRef: 'r', mentions: [] }, 'k'), ChannelNotAllowed);
    assert.throws(() => m.create({ channel: 'the_loyal', text: 't', imageRef: 'r', mentions: [] }, 'k'), ChannelNotAllowed);
    assert.deepEqual(m.create({ channel: 'linkedin', text: 't', imageRef: 'r', mentions: [] }, 'k').args.channels, ['linkedin']);
  });

  test('transporte de fronteira: NADA além de create_post com ["linkedin"], o perfil da página e sem mídia chega à rede', async () => {
    const seen: string[] = [];
    const inner: McpTransport = { call: async (tool) => { seen.push(tool); return { scheduleId: 'x' }; } };
    const t = linkedinOnlyTransport(inner, PROFILE);
    const ok = { profileId: PROFILE, content: 'c', channels: ['linkedin'], urlData: { url: 'https://www.loyaltynews.com.br/noticia/a' } };
    for (const c of OTHER_CHANNELS) await assert.rejects(() => t.call('create_post', { ...ok, channels: [c] }), ChannelNotAllowed, c);
    await assert.rejects(() => t.call('create_post', { ...ok, channels: ['linkedin', 'instagram', 'facebook', 'youtube', 'tiktok'] }), ChannelNotAllowed);
    await assert.rejects(() => t.call('create_post', { ...ok, profileId: 'ext_OUTRO_PERFIL' }), ChannelNotAllowed);
    await assert.rejects(() => t.call('create_post', { ...ok, imageIds: ['i1'] }), ChannelNotAllowed);
    await assert.rejects(() => t.call('create_post', { ...ok, urlData: undefined }), ChannelNotAllowed);
    for (const tool of ['prepare_media_upload', 'update_post', 'delete_post', 'list_channels', 'upload_media']) await assert.rejects(() => t.call(tool, ok), ChannelNotAllowed, tool);
    assert.deepEqual(seen, []);
    await t.call('create_post', ok);
    assert.deepEqual(seen, ['create_post']);
  });

  test('canal configurado diferente de linkedin ou perfil fora da allowlist: nada sai (mesmo com as flags de Instagram ligadas)', async () => {
    flags = { ...FLAG_DEFAULTS, linkedin: true, instagram: true, linkedinPublicacao: true };
    for (const c of OTHER_CHANNELS) {
      const r = await postPublishedArticleLinkedIn(published(`C-${c}`), { ...deps, live: { transport, profileId: PROFILE, channel: c } });
      assert.equal(r.status === 'skipped' && r.reason, 'canal_nao_permitido', c);
    }
    const p = await postPublishedArticleLinkedIn(published('P1'), { ...deps, live: { transport, profileId: 'ext_PERFIL_ECONOMIA' } });
    assert.equal(p.status === 'skipped' && p.reason, 'perfil_nao_permitido');
    assert.deepEqual(transport.calls, []);
    assert.equal((await postPublishedArticleLinkedIn(published('OK'), deps)).status, 'posted');
    assert.deepEqual(creates().map((c) => c.args.channels), [['linkedin']]);
  });
});

describe('autonomia: limites, pausa e flag', () => {
  test('limite diário LN_SOCIAL_MAX_DAILY (padrão 3); duplicata não gasta vaga; outro dia reabre', async () => {
    for (const id of ['A1', 'A2', 'A3']) assert.equal((await postPublishedArticleLinkedIn(published(id), deps)).status, 'posted');
    const fourth = await postPublishedArticleLinkedIn(published('A4'), deps);
    assert.equal(fourth.status === 'skipped' && fourth.reason, 'limite_diario');
    assert.equal(creates().length, 3);
    const tomorrow = new Date('2026-12-06T15:00:00.000Z');
    const t2 = new SimulatedMlabsTransport(() => tomorrow);
    assert.equal((await postPublishedArticleLinkedIn(published('A4'), { ...deps, now: () => tomorrow, live: { transport: t2, profileId: PROFILE } })).status, 'posted');

    env.LN_SOCIAL_MAX_DAILY = '1';
    const l2 = new InMemoryUploadLedger();
    assert.equal((await postPublishedArticleLinkedIn(published('B1'), { ...deps, ledger: l2 })).status, 'posted');
    assert.equal((await postPublishedArticleLinkedIn(published('B1'), { ...deps, ledger: l2 })).status, 'skipped');
    const b2 = await postPublishedArticleLinkedIn(published('B2'), { ...deps, ledger: l2 });
    assert.equal(b2.status === 'skipped' && b2.reason, 'limite_diario');
  });

  test('LN_SOCIAL_PAUSED=1 e flag `linkedin` desligada: nada sai, nada é reservado; a flag do Instagram NÃO liga o LinkedIn', async () => {
    env.LN_SOCIAL_PAUSED = '1';
    const p = await postPublishedArticleLinkedIn(published(), deps);
    assert.equal(p.status === 'skipped' && p.reason, 'pausado');
    delete env.LN_SOCIAL_PAUSED;
    flags = { ...FLAG_DEFAULTS, instagram: true, linkedinPublicacao: true };
    const f = await postPublishedArticleLinkedIn(published(), deps);
    assert.equal(f.status === 'skipped' && f.reason, 'flag_linkedin_desligada');
    assert.deepEqual(transport.calls, []);
    flags = LI_ON;
    assert.equal((await postPublishedArticleLinkedIn(published(), deps)).status, 'posted');
  });

  test('flags padrão vêm de resolveFlags(env): desligada sem ambiente e no staging sem LN_FLAGS_ON; staging com decisão (DP-115) e produção por commit ligam', async () => {
    const rest: LinkedInAutoPostDeps = { ...deps };
    delete rest.flags;
    for (const e of [{}, { APP_ENV: 'staging' }, { LN_FLAGS_ON: 'linkedin' }]) {
      const off = await postPublishedArticleLinkedIn(published(), { ...rest, env: e });
      assert.equal(off.status === 'skipped' && off.reason, 'flag_linkedin_desligada', JSON.stringify(e));
    }
    const bad = await postPublishedArticleLinkedIn(published(), { ...rest, env: { APP_ENV: 'production', LN_FLAGS_ON: 'linkedin' } });
    assert.equal(bad.status === 'skipped' && bad.reason, 'flags_invalidas');
    assert.deepEqual(transport.calls, []);
    assert.equal((await postPublishedArticleLinkedIn(published('S1'), { ...rest, env: { APP_ENV: 'staging', LN_FLAGS_ON: 'linkedin' } })).status, 'posted');
    assert.equal((await postPublishedArticleLinkedIn(published('P1'), { ...rest, env: { APP_ENV: 'production' } })).status, 'posted');
  });

  const cases: [string, () => ArticleRecord, string][] = [
    ['patrocinado', () => published('S1', {}, { patrocinado: true, rotuloPublieditorial: 'Publieditorial' }), 'patrocinado'],
    ['tipo patrocinado', () => published('S2', {}, { tipoConteudo: 'patrocinado' }), 'patrocinado'],
    ['rótulo de publieditorial', () => published('S3', {}, { rotuloPublieditorial: 'Conteúdo patrocinado' }), 'patrocinado'],
    ['correção (status corrigido)', () => published('C1', { status: 'corrigido' }), 'correcao'],
    ['correção (errata publicada)', () => published('C2', { notices: [{ caseId: 'k', kind: 'erratum', text: 'Errata', at: '2026-12-05T12:00:00.000Z' }] }), 'correcao'],
    ['correção (correctedAt)', () => published('C3', { publication: { ...published('C3').publication!, correctedAt: '2026-12-05T12:00:00.000Z' } }), 'correcao'],
    ['conteúdo simulado (matéria de demonstração)', () => published('M1', { publication: { ...published('M1').publication!, isMock: true } }), 'mock'],
    ['sem evidência', () => published('F1', { evidences: [] }), 'sem_fonte_real'],
    ['evidência de exemplo', () => published('F2', { evidences: [evidence('ev1', 'https://fonte.example/x')] }), 'sem_fonte_real'],
    ['evidência suspeita', () => published('F3', { evidences: [evidence('ev1', 'https://www.programa-exemplo.com.br/r', { suspicious: true })] }), 'sem_fonte_real'],
    ['não publicada', () => published('N1', { status: 'aprovado' as ArticleRecord['status'] }), 'materia_nao_publicada'],
    ['número sem fato com fonte', () => published('N2', {}, { headline: 'Programa muda validade para 36 meses' }), 'regra_de_copy'],
    ['sem slug nem URL do portal', () => published('U1', { publication: { ...published('U1').publication!, url: 'https://staging.example/x' } }, { slug: '' }), 'sem_link_canonico'],
    ['imagem de terceiro sem base de direito', () => published('I1', {}, { image: { mode: 'source_image', sourceId: 'fonte-teste', url: 'https://fonte.com.br/i.jpg', credit: 'Fonte', creditLink: 'https://fonte.com.br', basis: null } }), 'sem_imagem_aprovada'],
  ];
  for (const [name, mk, reason] of cases) {
    test(`não posta: ${name} → ${reason}`, async () => {
      const r = await postPublishedArticleLinkedIn(mk(), deps);
      assert.equal(r.status === 'skipped' && r.reason, reason, JSON.stringify(r));
      assert.deepEqual(transport.calls, []);
    });
  }

  test('sem configuração do mLabs: não envia', async () => {
    const r = await postPublishedArticleLinkedIn(published(), { ...deps, live: undefined });
    assert.equal(r.status === 'skipped' && r.reason, 'mlabs_nao_configurado');
  });
});

describe('falhas do mLabs: novas tentativas e registro; nunca lança', () => {
  test('falha transitória: tenta de novo com espera crescente e o mesmo requestId', async () => {
    transport.failNext = 2;
    const r = await postPublishedArticleLinkedIn(published(), deps);
    assert.equal(r.status === 'posted' && r.attempts, 3);
    assert.deepEqual(sleeps, [2000, 8000]);
    assert.equal(new Set(creates().map((c) => c.args.requestId)).size, 1);
    assert.equal(transport.count('scheduled'), 1);
  });

  test('falha persistente: 1 + 3 tentativas, falha registrada, sem exceção; a matéria não é reenviada depois', async () => {
    transport.failNext = 99;
    const r = await postPublishedArticleLinkedIn(published(), deps);
    assert.equal(r.status === 'failed' && r.attempts, 4);
    assert.deepEqual(sleeps, [2000, 8000, 30000]);
    const again = await postPublishedArticleLinkedIn(published(), deps);
    assert.equal(again.status === 'skipped' && again.reason, 'duplicado');
  });

  test('erro inesperado (registro fora do ar, observador quebrado, entrada nula) vira `failed`; o gancho nunca rejeita', async () => {
    const broken = { get: async () => { throw new Error('banco fora'); }, putIfAbsent: async () => { throw new Error('banco fora'); }, delete: async () => undefined };
    const r = await postPublishedArticleLinkedIn(published(), { ...deps, ledger: broken });
    assert.equal(r.status, 'failed');
    const hook = createLinkedInAutoPostHook({ ...deps, ledger: broken, onResult: () => { throw new Error('observador quebrado'); } });
    await hook(published());
    await hook(null as unknown as AutoPostArticle);
    transport.failNext = 99;
    await createLinkedInAutoPostHook(deps)(published('F9'));
    assert.equal(transport.count('scheduled'), 0);
  });
});

describe('peças e ambiente', () => {
  test('crédito da fonte: domínios distintos (até 2); domínio com dígito vai como URL', () => {
    assert.equal(sourceCreditLine([{ text: 'a', source: 'https://www.valor.com.br/x' }, { text: 'b', source: 'https://valor.com.br/y' }, { text: 'c', source: 'https://g1.globo.com/z' }]), 'Fonte: valor.com.br, https://g1.globo.com');
  });

  test('gancho a partir do ambiente: sem flag, sem token, canal ou perfil fora da allowlist → nenhuma requisição', async () => {
    let fetches = 0;
    const fetchImpl = (async () => { fetches++; throw new Error('não deveria chamar'); }) as unknown as typeof fetch;
    const seen: LinkedInAutoPostResult[] = [];
    const onResult = (r: LinkedInAutoPostResult) => void seen.push(r);
    await createLinkedInAutoPostFromEnv({ MLABS_MCP_TOKEN: 'tok-de-teste' }, { ledger, fetchImpl, onResult })(published());
    await createLinkedInAutoPostFromEnv({ APP_ENV: 'production' }, { ledger, fetchImpl, onResult })(published());
    await createLinkedInAutoPostFromEnv({ APP_ENV: 'production', MLABS_MCP_TOKEN: 'tok-de-teste', MLABS_LINKEDIN_CHANNEL: 'instagram' }, { ledger, fetchImpl, onResult })(published());
    await createLinkedInAutoPostFromEnv({ APP_ENV: 'production', MLABS_MCP_TOKEN: 'tok-de-teste', MLABS_LINKEDIN_PROFILE_ID: 'ext_OUTRO' }, { ledger, fetchImpl, onResult })(published());
    assert.deepEqual(seen.map((r) => r.status === 'skipped' && r.reason), ['flag_linkedin_desligada', 'mlabs_nao_configurado', 'canal_nao_permitido', 'perfil_nao_permitido']);
    assert.equal(fetches, 0);
  });
});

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
import { SimulatedRasterizer } from '../pipeline/raster-upload.mock';
import { PhotoRefusal } from '../pipeline/article-photo';
import { T01_PHOTO_BOX, type T01Photo } from '../creative/news-gradient';
import { McpHttpError } from '../mlabs/mcp-http-types';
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
  env = { LN_LINKEDIN_LINK_FALLBACK: '1' }; // comportamento antigo (preview de link); o modo DP-126 tem testes próprios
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
    // DP-128: o post fala com a voz do LN, sem "Fonte:" nem "Imagem:" no texto
    assert.equal(content.includes('Fonte:'), false);
    assert.equal(content.includes('Imagem:'), false);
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
      const off = await postPublishedArticleLinkedIn(published(), { ...rest, env: { ...e, LN_LINKEDIN_LINK_FALLBACK: '1' } });
      assert.equal(off.status === 'skipped' && off.reason, 'flag_linkedin_desligada', JSON.stringify(e));
    }
    const bad = await postPublishedArticleLinkedIn(published(), { ...rest, env: { APP_ENV: 'production', LN_FLAGS_ON: 'linkedin', LN_LINKEDIN_LINK_FALLBACK: '1' } });
    assert.equal(bad.status === 'skipped' && bad.reason, 'flags_invalidas');
    assert.deepEqual(transport.calls, []);
    assert.equal((await postPublishedArticleLinkedIn(published('S1'), { ...rest, env: { APP_ENV: 'staging', LN_FLAGS_ON: 'linkedin', LN_LINKEDIN_LINK_FALLBACK: '1' } })).status, 'posted');
    assert.equal((await postPublishedArticleLinkedIn(published('P1'), { ...rest, env: { APP_ENV: 'production', LN_LINKEDIN_LINK_FALLBACK: '1' } })).status, 'posted');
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

describe('post de IMAGEM com o card T01 (mLabs, PUT e rasterizador simulados)', () => {
  let rasterizer: SimulatedRasterizer;
  let photoCalls: { url: string; credit: string }[];
  const fakePhoto = async (url: string, credit: string): Promise<T01Photo> => {
    photoCalls.push({ url, credit });
    return { dataUri: `data:image/jpeg;base64,${Buffer.from(`foto-sintetica:${url}`).toString('base64')}`, width: T01_PHOTO_BOX.width, height: T01_PHOTO_BOX.height, credit };
  };
  const withPhoto = (id: string) => published(id, {}, {
    image: { mode: 'source_image', sourceId: 'fonte-teste', url: 'https://www.programa-exemplo.com.br/og.jpg', credit: 'Divulgação/Programa Exemplo', creditLink: 'https://www.programa-exemplo.com.br', basis: { kind: 'authorization', reference: 'DP-119-og-image', registeredAt: '2026-12-05T12:00:00.000Z', validatedBy: 'editor-teste' } },
  });
  const imageDeps = (over: Partial<NonNullable<LinkedInAutoPostDeps['live']>> = {}): LinkedInAutoPostDeps => ({
    ...deps, live: { transport, profileId: PROFILE, rasterizer, putBytes: transport.putBytes, loadPhoto: fakePhoto, ...over },
  });

  beforeEach(() => {
    rasterizer = new SimulatedRasterizer();
    photoCalls = [];
  });

  test('matéria com foto oficial aprovada: card T01 com a foto → prepare_media_upload (linkedin) → create_post com imageIds, SEM urlData', async () => {
    const r = await postPublishedArticleLinkedIn(withPhoto('IMG-1'), imageDeps());
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.equal(r.format, 'imagem');
    assert.equal(r.photo, 'fonte');
    assert.equal(r.imageFallback, undefined);
    assert.deepEqual(photoCalls, [{ url: 'https://www.programa-exemplo.com.br/og.jpg', credit: 'Divulgação/Programa Exemplo' }]);
    assert.equal(rasterizer.calls, 1);
    const tools = transport.calls.map((c) => c.tool);
    assert.equal(tools[0], 'prepare_media_upload');
    assert.equal(tools.at(-1), 'create_post');
    assert.ok(tools.every((t) => ['prepare_media_upload', 'get_media_upload', 'create_post'].includes(t)));
    const prep = transport.calls[0]!.args;
    assert.deepEqual(prep.channels, ['linkedin']);
    assert.equal(prep.mimeType, 'image/png');
    const args = creates()[0]!.args;
    assert.deepEqual(validateCreatePostArgs(args, NOW), []);
    assert.deepEqual(Object.keys(args).sort(), ['channels', 'content', 'imageIds', 'labels', 'profileId', 'requestId', 'scheduledAt', 'status']);
    assert.deepEqual(args.channels, ['linkedin']);
    assert.equal(args.urlData, undefined);
    assert.equal((args.imageIds as string[]).length, 1);
    assert.match(String((args.imageIds as string[])[0]), /^SIM-IMG-/);
    assert.equal(args.requestId, requestIdFor('IMG-1:linkedin:auto:v1'));
    const content = String(args.content);
    assert.ok(content.includes('Leia a matéria completa: https://www.loyaltynews.com.br/noticia/'), 'o link canônico com UTM continua no texto');
    assert.match(content, /utm_source=linkedin/);
    assert.equal(content.includes('Imagem:'), false, 'DP-128: o crédito da foto fica sobre a foto do card, não no texto');
    for (const re of FORBIDDEN_IN_POST) assert.doesNotMatch(content, re);
    const h = createHash('sha256').update(linkedinAutoPostKey('IMG-1')).digest('hex').slice(0, 40);
    assert.equal((await ledger.get(`lipost:${h}:formato`))?.imageId, 'imagem:fonte');
    assert.equal((await ledger.get(`lipost:${h}:ok`))?.imageId, r.receipt.id);
  });

  test('sem foto aprovada (ilustração conceitual): card T01 com a ilustração da marca; nenhuma foto é buscada', async () => {
    const r = await postPublishedArticleLinkedIn(published('IMG-2'), imageDeps());
    assert.equal(r.status === 'posted' && r.format, 'imagem', JSON.stringify(r));
    assert.equal(r.status === 'posted' && r.photo, 'ilustracao');
    assert.deepEqual(photoCalls, []);
    assert.ok(creates()[0]!.args.imageIds);
  });

  test('foto recusada (rede, SSRF, tamanho): o card sai com a ilustração e o texto deixa de creditar a foto que não aparece', async () => {
    const r = await postPublishedArticleLinkedIn(withPhoto('IMG-3'), imageDeps({ loadPhoto: async () => { throw new PhotoRefusal('ip_nao_publico'); } }));
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.equal(r.format, 'imagem');
    assert.equal(r.photo, 'ilustracao');
    assert.equal(r.imageFallback, 'foto:PhotoRefusal:ip_nao_publico');
    const content = String(creates()[0]!.args.content);
    assert.equal(content.includes('Imagem: Divulgação'), false);
  });

  test('envio do card falhou: sai o preview de link (como antes), com a MESMA chave, e o motivo vai no resultado', async () => {
    transport.mediaFail.prepare = true;
    const r = await postPublishedArticleLinkedIn(withPhoto('IMG-4'), imageDeps());
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.equal(r.format, 'link');
    assert.equal(r.imageFallback, 'envio:preparo_falhou');
    assert.equal(r.idempotencyKey, 'IMG-4:linkedin:auto:v1');
    const args = creates()[0]!.args;
    assert.equal(args.imageIds, undefined);
    assert.equal((args.urlData as { url: string }).url.startsWith('https://www.loyaltynews.com.br/noticia/'), true);
    assert.equal(args.requestId, requestIdFor('IMG-4:linkedin:auto:v1'));
    assert.equal(creates().length, 1);
    const h = createHash('sha256').update(linkedinAutoPostKey('IMG-4')).digest('hex').slice(0, 40);
    assert.equal((await ledger.get(`lipost:${h}:formato`))?.imageId, 'link:envio:preparo_falhou');
  });

  test('mLabs recusa o post de imagem: sai o preview de link com chave derivada (nada foi criado); um único post', async () => {
    const refusing: McpTransport = {
      call: async (tool, args) => {
        if (tool === 'create_post' && args.imageIds) {
          transport.calls.push({ tool: 'create_post(recusado)', args });
          throw new McpHttpError('ferramenta_recusou');
        }
        return transport.call(tool, args);
      },
    };
    const r = await postPublishedArticleLinkedIn(withPhoto('IMG-5'), imageDeps({ transport: refusing }));
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.equal(r.format, 'link');
    assert.equal(r.imageFallback, 'post_imagem:McpHttpError:ferramenta_recusou');
    assert.equal(r.idempotencyKey, 'IMG-5:linkedin:auto:v1:link');
    assert.equal(r.attempts, 2);
    assert.deepEqual(sleeps, []);
    assert.equal(transport.count('scheduled'), 1);
    assert.ok(creates()[0]!.args.urlData);
  });

  test('card recusado (glifo fora da fonte) ou rasterizador ausente ou LN_LINKEDIN_IMAGE_POST=0: preview de link, post sai', async () => {
    const a = await postPublishedArticleLinkedIn(published('IMG-6', {}, { headline: 'Programa Exemplo abre escritório em 東京' }), imageDeps());
    assert.equal(a.status === 'posted' && a.format, 'link', JSON.stringify(a));
    assert.equal(a.status === 'posted' && a.imageFallback, 'card:glifo_ausente');
    const b = await postPublishedArticleLinkedIn(published('IMG-7'), deps);
    assert.equal(b.status === 'posted' && b.imageFallback, 'sem_rasterizador');
    env.LN_LINKEDIN_IMAGE_POST = '0';
    const c = await postPublishedArticleLinkedIn(published('IMG-8'), imageDeps());
    assert.equal(c.status === 'posted' && c.imageFallback, 'imagem_desligada');
    assert.equal(rasterizer.calls, 0);
    assert.equal(transport.media.prepares, 0);
    assert.ok(creates().every((x) => x.args.urlData && !x.args.imageIds));
  });

  test('idempotente: reenvio, nova instância e paralelo não criam outro post nem outro envio do card', async () => {
    assert.equal((await postPublishedArticleLinkedIn(withPhoto('IMG-9'), imageDeps())).status, 'posted');
    const again = await postPublishedArticleLinkedIn(withPhoto('IMG-9'), imageDeps());
    assert.equal(again.status === 'skipped' && again.reason, 'duplicado');
    const [x, y] = await Promise.all([postPublishedArticleLinkedIn(withPhoto('IMG-P'), imageDeps()), postPublishedArticleLinkedIn(withPhoto('IMG-P'), imageDeps())]);
    assert.deepEqual([x.status, y.status].sort(), ['posted', 'skipped']);
    assert.equal(creates().length, 2);
    // as duas matérias geram o MESMO card (mesma manchete e foto): o registro de envios reaproveita a imagem já enviada
    assert.equal(transport.media.prepares, 1);
  });

  test('falha transitória do post de imagem: tenta de novo com o mesmo requestId e o card já enviado (sem novo upload)', async () => {
    transport.failNext = 2;
    const r = await postPublishedArticleLinkedIn(withPhoto('IMG-10'), imageDeps());
    assert.equal(r.status === 'posted' && r.format, 'imagem', JSON.stringify(r));
    assert.equal(r.status === 'posted' && r.attempts, 3);
    assert.equal(transport.media.prepares, 1);
    assert.equal(new Set(creates().map((c) => c.args.requestId)).size, 1);
    assert.equal(transport.count('scheduled'), 1);
  });

  test('transporte de fronteira: envio do card só PNG em ["linkedin"]; consulta só por uploadId; imagem XOR link; 1 card', async () => {
    const seen: string[] = [];
    const inner: McpTransport = { call: async (tool) => { seen.push(tool); return { scheduleId: 'x' }; } };
    const t = linkedinOnlyTransport(inner, PROFILE);
    const prep = { filename: 'ln-noticia-foto-x-1080x1350-abcdef12.png', mimeType: 'image/png', sizeBytes: 10, sha256: 'a'.repeat(64), channels: ['linkedin'] };
    for (const c of OTHER_CHANNELS) await assert.rejects(() => t.call('prepare_media_upload', { ...prep, channels: [c] }), ChannelNotAllowed, c);
    await assert.rejects(() => t.call('prepare_media_upload', { ...prep, channels: ['linkedin', 'instagram'] }), ChannelNotAllowed);
    await assert.rejects(() => t.call('prepare_media_upload', { ...prep, mimeType: 'video/mp4' }), ChannelNotAllowed);
    await assert.rejects(() => t.call('prepare_media_upload', { ...prep, profileId: PROFILE }), ChannelNotAllowed);
    await assert.rejects(() => t.call('get_media_upload', { uploadId: 'u1', extra: 1 }), ChannelNotAllowed);
    const post = { profileId: PROFILE, content: 'c', channels: ['linkedin'], imageIds: ['img-1'] };
    await assert.rejects(() => t.call('create_post', { ...post, urlData: { url: 'https://www.loyaltynews.com.br/noticia/a' } }), ChannelNotAllowed);
    await assert.rejects(() => t.call('create_post', { ...post, imageIds: ['a', 'b'] }), ChannelNotAllowed);
    await assert.rejects(() => t.call('create_post', { ...post, videoIds: ['v'] }), ChannelNotAllowed);
    await assert.rejects(() => t.call('create_post', { ...post, channels: ['instagram'] }), ChannelNotAllowed);
    await assert.rejects(() => t.call('create_post', { ...post, profileId: 'ext_OUTRO' }), ChannelNotAllowed);
    assert.deepEqual(seen, []);
    await t.call('prepare_media_upload', prep);
    await t.call('get_media_upload', { uploadId: 'SIM-UP-0001' });
    await t.call('create_post', post);
    assert.deepEqual(seen, ['prepare_media_upload', 'get_media_upload', 'create_post']);
  });

  test('gancho do ambiente traz rasterizador e carregador de foto por padrão (sem rede enquanto a flag está desligada)', async () => {
    let fetches = 0;
    const fetchImpl = (async () => { fetches++; throw new Error('não deveria chamar'); }) as unknown as typeof fetch;
    const seen: LinkedInAutoPostResult[] = [];
    await createLinkedInAutoPostFromEnv({ MLABS_MCP_TOKEN: 'tok-de-teste' }, { ledger, fetchImpl, rasterizer, loadPhoto: fakePhoto, onResult: (r) => void seen.push(r) })(withPhoto('ENV-1'));
    assert.equal(seen[0]?.status === 'skipped' && seen[0].reason, 'flag_linkedin_desligada');
    assert.equal(fetches, 0);
    assert.deepEqual(photoCalls, []);
  });
});

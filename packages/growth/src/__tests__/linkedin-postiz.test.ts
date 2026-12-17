// Publicação pelo Postiz Cloud (menções a empresas) com a mLabs de reserva. Tudo simulado: fetch falso, mLabs falsa.
import { beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { FLAG_DEFAULTS, type FlagState } from '@ln/contracts';
import type { ArticleRecord } from '@ln/editorial';
import { SimulatedMlabsTransport } from '../mlabs/transport.mock';
import { InMemoryUploadLedger } from '../pipeline/raster-upload';
import { SimulatedRasterizer } from '../pipeline/raster-upload.mock';
import { T01_PHOTO_BOX, type T01Photo } from '../creative/news-gradient';
import { LOYALTY_NEWS_LINKEDIN_PROFILE_ID, postPublishedArticleLinkedIn, type LinkedInAutoPostDeps } from '../pipeline/linkedin-autopost';
import { buildPostizContent, postizFromEnv, type PostizConfig } from '../linkedin-api/postiz';
import type { CompanyPage } from '../linkedin-api/mentions';
import { mockPublishedRecord } from '../../fixtures/published-article.mock';

const NOW = new Date('2026-12-05T15:00:00.000Z');
const LI_ON: FlagState = { ...FLAG_DEFAULTS, linkedin: true };
const PAGES: CompanyPage[] = [
  { name: 'LATAM Airlines', orgId: '10116844', aliases: ['Latam'] },
  { name: 'Smiles', orgId: '3477383', aliases: [] },
];

describe('conteúdo do Postiz', () => {
  const post = 'Latam muda regra\n\nA Latam avisa <assinantes> & clientes.\n\nLeia: https://www.loyaltynews.com.br/noticia/x?utm_source=linkedin\n\n#Fidelidade';
  test('linha de menção antes do link, HTML escapado, texto sem little text', () => {
    const { html, mentioned } = buildPostizContent(post, PAGES);
    assert.deepEqual(mentioned, [{ name: 'LATAM Airlines', orgId: '10116844' }]);
    assert.equal(
      html,
      '<p>Latam muda regra</p><p></p><p>A Latam avisa &lt;assinantes&gt; &amp; clientes.</p><p></p>' +
        '<p>Na matéria: <span data-mention-id="10116844" data-mention-label="LATAM Airlines">@LATAM Airlines</span></p><p></p>' +
        '<p>Leia: https://www.loyaltynews.com.br/noticia/x?utm_source=linkedin</p><p></p><p>#Fidelidade</p>',
    );
  });
  test('sem empresa: só o texto em parágrafos', () => {
    assert.deepEqual(buildPostizContent('A\n\nB', PAGES), { html: '<p>A</p><p></p><p>B</p>', mentioned: [] });
  });
  test('configuração', () => {
    assert.equal(postizFromEnv({}), null);
    assert.equal(postizFromEnv({ LN_POSTIZ_API_KEY: 'k', LN_POSTIZ: '0' }), null);
    assert.equal(postizFromEnv({ LN_POSTIZ_API_KEY: 'k' }), null);
    assert.equal(postizFromEnv({ LN_POSTIZ_API_KEY: 'k', LN_POSTIZ: '1', LN_POSTIZ_URL: 'http://x' }), null);
    assert.equal(postizFromEnv({ LN_POSTIZ_API_KEY: 'k', LN_POSTIZ: '1' })?.baseUrl, 'https://api.postiz.com/public/v1');
  });
});

describe('auto-post: Postiz com a mLabs de reserva', () => {
  let transport: SimulatedMlabsTransport;
  let ledger: InMemoryUploadLedger;

  const fakePhoto = async (url: string, credit: string): Promise<T01Photo> => ({ dataUri: `data:image/jpeg;base64,${Buffer.from(url).toString('base64')}`, width: T01_PHOTO_BOX.width, height: T01_PHOTO_BOX.height, credit });
  const rec = (id: string): ArticleRecord => {
    const base = mockPublishedRecord();
    return {
      ...base, articleId: id,
      draft: {
        ...base.draft!, id, slug: `latam-muda-${id.toLowerCase()}`, headline: 'Latam muda regra do clube',
        resumo: 'A Latam avisa assinantes do clube que os planos mudam. Quem migrar mantém o preço.',
        image: { mode: 'source_image', sourceId: 'fonte-teste', url: 'https://www.programa-exemplo.com.br/og.jpg', credit: 'Divulgação/Programa Exemplo', creditLink: 'https://www.programa-exemplo.com.br', basis: { kind: 'authorization', reference: 'DP-119-og-image', registeredAt: '2026-12-05T12:00:00.000Z', validatedBy: 'editor-teste' } },
      },
      evidences: [{ id: 'ev1', sourceId: 'fonte-teste', url: 'https://www.programa-exemplo.com.br/r', canonicalUrl: 'https://www.programa-exemplo.com.br/r', fetchedAt: '2026-12-05T12:00:00.000Z', contentSha256: 'c'.repeat(64), title: 'R', text: 't', publishedAt: null, suspicious: false, suspiciousReasons: [] }],
      publication: { ...base.publication!, isMock: false, url: `https://www.loyaltynews.com.br/noticia/x-${id}` },
    };
  };
  let calls: Array<{ url: string; method: string; body?: unknown; auth?: string }>;
  let plan: Record<string, () => Response>;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    const auth = (init.headers as Record<string, string> | undefined)?.Authorization;
    calls.push({ url, method, auth, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
    if (url.endsWith('/integrations')) return plan.canal!();
    if (url.endsWith('/upload')) return plan.upload!();
    if (url.endsWith('/posts')) return plan.post!();
    throw new Error('rota inesperada');
  }) as unknown as typeof fetch;
  const postiz = (): PostizConfig => ({ apiKey: 'chave', baseUrl: 'https://api.postiz.com/public/v1', fetchImpl, timeoutMs: 1000 });
  const deps = (): LinkedInAutoPostDeps => ({
    ledger, env: {}, flags: () => LI_ON, now: () => NOW, sleep: async () => undefined, postiz: postiz(),
    live: { transport, profileId: LOYALTY_NEWS_LINKEDIN_PROFILE_ID, rasterizer: new SimulatedRasterizer(), putBytes: transport.putBytes, loadPhoto: fakePhoto },
  });

  beforeEach(() => {
    transport = new SimulatedMlabsTransport(() => NOW);
    ledger = new InMemoryUploadLedger();
    calls = [];
    plan = {
      canal: () => new Response(JSON.stringify([{ id: 'perfil1', identifier: 'linkedin' }, { id: 'pag1', identifier: 'linkedin-page' }]), { status: 200 }),
      upload: () => new Response(JSON.stringify({ id: 'm1', path: 'https://uploads.postiz.com/m1.png' }), { status: 201 }),
      post: () => new Response(JSON.stringify([{ postId: 'p1', integration: 'pag1' }]), { status: 201 }),
    };
  });

  test('publica pelo Postiz na página, com a menção, sem tocar na mLabs', async () => {
    const r = await postPublishedArticleLinkedIn(rec('PZ-1'), deps());
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.equal(r.via, 'postiz');
    assert.equal(r.receipt.id, 'postiz:p1');
    assert.equal(r.mentions, 1);
    assert.equal(transport.calls.length, 0);
    assert.ok(calls.every((c) => c.auth === 'chave'));
    const body = calls.find((c) => c.url.endsWith('/posts'))!.body as {
      type: string;
      posts: Array<{ integration: { id: string }; value: Array<{ content: string; image: Array<{ id: string; path: string }> }>; settings: { __type: string } }>;
    };
    assert.equal(body.type, 'now');
    assert.equal(body.posts[0]!.integration.id, 'pag1');
    assert.equal(body.posts[0]!.settings.__type, 'linkedin-page');
    assert.deepEqual(body.posts[0]!.value[0]!.image, [{ id: 'm1', path: 'https://uploads.postiz.com/m1.png' }]);
    assert.match(body.posts[0]!.value[0]!.content, /data-mention-id="10116844"/);
  });

  test('sem canal de página (só perfil): nada publicado, cai na mLabs', async () => {
    plan.canal = () => new Response(JSON.stringify([{ id: 'perfil1', identifier: 'linkedin' }]), { status: 200 });
    const r = await postPublishedArticleLinkedIn(rec('PZ-2'), deps());
    assert.equal(r.status === 'posted' && r.via, 'mlabs', JSON.stringify(r));
    assert.equal(r.status === 'posted' && r.directFallback, 'postiz_canal:200:sem_canal');
    assert.equal(calls.some((c) => c.url.endsWith('/posts')), false);
  });

  test('post recusado com 4xx: cai na mLabs', async () => {
    plan.post = () => new Response('{}', { status: 400 });
    const r = await postPublishedArticleLinkedIn(rec('PZ-3'), deps());
    assert.equal(r.status === 'posted' && r.via, 'mlabs', JSON.stringify(r));
  });

  test('post incerto (5xx): não repete pela mLabs', async () => {
    plan.post = () => new Response('{}', { status: 502 });
    const r = await postPublishedArticleLinkedIn(rec('PZ-4'), deps());
    assert.equal(r.status, 'failed');
    assert.match(r.status === 'failed' ? r.reason : '', /^postiz_incerto:postiz_post:502/);
    assert.equal(transport.calls.length, 0);
  });

  test('sem chave: fluxo de hoje (mLabs)', async () => {
    const r = await postPublishedArticleLinkedIn(rec('PZ-5'), { ...deps(), postiz: null });
    assert.equal(r.status === 'posted' && r.via, 'mlabs', JSON.stringify(r));
    assert.equal(calls.length, 0);
  });
});

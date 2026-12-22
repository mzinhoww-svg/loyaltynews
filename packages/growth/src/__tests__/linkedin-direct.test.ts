// Publicação direta pela API do LinkedIn (menções a empresas) com a mLabs de reserva. Tudo simulado: fetch falso, mLabs falsa.
import { beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { FLAG_DEFAULTS, type FlagState } from '@ln/contracts';
import type { ArticleRecord } from '@ln/editorial';
import { SimulatedMlabsTransport } from '../mlabs/transport.mock';
import { InMemoryUploadLedger } from '../pipeline/raster-upload';
import { SimulatedRasterizer } from '../pipeline/raster-upload.mock';
import { T01_PHOTO_BOX, type T01Photo } from '../creative/news-gradient';
import { LOYALTY_NEWS_LINKEDIN_PROFILE_ID, postPublishedArticleLinkedIn, type LinkedInAutoPostDeps } from '../pipeline/linkedin-autopost';
import { escapeKeepingHashtags, escapeLittleText, mentionElement } from '../linkedin-api/little-text';
import { buildCommentary, findCompanies, LINKEDIN_COMPANY_PAGES, type CompanyPage } from '../linkedin-api/mentions';
import { linkedinDirectFromEnv, tokenDaysLeft, type LinkedInDirectConfig } from '../linkedin-api/client';
import { mockPublishedRecord } from '../../fixtures/published-article.mock';

const NOW = new Date('2026-12-05T15:00:00.000Z');
const LI_ON: FlagState = { ...FLAG_DEFAULTS, linkedin: true };
const PAGES: CompanyPage[] = [
  { name: 'LATAM Airlines', orgId: '10116844', aliases: ['Latam'] },
  { name: 'Smiles', orgId: '3477383', aliases: [] },
];

describe('little text', () => {
  test('escapa os reservados e preserva hashtags', () => {
    assert.equal(escapeLittleText('a (b) [c] @d #e *f_ ~g <h> {i} |j \\'), 'a \\(b\\) \\[c\\] \\@d \\#e \\*f\\_ \\~g \\<h\\> \\{i\\} \\|j \\\\');
    assert.equal(escapeKeepingHashtags('Redação · #Fidelidade #Milhas (x)'), 'Redação · #Fidelidade #Milhas \\(x\\)');
    assert.equal(escapeKeepingHashtags('https://x.com/a_b?utm_source=li'), 'https://x.com/a\\_b?utm\\_source=li');
  });
  test('menção a página com id numérico', () => {
    assert.equal(mentionElement({ name: 'LATAM Airlines', orgId: '10116844' }), '@[LATAM Airlines](urn:li:organization:10116844)');
    assert.throws(() => mentionElement({ name: 'X', orgId: 'abc' }));
  });
});

describe('marcação das empresas citadas', () => {
  const PAGES_P: CompanyPage[] = [{ ...PAGES[0]!, naoAntesDe: ['Pass'] }, PAGES[1]!];
  const post = (body: string, title = 'Manchete') => `${title}\n\n${body}\n\n\nLeia a matéria completa: https://www.loyaltynews.com.br/noticia/latam-e-smiles?utm_source=linkedin\n\nRedação Loyalty News · #Fidelidade`;

  test('marca na primeira citação natural, dentro do texto; nome de produto e manchete ficam como estão', () => {
    const { commentary, mentioned } = buildCommentary(post('A Latam avisa assinantes do Clube Latam Pass.', 'Clube Latam Pass muda'), PAGES_P);
    assert.deepEqual(mentioned, [{ name: 'LATAM Airlines', orgId: '10116844' }]);
    assert.ok(commentary.startsWith('Clube Latam Pass muda\n\nA @[LATAM Airlines](urn:li:organization:10116844) avisa assinantes do Clube Latam Pass.'));
    assert.ok(!commentary.includes('Na matéria'));
    assert.ok(commentary.includes('https://www.loyaltynews.com.br/noticia/latam-e-smiles?utm\\_source=linkedin'));
    assert.ok(commentary.endsWith('#Fidelidade'));
  });

  test('"Latam Pass" sozinho não marca; várias empresas na ordem; URL, hashtag e @ não contam', () => {
    assert.deepEqual(findCompanies(post('O Latam Pass muda.'), PAGES_P), []);
    assert.deepEqual(findCompanies(post('Smiles e Latam mudam regra.'), PAGES_P).map((p) => p.name), ['Smiles', 'LATAM Airlines']);
    assert.deepEqual(findCompanies('Manchete\nTexto #Latam e @Smiles e latamairlines', PAGES_P), []);
    assert.deepEqual(findCompanies(post('Nada aqui.', 'Smiles e Latam'), PAGES).map((p) => p.name), ['Smiles']); // só na manchete: marca quando o nome escrito já é o da página (21/12/2026)
  });

  test('nome completo da página é trocado inteiro', () => {
    const { commentary } = buildCommentary('M\nA Latam Airlines avisa.', PAGES);
    assert.equal(commentary, 'M\nA @[LATAM Airlines](urn:li:organization:10116844) avisa.');
  });

  test('sem empresa do mapa: mesmo texto, só escapado', () => {
    const t = post('Programa muda regra (sem empresa).');
    assert.deepEqual(buildCommentary(t, PAGES), { commentary: escapeKeepingHashtags(t), mentioned: [] });
  });
});

describe('mapa de empresas (empresas.ts)', () => {
  test('ids numéricos, nomes únicos, sem veículo de imprensa', () => {
    const ids = new Set<string>();
    for (const e of LINKEDIN_COMPANY_PAGES.filter((p) => !p.manterTexto)) {
      assert.match(e.orgId, /^\d{1,20}$/);
      assert.ok(!ids.has(e.orgId), e.name);
      ids.add(e.orgId);
    }
    // programa sem página própria aponta para uma empresa do mapa, com o mesmo nome de página
    for (const e of LINKEDIN_COMPANY_PAGES.filter((p) => p.manterTexto)) {
      assert.ok(LINKEDIN_COMPANY_PAGES.some((p) => !p.manterTexto && p.orgId === e.orgId && p.name === e.name), e.aliases.join(', '));
    }
  });
  test('homônimas conferidas na página (22/12/2026): a certa entra, a errada nunca volta', () => {
    const id = (body: string) => findCompanies(`Manchete\n${body}`).map((p) => p.orgId);
    assert.deepEqual(id('A Anac e a IATA avisam.'), ['35689706', '164256']);
    assert.deepEqual(id('Vibra, Raízen e GPA.'), ['79871120', '2163762', '164068']);
    assert.deepEqual(id('Sicoob, Alelo e Ame Digital.'), ['1211321', '2401233', '16161956']);
    assert.deepEqual(id('O Premmia muda.'), ['79871120']);
    assert.deepEqual(id('A Getnet avisa.'), []);
    const homonimas = ['2866917', '25037907', '2910013', '10488689', '38991', '1906261', '1123771', '82882884', '1834746'];
    assert.deepEqual(LINKEDIN_COMPANY_PAGES.filter((p) => homonimas.includes(p.orgId)).map((p) => p.name), []);
  });
  test('palavras comuns e produtos não viram marcação', () => {
    const t = (body: string) => findCompanies(`Manchete\n${body}`).map((p) => p.name);
    assert.deepEqual(t('O céu azul e a esfera do gol.'), []);
    assert.deepEqual(t('O Azul Fidelidade e o TudoAzul mudam.'), ['Azul Linhas Aéreas Brasileiras']);
    assert.deepEqual(t('Ele visa a caixa, o elo, a pedra (stone), a rede, o delta e a natura do tim.'), []);
    assert.deepEqual(t('O Shell Box e a United States Navy.'), ['Raízen']);
    assert.deepEqual(t('A Gol e a Azul anunciam; Livelo e Esfera também.'), ['GOL Linhas Aéreas', 'Azul Linhas Aéreas Brasileiras', 'Livelo Brasil', 'Esfera']);
    assert.deepEqual(t('Clientes do Km de Vantagens, da Ipiranga.'), ['Km de Vantagens', 'Ipiranga']);
  });
  test('programa sem página: citação fica e a empresa dona entra entre parênteses, uma vez só', () => {
    assert.equal(buildCommentary('M\nO LATAM Pass e a Latam mudam.').commentary, 'M\nO LATAM Pass \\(@[LATAM Airlines](urn:li:organization:10116844)\\) e a Latam mudam.');
    assert.equal(buildCommentary('M\nO Marriott Bonvoy dá pontos.').commentary, 'M\nO Marriott Bonvoy \\(@[Marriott International](urn:li:organization:2311)\\) dá pontos.');
    assert.equal(buildCommentary('M\nA Azul e o Azul Fidelidade.').commentary, 'M\nA @[Azul Linhas Aéreas Brasileiras](urn:li:organization:391974) e o Azul Fidelidade.');
  });
  test('empresas estrangeiras e de pagamento também marcam (Air France, KLM, Mastercard...)', () => {
    const t = (body: string) => findCompanies(`Manchete\n${body}`).map((p) => p.name);
    assert.deepEqual(t('Air France e KLM passam a vender voos da Azul.'), ['Air France', 'KLM Royal Dutch Airlines', 'Azul Linhas Aéreas Brasileiras']);
    assert.deepEqual(t('Cartões Visa e Mastercard do Itaú dão pontos na Livelo.'), ['Visa', 'Mastercard', 'Itaú Unibanco', 'Livelo Brasil']);
    const { commentary } = buildCommentary('M\nA KLM avisa.');
    assert.equal(commentary, 'M\nA @[KLM Royal Dutch Airlines](urn:li:organization:2441) avisa.');
  });
});

describe('configuração', () => {
  test('sem token, desligado ou outra página: null', () => {
    assert.equal(linkedinDirectFromEnv({}), null);
    assert.equal(linkedinDirectFromEnv({ LN_LINKEDIN_ACCESS_TOKEN: 't', LN_LINKEDIN_DIRECT: '0' }), null);
    assert.equal(linkedinDirectFromEnv({ LN_LINKEDIN_ACCESS_TOKEN: 't', LN_LINKEDIN_ORG_ID: '999' }), null);
    const c = linkedinDirectFromEnv({ LN_LINKEDIN_ACCESS_TOKEN: 't' });
    assert.equal(c?.orgId, '145482856');
    assert.equal(c?.apiVersion, '202611');
  });
  test('dias até vencer o token', () => {
    assert.equal(tokenDaysLeft({ LN_LINKEDIN_TOKEN_EXPIRES_AT: '2026-12-10T15:00:00Z' }, NOW), 5);
    assert.equal(tokenDaysLeft({}, NOW), null);
  });
});

describe('auto-post: API direta com a mLabs de reserva', () => {
  let transport: SimulatedMlabsTransport;
  let ledger: InMemoryUploadLedger;
  let calls: Array<{ url: string; method: string; body?: unknown }>;
  let plan: Record<string, (n: number) => Response>;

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
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    calls.push({ url, method, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
    const n = calls.length;
    if (url.includes('initializeUpload')) return plan.init!(n);
    if (method === 'PUT') return plan.put!(n);
    if (url.endsWith('/rest/posts')) return plan.post!(n);
    throw new Error('rota inesperada');
  }) as unknown as typeof fetch;
  const direct = (): LinkedInDirectConfig => ({ accessToken: 'tok', orgId: '145482856', apiVersion: '202611', fetchImpl, timeoutMs: 1000 });
  const deps = (): LinkedInAutoPostDeps => ({
    ledger, env: {}, flags: () => LI_ON, now: () => NOW, sleep: async () => undefined, direct: direct(),
    live: { transport, profileId: LOYALTY_NEWS_LINKEDIN_PROFILE_ID, rasterizer: new SimulatedRasterizer(), putBytes: transport.putBytes, loadPhoto: fakePhoto },
  });

  beforeEach(() => {
    transport = new SimulatedMlabsTransport(() => NOW);
    ledger = new InMemoryUploadLedger();
    calls = [];
    plan = {
      init: () => new Response(JSON.stringify({ value: { uploadUrl: 'https://www.linkedin.com/dms-uploads/x', image: 'urn:li:image:C4E10AQ' } }), { status: 200 }),
      put: () => new Response('', { status: 201 }),
      post: () => new Response('', { status: 201, headers: { 'x-restli-id': 'urn:li:share:7300000000000000000' } }),
    };
  });

  test('publica pela API com a menção e não toca a mLabs', async () => {
    const r = await postPublishedArticleLinkedIn(rec('API-1'), deps());
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.equal(r.via, 'api');
    assert.equal(r.receipt.id, 'urn:li:share:7300000000000000000');
    assert.equal(transport.calls.length, 0);
    const body = calls.find((c) => c.url.endsWith('/rest/posts'))!.body as {
      author: string;
      visibility: string;
      commentary: string;
      content: { media: { id: string } };
    };
    assert.equal(body.author, 'urn:li:organization:145482856');
    assert.deepEqual(body.content.media.id, 'urn:li:image:C4E10AQ');
    assert.equal(body.visibility, 'PUBLIC');
    assert.match(body.commentary, /A @\[LATAM Airlines\]\(urn:li:organization:10116844\) avisa/);
    assert.doesNotMatch(body.commentary, /\bIA\b/);
    assert.equal(r.mentions, 1);
  });

  test('API recusa antes de publicar (403 no upload): sai pela mLabs como antes', async () => {
    plan.init = () => new Response('{}', { status: 403 });
    const r = await postPublishedArticleLinkedIn(rec('API-2'), deps());
    assert.equal(r.status, 'posted', JSON.stringify(r));
    if (r.status !== 'posted') return;
    assert.equal(r.via, 'mlabs');
    assert.equal(r.directFallback, 'imagem_inicio:403');
    assert.ok(transport.calls.some((c) => c.tool === 'create_post'));
    assert.equal(calls.some((c) => c.url.endsWith('/rest/posts')), false);
  });

  test('post recusado com 4xx: nada publicado, cai na mLabs', async () => {
    plan.post = () => new Response('{}', { status: 422 });
    const r = await postPublishedArticleLinkedIn(rec('API-3'), deps());
    assert.equal(r.status === 'posted' && r.via, 'mlabs', JSON.stringify(r));
  });

  test('post incerto (5xx): não repete pela mLabs, para não duplicar', async () => {
    plan.post = () => new Response('{}', { status: 503 });
    const r = await postPublishedArticleLinkedIn(rec('API-4'), deps());
    assert.equal(r.status, 'failed');
    assert.match(r.status === 'failed' ? r.reason : '', /^api_incerto:post:503/);
    assert.equal(transport.calls.length, 0);
  });

  test('sem token: o fluxo de hoje (mLabs) fica igual', async () => {
    const r = await postPublishedArticleLinkedIn(rec('API-5'), { ...deps(), direct: null });
    assert.equal(r.status === 'posted' && r.via, 'mlabs', JSON.stringify(r));
    assert.equal(calls.length, 0);
  });
});

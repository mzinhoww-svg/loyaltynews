// DP-59: blog autorizado pode ancorar; todo o resto das travas continua.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Collector } from '../collector/collector';
import { COLLECT_ON, FakeResolver, MOCK_PUBLIC_IP, MockFetcher } from '../../fixtures/mock-web.mock';
import { InMemoryEditorialStore } from '../api/store';
import { reviewSource, setSourceEnabled } from '../api/source-handlers';
import { createLlmGateway } from '../factory/llm-gateway';
import type { ChatRequest, ChatResult, ChatTransport } from '../factory/llm-gateway';
import { BLOG_ANCHOR_RULE, buildMessages } from '../factory/prompts';
import { runFactory } from '../factory/run';
import { InMemoryAuditLog } from '../pipeline/stages';
import { BLOG_ANCHOR_ALLOWLIST, isPermittedBlogAnchor } from '../rules/blog-anchor';
import { checkAnchoring, checkOriginality } from '../rules/rules';
import { registeredCollectorGuards } from '../factory/read-budget';
import { SourceRegistry } from '../sources/registry';
import { SEED_SOURCES } from '../sources/seed';
import type { Draft, Evidence, Source } from '../types';
import { decisaoInscrita } from './decisao-registrada';

const NOW = new Date('2026-11-28T12:00:00Z');
const HOST = 'passageirodeprimeira.com';
const ev = (id: string, over: Partial<Evidence> = {}): Evidence => ({
  id, sourceId: 'passageiro-de-primeira', url: `https://${HOST}/${id}`, canonicalUrl: `https://${HOST}/${id}`, fetchedAt: NOW.toISOString(), contentSha256: 'a'.repeat(64),
  title: id, text: 'texto', publishedAt: null, suspicious: false, suspiciousReasons: [], sourceTier: 'secondary', ...over,
});
const outro = (id: string) => ev(id, { sourceId: 'outro-blog', url: `https://outro.example/${id}`, canonicalUrl: `https://outro.example/${id}` });
const oficial = (id: string) => ev(id, { sourceId: 'abemf', sourceTier: 'primary', url: `https://web.abemf.com.br/${id}`, canonicalUrl: `https://web.abemf.com.br/${id}` });
const draft = (claims: Array<{ kind: 'fact' | 'number' | 'date' | 'quote'; ids: string[] }>, ids: string[], body = 'Segundo o Passageiro de Primeira, texto.'): Draft => ({
  body, evidenceIds: ids, claims: claims.map((c, i) => ({ id: `c${i}`, kind: c.kind, text: 't', evidenceIds: c.ids })),
} as unknown as Draft);
const codes = (d: Draft, evs: Evidence[]) => checkAnchoring(d, evs).findings.map((f) => `${f.code}:${f.claimId ?? ''}`);

test.skipIf(!decisaoInscrita(BLOG_ANCHOR_ALLOWLIST.decisionId))(`registro: ${BLOG_ANCHOR_ALLOWLIST.decisionId} inscrita em decisions.yaml (pulado = não inscrita nesta base)`, () => {
  assert.ok(decisaoInscrita(BLOG_ANCHOR_ALLOWLIST.decisionId));
});

test('lista: as fontes das decisões DP-59, DP-117, DP-120, DP-121, DP-130 e do refino de 17/12, secundárias no cadastro e com o mesmo host', () => {
  assert.equal(BLOG_ANCHOR_ALLOWLIST.decisionId, 'DP-59');
  assert.deepEqual(BLOG_ANCHOR_ALLOWLIST.extendedBy, ['DP-117', 'DP-120', 'DP-121', 'DP-130', 'editorias-2026-12-17', 'texto-flexivel-2026-12-21']);
  assert.deepEqual(BLOG_ANCHOR_ALLOWLIST.sources.map((s) => s.id), ['passageiro-de-primeira', 'mestre-das-milhas', 'pontos-pra-voar', 'melhores-cartoes', 'infomoney', 'seu-dinheiro', 'melhores-destinos', 'consumidor-moderno', 'passagens-promo', 'panrotas', 'mobile-time', 'startse', 'infomoney-cartoes', 'brazil-journal', 'exame', 'viaje-na-viagem', 'dinheirama', 'guia-bolso-blog', 'aeroflap', 'finsiders', 'mobile-marketing-br', 'meio-e-mensagem', 'mercado-e-consumo', 'proxxima', 'ecommerce-brasil', 'mundo-do-marketing', 'tecmundo-negocios', 'tiinside', 'administradores']);
  for (const a of BLOG_ANCHOR_ALLOWLIST.sources) {
    const s = SEED_SOURCES.find((x) => x.id === a.id)!;
    assert.equal(s.host, a.host);
    // blogs ancoram em qualquer assunto do setor; imprensa geral só com escopo fidelidade (DP-117); Consumidor Moderno (CRM & CX) sem escopo (DP-120)
    if (s.kind === 'blog' || a.decisionId === 'DP-120' || a.decisionId === 'DP-130' || a.decisionId === 'editorias-2026-12-17' || a.decisionId === 'texto-flexivel-2026-12-21') assert.equal(a.escopo, undefined);
    else { assert.equal(s.kind, 'trade_media'); assert.equal(a.escopo, 'fidelidade'); }
  }
});

test('blog autorizado ancora fato, número e data; citação continua pedindo fonte primária', () => {
  const b = ev('b');
  assert.deepEqual(codes(draft([{ kind: 'fact', ids: ['b'] }, { kind: 'number', ids: ['b'] }, { kind: 'date', ids: ['b'] }], ['b']), [b]), []);
  assert.deepEqual(codes(draft([{ kind: 'quote', ids: ['b'] }], ['b']), [b]), ['unanchored_claim:c0']);
  assert.deepEqual(codes(draft([{ kind: 'quote', ids: ['b', 'p'] }], ['b', 'p']), [b, oficial('p')]), []);
});

test('não vale: outro blog, host trocado, canônico de outro site, provedor de leitura, evidência suspeita ou sem https', () => {
  const ruins = [
    outro('o'), ev('h', { url: 'https://mau.example/h' }), ev('c', { canonicalUrl: 'https://mau.example/c' }), ev('v', { acesso: 'via-provedor' }),
    ev('s', { suspicious: true }), ev('i', { url: `http://${HOST}/i` }), ev('w', { url: `https://www.${HOST}/w` }),
  ];
  for (const e of ruins) {
    assert.equal(isPermittedBlogAnchor(e), false, e.id);
    assert.deepEqual(codes(draft([{ kind: 'number', ids: [e.id] }], [e.id]), [e]), ['needs_primary_anchor:', 'unanchored_claim:c0'], e.id);
  }
});

test('aspas: trecho de fonte secundária entre aspas é barrado mesmo com a alegação marcada como fato', () => {
  const frase = 'o programa vai dobrar os pontos de quem transferir até domingo';
  const b = ev('b', { text: `Segundo apurado, ${frase}.` });
  for (const [abre, fecha] of [['"', '"'], ['“', '”'], ['«', '»']]) {
    const d = draft([{ kind: 'fact', ids: ['b'] }], ['b'], `Segundo o Passageiro de Primeira, ${abre}${frase}${fecha}.`);
    assert.deepEqual(codes(d, [b]), ['quote_from_secondary:'], abre!);
    assert.deepEqual(codes(d, [b, oficial('p')]), ['quote_from_secondary:'], 'fonte primária sem o trecho não libera');
  }
  const noTitulo = { ...draft([], ['b']), headline: 'Programa "turbinado" volta' } as Draft;
  assert.deepEqual(codes(noTitulo, [b]), ['quote_from_secondary:']);
  const p = { ...oficial('p'), text: `Comunicado: ${frase}.` };
  assert.deepEqual(codes(draft([], ['b', 'p'], `O programa informa que "${frase}".`), [b, p]), []);
});

test('título: copiado do blog sem aspas é barrado, pelo texto ou pelo título da fonte; título próprio passa', () => {
  const b = ev('b', { title: 'Programa muda regra de transferência', text: 'Segundo apurado, o programa vai dobrar os pontos de quem transferir até domingo.' });
  const copia = (headline: string) => checkOriginality({ headline, body: 'Texto próprio.', evidenceIds: ['b'] } as unknown as Draft, [b]).findings.map((f) => f.message);
  assert.deepEqual(copia('Programa muda regra de transferência'), ['titulo copia trecho da fonte passageiro-de-primeira'], 'igual ao título da fonte');
  assert.deepEqual(copia('Programa vai dobrar os pontos de quem transferir'), [], 'DP-124: seis palavras seguidas ficam abaixo do limite de 15');
  assert.deepEqual(copia('Transferência bonificada: o que muda para os pontos'), []);
  const p = { ...oficial('p'), title: 'Associação nacional publica hoje guia completo de boas práticas para programas de fidelidade e de vantagens no país', text: 'Texto oficial sobre outro assunto.' };
  const primaria = (headline: string) => checkOriginality({ headline, body: 'Texto próprio.', evidenceIds: ['p'] } as unknown as Draft, [p]).findings.length;
  assert.equal(primaria('Associação nacional publica hoje guia completo de boas práticas para programas de fidelidade e de vantagens agora'), 1, 'DP-124: quinze palavras seguidas do título oficial');
  assert.equal(primaria('Associação nacional publica hoje guia completo de boas práticas para programas de fidelidade e clubes'), 0, 'catorze ficam abaixo do limite');
  assert.equal(primaria('Guia novo reúne orientações para quem tem programa de fidelidade'), 0, 'título próprio passa');
});

test('DP-128: o texto é da redação; o blog que ancora NÃO precisa ser nomeado no corpo (o crédito vai no bloco Fontes)', () => {
  assert.deepEqual(codes(draft([], ['b'], 'O bônus vai até domingo.'), [ev('b')]), []);
  assert.deepEqual(codes(draft([], ['b', 'p'], 'O bônus vai até domingo.'), [ev('b'), oficial('p')]), []);
});

test('mistura: número que só o outro blog diz continua barrado mesmo com o blog autorizado na matéria', () => {
  assert.deepEqual(codes(draft([{ kind: 'number', ids: ['o'] }, { kind: 'number', ids: ['b'] }], ['b', 'o']), [ev('b'), outro('o')]), ['unanchored_claim:c0']);
});

test('prompt: a regra 7 só entra quando a entrada traz blog autorizado', () => {
  const sem = buildMessages({ taskClass: 'draft', input: { evidences: [{ id: 'a', tier: 'secondary' }] } })[0]!.content;
  const com = buildMessages({ taskClass: 'draft', input: { evidences: [{ id: 'a', tier: 'blog_ancora' }] } })[0]!.content;
  assert.ok(!sem.includes(BLOG_ANCHOR_RULE));
  assert.ok(com.includes(BLOG_ANCHOR_RULE));
});

class Llm implements ChatTransport {
  calls: ChatRequest[] = [];
  constructor(private readonly sameProvider = false) {}
  async chat(req: ChatRequest): Promise<ChatResult> {
    this.calls.push(req);
    const input = JSON.parse(req.messages[1]!.content.slice(req.messages[1]!.content.indexOf('\n') + 1)) as { evidences?: Array<{ id: string }>; claims?: Array<{ id: string }> };
    const ids = (input.evidences ?? []).map((e) => e.id);
    let out: unknown = {};
    if (req.taskClass === 'triage') out = { relevant: true, editoria: 'pontos' };
    if (req.taskClass === 'context') out = { notes: [{ text: 'Contexto MOCK.', evidenceIds: ids.slice(0, 1) }] };
    if (req.taskClass === 'draft') out = {
      headline: 'MOCK: programa amplia bônus de transferência', resumo: 'Informação de exemplo atribuída ao blog MOCK.',
      body: 'Segundo o Passageiro de Primeira, o programa de exemplo oferece 90 por cento de bônus. A informação ainda não tem confirmação oficial.',
      claims: [{ id: 'c1', kind: 'number', text: '90 por cento de bônus', evidenceIds: ids }],
    };
    if (req.taskClass === 'factcheck') out = { verdicts: (input.claims ?? []).map((c) => ({ claimId: c.id, verdict: 'pass' })) };
    if (req.taskClass === 'review') out = { approve: true, issues: [] };
    const provider = this.sameProvider ? 'deepseek' : (req.excludeProviders.includes('deepseek') || !!req.excludeModels?.includes('deepseek-mock')) ? 'anthropic' : 'deepseek';
    return { ok: true, provider, model: `${provider}-mock`, text: JSON.stringify(out), usage: { inputTokens: 1, outputTokens: 1, costMicrosUsd: 0 } };
  }
}

async function rodar(llm: Llm) {
  const blog: Source = { ...SEED_SOURCES.find((s) => s.id === 'passageiro-de-primeira')!, enabled: false, termsStatus: 'pending', urlVerified: false, paywall: 'none' };
  const registry = new SourceRegistry([blog]);
  const store = new InMemoryEditorialStore();
  const ctx = (userId: string, role: 'editor_chefe' | 'admin') => ({ actor: { userId, roles: [role], mfa: true }, store, sources: registry, now: () => NOW, newId: () => 'id' });
  const rv = await reviewSource(ctx('chefe', 'editor_chefe'), { sourceId: blog.id, termsStatus: 'approved', termsNote: 'MOCK: DP-103, risco aceito.', urlVerified: true, robotsChecked: true, paywall: 'none' });
  assert.equal(rv.status, 200, JSON.stringify(rv.body));
  assert.equal((await setSourceEnabled(ctx('admin', 'admin'), { sourceId: blog.id, enabled: true })).status, 200);
  const post = `https://${HOST}/post-mock`;
  const fetcher = new MockFetcher({
    [`https://${HOST}/robots.txt`]: { status: 200, headers: {}, body: 'User-agent: *\nDisallow:' },
    [`https://${HOST}/feed/`]: { status: 200, headers: {}, body: `<rss><channel><item><title>MOCK bônus de milhas</title><link>${post}</link></item></channel></rss>` },
    [post]: { status: 200, headers: {}, body: `<html><head><title>MOCK bônus de milhas</title></head><body><article><h1>MOCK bônus de milhas</h1><p>${'Publicação fictícia sobre um bônus de 90 por cento no programa de exemplo, para teste. '.repeat(6)}</p></article></body></html>` },
  });
  const audit = new InMemoryAuditLog();
  const rep = await runFactory({
    store, registry, gateway: createLlmGateway(llm), audit, flags: { editorialCollector: true, editorialPipeline: true }, now: () => NOW,
    collector: new Collector(fetcher, { minSpacingMs: 0, now: () => NOW, resolver: new FakeResolver({ [HOST]: [[MOCK_PUBLIC_IP]] }), flags: COLLECT_ON, sleep: async () => {}, ...registeredCollectorGuards(store, 'fabrica') }),
  }, { onlySourceIds: [blog.id] });
  return { rep, store };
}

test('fábrica: post de blog autorizado sem página oficial segue, com link, regra 7 e versão registrada', async () => {
  const llm = new Llm();
  const { rep, store } = await rodar(llm);
  const a = rep.articles[0]!;
  assert.equal(a.status, 'aprovado', JSON.stringify(a));
  const rec = (await store.getArticle(a.articleId))!;
  assert.ok(rec.draft!.body.includes(`https://${HOST}/post-mock`), 'link da fonte');
  assert.equal(rec.draft!.promptVersion, 'editorial-0.10+dp59');
  assert.ok(llm.calls.find((c) => c.taskClass === 'draft')!.messages[0]!.content.includes(BLOG_ANCHOR_RULE));
  // o revisor também recebe a regra 7: sem ela recusava justamente o que a regra permite (rodada de 06/12)
  assert.ok(llm.calls.find((c) => c.taskClass === 'review')!.messages[0]!.content.includes(BLOG_ANCHOR_RULE), 'regra 7 na revisão');
  assert.ok(rec.findings.some((f) => f.code === 'blog_unconfirmed'), 'sem página oficial: achado para a revisão');
});

test('fábrica: checagem no mesmo provedor do redator continua barrando matéria de blog', async () => {
  const { rep } = await rodar(new Llm(true));
  const a = rep.articles[0]!;
  assert.equal(a.status, 'bloqueado');
  assert.ok(a.blockers.includes('cross_provider_check_failed'), a.blockers.join(','));
});

test('DP-128: piso de tamanho do corpo só quando pedido; achado revisável (reescrita guiada) com código de tom', async () => {
  const { checkBodyLength, BODY_MIN_WORDS } = await import('../rules/rules');
  const { isRevisableFinding } = await import('../pipeline/stages');
  const curto = draft([], ['b'], 'Texto curto demais.');
  assert.equal(BODY_MIN_WORDS, 120); // 180 até 21/12/2026 (texto flexível)
  const f = checkBodyLength(curto).findings;
  assert.equal(f[0]?.code, 'tone_body_too_short');
  assert.ok(isRevisableFinding(f[0]!));
  assert.deepEqual(checkBodyLength(curto, 3).findings, [], 'piso configurável');
  const longo = draft([], ['b'], Array.from({ length: 130 }, (_, i) => `palavra${i}`).join(' '));
  assert.deepEqual(checkBodyLength(longo).findings, []);
});

test('11/12/2026: aspas de fonte secundária pedem reescrita guiada (sem aspas), não barram de cara; número sem âncora continua barrando', async () => {
  const { isRevisableFinding, revisionFeedback } = await import('../pipeline/stages');
  assert.ok(isRevisableFinding({ code: 'quote_from_secondary', message: 'trecho entre aspas sem fonte primária' }));
  assert.ok(isRevisableFinding({ code: 'unanchored_claim', message: 'citação sustentada só por fonte secundária: precisa constar em fonte primária' }));
  assert.ok(!isRevisableFinding({ code: 'unanchored_claim', message: 'número ou data sustentado só por fonte secundária sem autorização para ancorar' }));
  assert.ok(!isRevisableFinding({ code: 'needs_primary_anchor', message: 'x' }));
  const fb = revisionFeedback(draft([], ['b'], 'Corpo.'), [], [{ code: 'quote_from_secondary', message: 'x' }]);
  assert.ok(fb.some((x) => /tire todas as aspas/.test(x.message)));
});

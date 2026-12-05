import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { BudgetGate, MemoryLedgerStore, gateConfigFromPolicy, loadPolicyFile, type GateConfig } from '@ln/modelops';
import { ImageRights, imageLabel } from '@ln/contracts';
import { checkImage } from '../../rules/rules';
import {
  ILLUSTRATION_CREDIT_LINE, ILLUSTRATION_PALETTE, ILLUSTRATION_PROHIBITIONS, buildIllustrationAlt, buildIllustrationPrompt, createIllustrateHook,
  createMediaLibraryStorage, createOpenRouterImageClient, generateArticleIllustration, illustrationMotifs, rasterInfo, tryGenerateArticleIllustration,
} from '../index';
import type { IllustrationBudget, IllustrationDeps, ImageGenResult, ImageModelClient, MultipartPost } from '../index';
import * as pkg from '../../index';

// ---------- fixtures ----------
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
/** Cabeçalho PNG válido (assinatura + IHDR) com as dimensões pedidas e um pouco de corpo. */
const png = (w = 1344, h = 768, seed = 0) =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be32(w), ...be32(h), 8, 6, 0, 0, 0, ...Array.from({ length: 64 }, (_, i) => (i * 7 + seed) % 251)]);

const ARTICLE = { articleId: 'art-1', headline: 'Smiles e Gol ampliam resgate de milhas em passagens para a Europa', editoria: 'pontos', tipoConteudo: 'noticia' };
const NOW = new Date('2026-12-05T12:00:00Z');

/** Gate com verba de imagem (a política vigente tem images = 0; aqui simulamos a política que a liberar). */
function imageGate(store = new MemoryLedgerStore()): { gate: BudgetGate; store: MemoryLedgerStore } {
  const usd = 1_000_000;
  const cfg: GateConfig = {
    capMicro: 50 * usd, providerAllocationMicro: { 'black-forest-labs': 2 * usd, openai: 20 * usd }, imageAllocationMicro: 2 * usd, escalationSublimitMicro: 5 * usd,
    reserveMicro: 8 * usd, reserveTaskIds: [], qualificationCapMicro: 0,
    ceilingMicro: { premium: 35 * usd, non_essential: 40 * usd, essential: 42 * usd, reserve: 50 * usd },
  };
  return { gate: new BudgetGate(cfg, store), store };
}

function fakeImages(result: ImageGenResult | (() => Promise<ImageGenResult>)): ImageModelClient & { calls: { prompt: string; model: string }[] } {
  const calls: { prompt: string; model: string }[] = [];
  return {
    calls,
    async generate(i) { calls.push(i); return typeof result === 'function' ? result() : result; },
  };
}
const okGen = (bytes = png(), cost: number | null = 0.0141): ImageGenResult => ({ ok: true, bytes, generationId: 'gen-123', costUsd: cost, model: 'black-forest-labs/flux.2-klein-4b' });

/** Upload falso com a MESMA forma de resposta da rota /api/midia/arquivo. */
function fakeUpload(over: Partial<{ status: number; origem: string }> = {}): MultipartPost & { forms: FormData[] } {
  const forms: FormData[] = [];
  const fn = (async ({ form }) => {
    forms.push(form);
    const meta = JSON.parse(String(form.get('metadados')));
    return { status: over.status ?? 201, body: { data: { id: 'med-9', direitos: { ...meta.direitos, origem: over.origem ?? meta.direitos.origem, url: 'https://loyaltynews.example/api/midia/med-9/arquivo' } } } };
  }) as MultipartPost & { forms: FormData[] };
  fn.forms = forms;
  return fn;
}

function deps(over: Partial<IllustrationDeps> = {}) {
  const { gate } = imageGate();
  const upload = fakeUpload();
  const images = fakeImages(okGen());
  const d: IllustrationDeps = { images, budget: gate, storage: createMediaLibraryStorage(upload), now: () => NOW, ...over };
  return { d, gate: d.budget as BudgetGate, upload, images: d.images as ReturnType<typeof fakeImages> };
}

// ---------- prompt seguro ----------
describe('prompt seguro e texto alternativo', () => {
  it('usa a paleta verde-petróleo da marca, estilo editorial plano e TODAS as proibições (pessoas, rostos, logotipos, marcas, texto)', () => {
    const p = buildIllustrationPrompt(ARTICLE);
    for (const hex of Object.values(ILLUSTRATION_PALETTE)) expect(p).toContain(hex);
    expect(p).toMatch(/petrol green #153C3C/);
    expect(p).toMatch(/Flat editorial illustration/);
    for (const rule of ILLUSTRATION_PROHIBITIONS) expect(p).toContain(rule);
    expect(p).toMatch(/no faces/);
    expect(p).toMatch(/no company logos/);
    expect(p).toMatch(/trademarks/);
    expect(p).toMatch(/no text, letters/);
  });

  it('a manchete nunca entra no prompt: nomes de empresas e pessoas não chegam ao modelo; só motivos genéricos da lista fechada', () => {
    const headlines = [
      'Smiles e Gol ampliam resgate de milhas em passagens para a Europa',
      'Lula sanciona lei que muda regras do Pix para Nubank e Itaú',
      'Elon Musk anuncia cartão da Tesla com cashback na Amazon',
    ];
    for (const headline of headlines) {
      const p = buildIllustrationPrompt({ headline, editoria: 'mercado' });
      for (const name of ['Smiles', 'Gol ', 'Europa', 'Lula', 'Nubank', 'Itaú', 'Itau', 'Elon', 'Musk', 'Tesla', 'Amazon', 'Pix']) expect(p).not.toContain(name);
    }
    expect(illustrationMotifs(ARTICLE).map((m) => m.en)).toEqual([
      'a simplified airplane silhouette gliding over geometric clouds',
      'stylized reward tokens stacked along a rising arc',
    ]);
  });

  it('sem conceito reconhecido, usa o motivo da editoria; editoria desconhecida cai no genérico', () => {
    expect(illustrationMotifs({ headline: 'Novidade da semana', editoria: 'regulacao' })).toHaveLength(1);
    expect(buildIllustrationPrompt({ headline: 'Novidade da semana', editoria: 'regulacao' })).toContain('balance scale');
    expect(buildIllustrationPrompt({ headline: 'Novidade da semana', editoria: 'xyz' })).toContain('interlocking geometric shapes');
  });

  it('alt em português, descritivo, com o prefixo "Ilustração conceitual: " e sem citar IA, modelo ou ferramenta (D09)', () => {
    const alt = buildIllustrationAlt({ headline: 'Banco lança app com IA para clientes de cartão', editoria: 'tech' });
    expect(alt.startsWith('Ilustração conceitual: ')).toBe(true);
    expect(alt).toMatch(/verde-petróleo/);
    const chk = checkImage({ mode: 'conceptual', url: 'https://x.example/a.png', alt, generatedBy: 'm', promptVersion: 'v', promptSha256: 'a'.repeat(64), humanReview: { reviewedBy: 'u', at: 'now', limitsConfirmed: true } });
    expect(chk.findings).toEqual([]);
  });

  it('a paleta é a mesma dos tokens do design system (packages/ui/tokens/design.tokens.json)', () => {
    const tokens = JSON.parse(readFileSync(fileURLToPath(new URL('../../../../ui/tokens/design.tokens.json', import.meta.url)), 'utf8')) as { colors: Record<string, string> };
    expect(ILLUSTRATION_PALETTE).toEqual(tokens.colors);
  });
});

// ---------- dimensões pelo conteúdo ----------
describe('rasterInfo', () => {
  it('lê PNG, JPEG e WebP pelo cabeçalho; lixo e SVG viram null', () => {
    expect(rasterInfo(png(1024, 576))).toEqual({ mime: 'image/png', width: 1024, height: 576 });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x02, 0x40, 0x04, 0x00, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
    expect(rasterInfo(jpeg)).toEqual({ mime: 'image/jpeg', width: 1024, height: 576 });
    const webpX = new Uint8Array(30);
    webpX.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0); webpX.set([...'WEBPVP8X'].map((c) => c.charCodeAt(0)), 8);
    webpX.set([0xff, 0x03, 0x00, 0x3f, 0x02, 0x00], 24); // 1024 × 576
    expect(rasterInfo(webpX)).toEqual({ mime: 'image/webp', width: 1024, height: 576 });
    expect(rasterInfo(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(rasterInfo(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

// ---------- fluxo completo com cliente falso ----------
describe('generateArticleIllustration (cliente falso)', () => {
  it('BudgetGate do modelops encaixa na porta de orçamento (tipo estrutural)', () => {
    const b: IllustrationBudget = imageGate().gate;
    expect(typeof b.reserve).toBe('function');
  });

  it('sucesso: cobra no ledger pelo custo real, guarda no acervo de mídia e devolve url, dimensões, alt, crédito e marca de IA', async () => {
    const { d, gate, upload, images } = deps();
    const r = await generateArticleIllustration(ARTICLE, d);
    expect(r).not.toBeNull();
    expect(r).toMatchObject({
      url: 'https://loyaltynews.example/api/midia/med-9/arquivo', width: 1344, height: 768, mime: 'image/png',
      credit: 'Ilustração conceitual gerada por IA · Loyalty News', aiGenerated: true, label: 'Ilustração conceitual', costUsd: 0.0141, mediaId: 'med-9',
    });
    expect(r!.credit).toBe(ILLUSTRATION_CREDIT_LINE);
    expect(r!.alt).toMatch(/^Ilustração conceitual: silhueta simplificada de avião/);
    // imagem da matéria = ImageRights válido, crédito institucional, rótulo do Portal
    expect(ImageRights.safeParse(r!.rights).success).toBe(true);
    expect(r!.rights).toEqual({ url: r!.url, origem: 'ilustracao_gerada', credito: 'Loyalty News', baseDeDireito: 'gerada_ia', edicoes: [], textoAlternativo: r!.alt });
    expect(imageLabel(r!.rights)).toBe('Ilustração conceitual');
    // registro interno para Draft.image (sem revisão humana: o gate do ADR-018 exige a confirmação)
    expect(r!.decision).toMatchObject({ mode: 'conceptual', url: r!.url, alt: r!.alt, generatedBy: 'black-forest-labs/flux.2-klein-4b', promptVersion: 'ln-illustration/1' });
    expect(r!.decision.promptSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(checkImage(r!.decision).findings.map((f) => f.code)).toEqual(['illustration_needs_human_review']);
    // ledger: uma reserva concept_image conciliada pelo custo real
    const snap = await gate.snapshot(NOW);
    expect(snap.totalMicro).toBe(14_100);
    expect(snap.providerMicro['black-forest-labs']).toBe(14_100);
    expect(snap.openReservations + snap.pendingReservations).toBe(0);
    // modelo chamado com o prompt seguro
    expect(images.calls).toHaveLength(1);
    expect(images.calls[0]!.model).toBe('black-forest-labs/flux.2-klein-4b');
    expect(images.calls[0]!.prompt).not.toContain('Smiles');
    // upload pela rota da biblioteca de mídia: arquivo + metadados de ilustração gerada, sem dado de geração
    const form = upload.forms[0]!;
    const meta = JSON.parse(String(form.get('metadados')));
    expect(meta).toEqual({ direitos: { origem: 'ilustracao_gerada', credito: 'Loyalty News', baseDeDireito: 'gerada_ia', edicoes: [], textoAlternativo: r!.alt } });
    const file = form.get('arquivo') as File;
    expect(file.type).toBe('image/png');
    expect(file.name).toMatch(/^ilustracao-[0-9a-f]{16}\.png$/);
    expect(JSON.stringify(meta) + file.name).not.toMatch(/flux|black-forest|prompt|gerad[ao] por/i);
  });

  it('sem usage.cost, concilia pelo teto reservado (conservador)', async () => {
    const { d, gate } = deps({ images: fakeImages(okGen(png(), null)) });
    expect(await generateArticleIllustration(ARTICLE, d)).not.toBeNull();
    expect((await gate.snapshot(NOW)).totalMicro).toBe(30_000);
  });

  it('política vigente (DP-02 v5, verba de imagens 0): o orçamento recusa, o modelo não é chamado e o resultado é null', async () => {
    const check = loadPolicyFile(fileURLToPath(new URL('../../../../modelops/fixtures/model.policy.proposto-DP02-v5.json', import.meta.url)));
    expect(check.ok).toBe(true);
    const gate = new BudgetGate(gateConfigFromPolicy(check.policy!), new MemoryLedgerStore());
    const outcomes: unknown[] = [];
    const images = fakeImages(okGen());
    const r = await tryGenerateArticleIllustration(ARTICLE, { ...deps().d, budget: gate, images, onOutcome: (o) => outcomes.push(o) });
    expect(r).toMatchObject({ ok: false, reason: 'budget_refused' });
    expect(images.calls).toHaveLength(0);
    expect(outcomes).toHaveLength(1);
    // mesmo com o provedor da verba de 20 (openai), a verba de imagens 0 recusa
    const r2 = await tryGenerateArticleIllustration({ ...ARTICLE, articleId: 'art-2' }, { ...deps().d, budget: gate, images, budgetProvider: 'openai' });
    expect(r2).toMatchObject({ ok: false, reason: 'budget_refused' });
    expect((r2 as { detail: string }).detail).toMatch(/^image_allocation_zero/);
    expect(images.calls).toHaveLength(0);
  });

  it('recusa sem cobrança (ex.: 402 sem crédito) libera a reserva e devolve null', async () => {
    const { d, gate } = deps({ images: fakeImages({ ok: false, kind: 'no_charge', status: 402, detail: 'HTTP 402' }) });
    expect(await generateArticleIllustration(ARTICLE, d)).toBeNull();
    const snap = await gate.snapshot(NOW);
    expect(snap.totalMicro).toBe(0);
    expect(snap.openReservations + snap.pendingReservations).toBe(0);
  });

  it('falha incerta (rede/tempo/5xx) deixa a reserva pendente (conta no teto) e devolve null', async () => {
    const { d, gate } = deps({ images: fakeImages({ ok: false, kind: 'uncertain', status: null, detail: 'falha de transporte' }) });
    expect(await generateArticleIllustration(ARTICLE, d)).toBeNull();
    const snap = await gate.snapshot(NOW);
    expect(snap.pendingReservations).toBe(1);
    expect(snap.totalMicro).toBe(30_000);
  });

  it('resposta sem imagem utilizável ou conteúdo não raster: cobrado, mas null', async () => {
    const a = deps({ images: fakeImages({ ok: false, kind: 'invalid_output', status: 200, detail: 'sem imagem', generationId: 'g', costUsd: 0.01 }) });
    expect(await generateArticleIllustration(ARTICLE, a.d)).toBeNull();
    expect((await a.gate.snapshot(NOW)).totalMicro).toBe(10_000);
    const b = deps({ images: fakeImages(okGen(new TextEncoder().encode('<svg/>'))) });
    expect(await tryGenerateArticleIllustration(ARTICLE, b.d)).toMatchObject({ ok: false, reason: 'invalid_image' });
    expect(b.upload.forms).toHaveLength(0);
  });

  it('acervo recusa ou falha: null (a matéria segue com a placa da marca)', async () => {
    const up = fakeUpload({ status: 503 });
    const a = deps({ storage: createMediaLibraryStorage(up) });
    expect(await tryGenerateArticleIllustration(ARTICLE, a.d)).toMatchObject({ ok: false, reason: 'storage_failed' });
    // deduplicação devolveu registro com outra origem: não reaproveita
    const b = deps({ storage: createMediaLibraryStorage(fakeUpload({ origem: 'propria' })) });
    expect(await generateArticleIllustration(ARTICLE, b.d)).toBeNull();
  });

  it('cobertura de evento, patrocinado, opinião, análise e entrevista ficam sem ilustração gerada, sem gasto', async () => {
    for (const tipoConteudo of ['cobertura_evento', 'patrocinado', 'opiniao', 'analise', 'entrevista']) {
      const { d, gate, images } = deps();
      expect(await tryGenerateArticleIllustration({ ...ARTICLE, tipoConteudo }, d)).toMatchObject({ ok: false, reason: 'content_type_excluded' });
      expect(images.calls).toHaveLength(0);
      expect((await gate.snapshot(NOW)).totalMicro).toBe(0);
    }
  });

  it('idempotente por matéria: a segunda chamada para a mesma matéria é recusada pelo ledger e não cobra de novo', async () => {
    const { d, gate, images } = deps();
    expect(await generateArticleIllustration(ARTICLE, d)).not.toBeNull();
    const again = await tryGenerateArticleIllustration(ARTICLE, d);
    expect(again).toMatchObject({ ok: false, reason: 'budget_refused' });
    expect((again as { detail: string }).detail).toMatch(/^duplicate_execution/);
    expect(images.calls).toHaveLength(1);
    expect((await gate.snapshot(NOW)).totalMicro).toBe(14_100);
  });

  it('nunca lança: erro em qualquer porta vira null (determinístico)', async () => {
    const boom: IllustrationBudget = { reserve: async () => { throw new Error('ledger fora'); }, commit: vi.fn(), release: vi.fn(), markPending: vi.fn() };
    const { d } = deps({ budget: boom });
    await expect(generateArticleIllustration(ARTICLE, d)).resolves.toBeNull();
    const t = deps({ images: { generate: async () => { throw new Error('x'); } } });
    await expect(generateArticleIllustration(ARTICLE, t.d)).resolves.toBeNull();
    expect((await t.gate.snapshot(NOW)).openReservations).toBe(1); // reserva aberta conta no teto até a conciliação
    await expect(generateArticleIllustration({ ...ARTICLE, headline: '' }, deps().d)).resolves.toBeNull();
  });

  it('hook da fábrica: createIllustrateHook(deps)(article) e exportação pelo pacote @ln/editorial', async () => {
    const illustrate = createIllustrateHook(deps().d);
    expect((await illustrate(ARTICLE))?.aiGenerated).toBe(true);
    expect(typeof pkg.generateArticleIllustration).toBe('function');
    expect(typeof pkg.createIllustrateHook).toBe('function');
    expect(typeof pkg.createOpenRouterImageClient).toBe('function');
    expect(typeof pkg.createMediaLibraryStorage).toBe('function');
  });
});

// ---------- cliente OpenRouter com transporte falso ----------
describe('createOpenRouterImageClient (transporte falso)', () => {
  const b64 = Buffer.from(png(1024, 1024)).toString('base64');
  const ok200 = JSON.stringify({ id: 'gen-abc', model: 'black-forest-labs/flux.2-klein-4b', usage: { cost: 0.014 }, choices: [{ message: { role: 'assistant', content: null, images: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } }] } }] });

  it('monta a requisição (modalities image, usage, chave proxy-injected) e lê imagem, custo e id da geração', async () => {
    const post = vi.fn(async (_url: string, _init: { method: 'POST'; headers: Record<string, string>; body: string }) => ({ status: 200, text: async () => ok200 }));
    const r = await createOpenRouterImageClient({ post }).generate({ prompt: 'p', model: 'black-forest-labs/flux.2-klein-4b' });
    expect(r).toMatchObject({ ok: true, generationId: 'gen-abc', costUsd: 0.014, model: 'black-forest-labs/flux.2-klein-4b' });
    expect(rasterInfo((r as { bytes: Uint8Array }).bytes)).toEqual({ mime: 'image/png', width: 1024, height: 1024 });
    const [url, init] = post.mock.calls[0]!;
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init.headers.authorization).toBe('Bearer proxy-injected');
    expect(JSON.parse(init.body)).toMatchObject({ model: 'black-forest-labs/flux.2-klein-4b', modalities: ['image'], messages: [{ role: 'user', content: 'p' }], usage: { include: true } });
  });

  it('402/429/400 = sem cobrança; 500 e erro de transporte = incerto; 200 sem imagem = saída inválida; a chave nunca aparece no detalhe', async () => {
    const mk = (status: number, body: string) => createOpenRouterImageClient({ apiKey: 'sk-secreta', post: async () => ({ status, text: async () => body }) });
    const r402 = await mk(402, JSON.stringify({ error: { code: 402, message: 'requires at least $1.00 in balance' } })).generate({ prompt: 'p', model: 'm' });
    expect(r402).toMatchObject({ ok: false, kind: 'no_charge', status: 402 });
    expect(await mk(429, '{}').generate({ prompt: 'p', model: 'm' })).toMatchObject({ ok: false, kind: 'no_charge' });
    expect(await mk(500, 'oops').generate({ prompt: 'p', model: 'm' })).toMatchObject({ ok: false, kind: 'uncertain' });
    expect(await mk(200, JSON.stringify({ choices: [{ message: { content: 'texto' } }], usage: { cost: 0.01 } })).generate({ prompt: 'p', model: 'm' })).toMatchObject({ ok: false, kind: 'invalid_output', costUsd: 0.01 });
    const thrown = await createOpenRouterImageClient({ apiKey: 'sk-secreta', post: async () => { throw new TypeError('fetch failed sk-secreta'); } }).generate({ prompt: 'p', model: 'm' });
    expect(thrown).toMatchObject({ ok: false, kind: 'uncertain' });
    expect(JSON.stringify([r402, thrown])).not.toContain('sk-secreta');
  });
});

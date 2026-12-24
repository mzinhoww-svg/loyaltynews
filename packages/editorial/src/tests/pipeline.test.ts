import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Collector } from '../collector/collector';
import { MOCK_SOURCE, mockResolver, mockWeb, COLLECT_ON } from '../../fixtures/mock-web.mock';
import { goodDraftOutput, MockGateway, mockOk, MOCK_EVIDENCE_QUOTE } from '../../fixtures/mock-gateway.mock';
import { SourceRegistry } from '../sources/registry';
import { InMemoryAuditLog, MAX_DRAFT_REVISIONS, draft as draftStage, socialPack } from '../pipeline/stages';
import type { StageDeps } from '../pipeline/stages';
import type { PilotRowSink } from '../pipeline/pilot-sink';
import { InMemoryQueue, createBullmqPipeline, jobOptions, makeProcessor } from '../pipeline/queue';
import type { BullmqLike } from '../pipeline/queue';
import type { ArticleJob, JobSpec, StageOutcome } from '../pipeline/jobs';
import { queueName, STAGES } from '../pipeline/jobs';
import { buildMessages, REVIEW_CORRECTED_RULE } from '../factory/prompts';
import { RefusingGateway } from '../gateway';
import { FlagDisabled } from '../flags';
import { SIGNATURE } from '../types';

// Garantia de "sem chamada real": qualquer fetch durante os testes derruba o teste.
const realFetch = globalThis.fetch;
globalThis.fetch = (() => { throw new Error('fetch real proibido nos testes do pipeline'); }) as typeof fetch;
process.on('exit', () => { globalThis.fetch = realFetch; });

const ev = (await new Collector(mockWeb(), { minSpacingMs: 0, now: () => new Date('2026-11-23T12:00:00Z'), resolver: mockResolver(), flags: COLLECT_ON })
  .collectUrl(MOCK_SOURCE, 'https://ri.mock.example/noticias/alfa-parceria')).evidence!;

const registry = new SourceRegistry([MOCK_SOURCE]);
const FLAGS = { 'editorialPipeline': true };
const baseJob = (over: Partial<ArticleJob> = {}): ArticleJob => ({ articleId: 'a1', editoria: 'pontos', evidences: [ev], attempt: 0, ...over });
const deps = (gateway: StageDeps['gateway'], flags: StageDeps['flags'] = FLAGS) =>
  ({ gateway, registry, audit: new InMemoryAuditLog(), flags, now: () => new Date('2026-11-23T12:00:00Z') }) satisfies StageDeps;

async function run(d: StageDeps, job: ArticleJob) {
  const q = new InMemoryQueue();
  const done: StageOutcome[] = [];
  const blockedList: StageOutcome[] = [];
  const proc = makeProcessor(d, q, { onDone: (o) => { done.push(o); }, onBlocked: (o) => { blockedList.push(o); } });
  await q.enqueue({ stage: 'triage', jobId: `${job.articleId}:triage:0`, data: job });
  await q.drain(proc);
  return { q, done, blockedList };
}

test('caminho feliz: triagem → contexto → redação → checagem → revisão => article.approved, assinatura institucional', async () => {
  const gw = new MockGateway(ev.id);
  const d = deps(gw);
  const { q, done, blockedList } = await run(d, baseJob());
  assert.equal(blockedList.length, 0);
  assert.deepEqual(q.processed.map((p) => p.spec.stage), ['triage', 'context', 'draft', 'factcheck', 'review']);
  assert.ok(gw.requests.some((r) => r.taskClass === 'review'), 'editorial_review é chamada depois da checagem');
  const out = done[0]!;
  assert.equal(out.kind === 'done' && out.event, 'article.approved');
  const dr = out.kind === 'done' ? out.data.draft! : null;
  assert.equal(dr?.signature, SIGNATURE);
  assert.match(dr!.body, /Fontes:/);
  assert.equal(dr!.image.mode, 'none'); // sem base de direito => sem foto
  // todos os pedidos ao gateway: dados públicos apenas
  assert.ok(gw.requests.every((r) => r.dataClass === 'public'));
  assert.ok(d.audit.entries.some((e) => e.event === 'model_call' && e.promptVersion));
});

test('rascunho bloqueado por número fora da evidência: NÃO cria checagem nem revisão e registra o motivo', async () => {
  const gw = new MockGateway(ev.id, {
    draft: () => mockOk('deepseek', goodDraftOutput(ev.id, { body: 'O programa cresceu 87% em 2026, segundo a fonte.' })),
  });
  const r = await run(deps(gw), baseJob());
  assert.deepEqual(r.q.processed.map((p) => p.spec.stage), ['triage', 'context', 'draft', 'draft']);
  const b = r.blockedList[0]!;
  assert.ok(b.kind === 'blocked' && b.blocked.stage === 'draft');
  assert.ok(b.blocked.blockers.includes('unsupported_claim'));
  assert.ok(b.blocked.findings.some((f) => /87/.test(f.message)), 'o motivo do gate fica no achado');
  assert.equal(gw.requests.filter((x) => x.taskClass === 'factcheck').length, 0);
  assert.equal(gw.requests.filter((x) => x.taskClass === 'review').length, 0);
});

test('factcheck pending_timeout: registra pending_timeout, não vira model_disabled e NÃO enfileira revisão', async () => {
  const gw = new MockGateway(ev.id, {
    factcheck: () => ({ ok: false, refusal: 'model_disabled', detail: 'pending_timeout: tarefa t1 segue na fila (pending, via codex)', taskId: 't1' }),
  });
  const patches: Parameters<PilotRowSink['patch']>[0][] = [];
  const d = { ...deps(gw), pilotSink: { patch: async (p: Parameters<PilotRowSink['patch']>[0]) => { patches.push(p); } } } as StageDeps;
  const r = await run(d, baseJob());
  assert.deepEqual(r.q.processed.map((p) => p.spec.stage), ['triage', 'context', 'draft', 'factcheck']);
  const b = r.blockedList[0]!;
  assert.ok(b.kind === 'blocked' && b.blocked.stage === 'factcheck');
  assert.ok(b.blocked.blockers.includes('pending_timeout'));
  assert.ok(b.blocked.findings.some((f) => f.code === 'pending_timeout' && /pending_timeout/.test(f.message)));
  assert.equal(gw.requests.filter((x) => x.taskClass === 'review').length, 0);
  assert.equal(patches.length, 1);
  assert.deepEqual(patches[0]!.patch, { gate_verdict: 'blocked', gate_reasons: ['pending_timeout'] });
});

test('checagem exige MODELO distinto do redator (DP-116: excludeModels enviado e resposta verificada)', async () => {
  const gw = new MockGateway(ev.id);
  await run(deps(gw), baseJob());
  const fc = gw.requests.find((r) => r.taskClass === 'factcheck')!;
  assert.deepEqual(fc.excludeModels, ['deepseek-mock']);
  assert.deepEqual(fc.excludeProviders, []);
  assert.deepEqual(gw.requests.find((r) => r.taskClass === 'review')!.excludeModels, ['deepseek-mock']);

  // mesmo modelo do redator: recusado
  const same = new MockGateway(ev.id, { factcheck: () => mockOk('deepseek', { verdicts: [] }) });
  const r = await run(deps(same), baseJob());
  assert.ok(r.blockedList[0]?.kind === 'blocked' && r.blockedList[0].blocked.blockers.includes('cross_provider_check_failed'));
  assert.ok(r.blockedList[0]?.kind === 'blocked' && r.blockedList[0].blocked.findings.some((f) => f.code === 'same_model'));
});

test('DP-116: rascunho Sonnet + checagem e revisão Opus (MESMO provedor, modelo distinto) = independente e aprovado', async () => {
  const passAll = { verdicts: ['c1', 'c2', 'c3', 'c4'].map((claimId) => ({ claimId, verdict: 'pass' })) };
  const anth = (model: string, output: unknown) => ({ ok: true as const, provider: 'anthropic', model, output, usage: { inputTokens: 0, outputTokens: 0, costMicrosUsd: 0 } });
  const gw = new MockGateway(ev.id, {
    draft: () => anth('claude-sonnet-5-5', goodDraftOutput(ev.id)),
    factcheck: () => anth('claude-opus-5-5', passAll),
    review: () => anth('claude-opus-5-5', { approve: true, issues: [] }),
  });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.blockedList.length, 0, JSON.stringify(r.blockedList));
  assert.deepEqual(gw.requests.find((x) => x.taskClass === 'factcheck')!.excludeModels, ['claude-sonnet-5-5']);

  // checagem no mesmo modelo (Sonnet) ou revisão no mesmo modelo: recusadas
  for (const over of [
    { factcheck: () => anth('claude-sonnet-5-5', passAll) },
    { review: () => anth('anthropic/claude-sonnet-5.5', { approve: true, issues: [] }) }, // normalização: prefixo e ponto não disfarçam o mesmo modelo
  ]) {
    const g2 = new MockGateway(ev.id, { draft: () => anth('claude-sonnet-5-5', goodDraftOutput(ev.id)), factcheck: () => anth('claude-opus-5-5', passAll), ...over });
    const r2 = await run(deps(g2), baseJob());
    assert.ok(r2.blockedList[0]?.kind === 'blocked' && r2.blockedList[0].blocked.blockers.includes('cross_provider_check_failed'), JSON.stringify(r2.blockedList));
  }
});

test('checagem inconclusiva ou com claim sem veredito bloqueia (fail closed)', async () => {
  const inc = new MockGateway(ev.id, { factcheck: () => mockOk('anthropic', { verdicts: [{ claimId: 'c1', verdict: 'inconclusive' }, { claimId: 'c2', verdict: 'pass' }, { claimId: 'c3', verdict: 'pass' }, { claimId: 'c4', verdict: 'pass' }] }) });
  const r1 = await run(deps(inc), baseJob());
  // 12/12/2026: a dúvida pede UMA reescrita; se a nova checagem ainda fica em dúvida, bloqueia
  assert.equal(inc.requests.filter((x) => x.taskClass === 'draft').length, 2, 'uma reescrita pedida pela checagem');
  assert.equal(inc.requests.filter((x) => x.taskClass === 'factcheck').length, 2, 'a reescrita volta à checagem');
  assert.ok(r1.blockedList[0]?.kind === 'blocked' && r1.blockedList[0].blocked.blockers.includes('unsupported_claim'));
  const missing = new MockGateway(ev.id, { factcheck: () => mockOk('anthropic', { verdicts: [{ claimId: 'c1', verdict: 'pass' }] }) });
  const r2 = await run(deps(missing), baseJob());
  assert.equal(r2.done.length, 0);
});

test('redator inventa fala: barreira determinística bloqueia na 1ª redação, SEM nova tentativa (não gasta mais chamadas)', async () => {
  const gw = new MockGateway(ev.id, {
    draft: () => mockOk('deepseek', goodDraftOutput(ev.id, { body: 'A diretora disse: "frase totalmente inventada pelo modelo de teste".' })),
  });
  const r = await run(deps(gw), baseJob());
  assert.equal(gw.requests.filter((x) => x.taskClass === 'draft').length, 1, 'uma única chamada de redação');
  const b = r.blockedList[0]!;
  assert.ok(b.kind === 'blocked' && b.blocked.blockers.length > 0 && !b.blocked.blockers.includes('max_attempts'));
  assert.ok(b.kind === 'blocked' && b.blocked.stage === 'draft' && b.blocked.findings.length > 0);
  assert.equal(r.done.length, 0);
});

test('redator tenta assinar como pessoa: assinatura é sobrescrita; byline no corpo é barrada', async () => {
  const ok = new MockGateway(ev.id, { draft: () => mockOk('deepseek', { ...goodDraftOutput(ev.id), signature: 'Ana Repórter' }) });
  const r = await run(deps(ok), baseJob());
  assert.equal(r.done[0]?.kind === 'done' && r.done[0].data.draft?.signature, SIGNATURE);
  const by = new MockGateway(ev.id, { draft: () => mockOk('deepseek', goodDraftOutput(ev.id, { body: 'Por Ana Repórter\nTexto.' })) });
  assert.equal((await run(deps(by), baseJob())).done.length, 0);
});

test('triagem: duplicata, fonte sem termos aprovados e evidência suspeita bloqueiam sem chamar modelo', async () => {
  const gw = new MockGateway(ev.id);
  const dup = await run(deps(gw), baseJob({ duplicateOf: 'a0' }));
  assert.ok(dup.blockedList[0]?.kind === 'blocked' && dup.blockedList[0].blocked.blockers.includes('duplicate'));
  const pendingReg = new SourceRegistry([{ ...MOCK_SOURCE, termsStatus: 'pending' }]);
  const rr = await run({ ...deps(gw), registry: pendingReg }, baseJob());
  assert.ok(rr.blockedList[0]?.kind === 'blocked' && rr.blockedList[0].blocked.blockers.includes('rights_unknown'));
  const sus = await run(deps(gw), baseJob({ evidences: [{ ...ev, suspicious: true, suspiciousReasons: ['publish_command'] }] }));
  assert.ok(sus.blockedList[0]?.kind === 'blocked' && sus.blockedList[0].blocked.blockers.includes('suspicious_evidence'));
  assert.equal(gw.requests.length, 0);
});

test('gateway recusa (orçamento/sem modelo habilitado) => bloqueio budget_blocked, nada publicado', async () => {
  const r = await run(deps(new RefusingGateway()), baseJob());
  assert.ok(r.blockedList[0]?.kind === 'blocked' && r.blockedList[0].blocked.blockers.includes('budget_blocked'));
  const exhausted = new MockGateway(ev.id, { draft: () => ({ ok: false, refusal: 'budget_exhausted' }) });
  const r2 = await run(deps(exhausted), baseJob());
  assert.ok(r2.blockedList[0]?.kind === 'blocked' && r2.blockedList[0].blocked.blockers.includes('budget_blocked'));
});

test('saída malformada do modelo é rejeitada (invalid_model_output)', async () => {
  const gw = new MockGateway(ev.id, { triage: () => mockOk('deepseek', 'oi') });
  const r = await run(deps(gw), baseJob());
  assert.ok(r.blockedList[0]?.kind === 'blocked' && r.blockedList[0].blocked.blockers.includes('invalid_model_output'));
});

test('redação sem "claims" é pedida de novo uma vez com o aviso; na 2ª falta, bloqueia (24/12/2026)', async () => {
  let n = 0;
  const semClaims = () => { const o = goodDraftOutput(ev.id) as Record<string, unknown>; delete o['claims']; return o; };
  const gw = new MockGateway(ev.id, { draft: () => (n++ === 0 ? mockOk('deepseek', semClaims()) : mockOk('deepseek', goodDraftOutput(ev.id))) });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.blockedList.length, 0);
  const drafts = gw.requests.filter((x) => x.taskClass === 'draft');
  assert.equal(drafts.length, 2);
  assert.notEqual(drafts[0]!.idempotencyKey, drafts[1]!.idempotencyKey, 'a nova redação usa chave própria');
  assert.ok(JSON.stringify(drafts[1]!.input).includes('claims_missing'), 'a 2ª redação recebe o aviso do que faltou');
  const nunca = new MockGateway(ev.id, { draft: () => mockOk('deepseek', semClaims()) });
  const r2 = await run(deps(nunca), baseJob());
  assert.equal(nunca.requests.filter((x) => x.taskClass === 'draft').length, 2);
  assert.ok(r2.blockedList[0]?.kind === 'blocked' && r2.blockedList[0].blocked.blockers.includes('invalid_model_output'));
});

test('flag desligada (padrão): pipeline recusa executar', async () => {
  await assert.rejects(run(deps(new MockGateway(ev.id), {}), baseJob()), FlagDisabled);
});

test('imagem: com base de direito registrada, a imagem da fonte entra com crédito; sem base, sem foto', async () => {
  const withBasis = { ...MOCK_SOURCE, imageRights: { kind: 'authorization' as const, reference: 'AUT-MOCK-1', registeredAt: '2026-11-22T00:00:00Z', validatedBy: 'root' } };
  const gw = new MockGateway(ev.id, { draft: () => mockOk('deepseek', goodDraftOutput(ev.id, { imageCandidate: { url: 'https://ri.mock.example/i.jpg', credit: 'MOCK Foto', creditLink: 'https://ri.mock.example/' } })) });
  const a = await run({ ...deps(gw), registry: new SourceRegistry([withBasis]) }, baseJob());
  assert.equal(a.done[0]?.kind === 'done' && a.done[0].data.draft?.image.mode, 'source_image');
  const b = await run(deps(gw), baseJob());
  assert.equal(b.done[0]?.kind === 'done' && b.done[0].data.draft?.image.mode, 'none');
});

test('pacote social: só após publicação; sem menções; UTM; sem foto => blocker no_image; instagram ausente com flag desligada', async () => {
  const gw = new MockGateway(ev.id);
  const d = deps(gw);
  const { done } = await run(d, baseJob());
  const approved = (done[0] as Extract<StageOutcome, { kind: 'done' }>).data;
  const early = await makeProcessor(d, new InMemoryQueue())({ stage: 'social_pack', jobId: 'x', data: approved });
  assert.ok(early.kind === 'blocked' && early.blocked.blockers.includes('approval_missing'));
  const out = await socialPack(d, approved, { url: 'https://loyaltynews.example/materia/a1' });
  assert.ok(out.kind === 'done' && out.pack);
  const pack = out.pack!;
  assert.match(pack.linkedin.text, /utm_source=linkedin&utm_medium=social&utm_campaign=materia-a1/);
  assert.deepEqual(pack.mentions, []);
  assert.equal(pack.instagram, undefined);
  assert.deepEqual(pack.blockers, ['no_image']);
  // Instagram só com flag explícita
  const ig = await socialPack({ ...d, flags: { ...FLAGS, 'instagram': true } }, approved, { url: 'https://loyaltynews.example/materia/a1' });
  assert.ok(ig.kind === 'done' && ig.pack?.instagram);
});

test('pacote social: número ou menção inventados no post são barrados/neutralizados', async () => {
  const gw0 = new MockGateway(ev.id);
  const { done } = await run(deps(gw0), baseJob());
  const approved = (done[0] as Extract<StageOutcome, { kind: 'done' }>).data;
  const badNum = new MockGateway(ev.id, { social_pack: () => mockOk('deepseek', { linkedin: 'Alta de 87% nas vendas!' }) });
  const r = await socialPack(deps(badNum), approved, { url: 'https://x.example/a' });
  assert.equal(r.kind, 'blocked');
  const men = new MockGateway(ev.id, { social_pack: () => mockOk('deepseek', { linkedin: 'Parceria com @varejistabeta anunciada.' }) });
  const r2 = await socialPack(deps(men), approved, { url: 'https://x.example/a' });
  assert.ok(r2.kind === 'done' && !r2.pack!.linkedin.text.includes('@'));
});

test('fila em memória: idempotência por jobId; job duplicado não reexecuta', async () => {
  const q = new InMemoryQueue();
  const spec: JobSpec = { stage: 'triage', jobId: 'dup', data: baseJob() };
  await q.enqueue(spec); await q.enqueue(spec);
  let n = 0;
  await q.drain(async () => { n++; return { kind: 'blocked', blocked: { articleId: 'a1', stage: 'triage', blockers: ['duplicate'], findings: [] } }; });
  assert.equal(n, 1);
});

test('BullMQ: uma fila por estágio, jobId idempotente, tentativas e backoff (adaptador testado com classes falsas, sem Redis)', async () => {
  const added: Array<{ queue: string; name: string; opts: Record<string, unknown> }> = [];
  const workers: Array<{ name: string; proc: (j: { data: unknown }) => Promise<unknown> }> = [];
  const fake: BullmqLike = {
    Queue: class { n: string; constructor(n: string) { this.n = n; } async add(name: string, _d: unknown, opts?: Record<string, unknown>) { added.push({ queue: this.n, name, opts: opts ?? {} }); } },
    Worker: class { constructor(name: string, proc: (j: { data: unknown }) => Promise<unknown>) { workers.push({ name, proc }); } async close() {} },
  };
  const p = createBullmqPipeline(fake, { host: 'redis.mock' }, deps(new MockGateway(ev.id)));
  assert.deepEqual(workers.map((w) => w.name), STAGES.map(queueName));
  await p.queue.enqueue({ stage: 'draft', jobId: 'a1:draft:0', data: baseJob() });
  assert.equal(added[0]?.queue, 'editorial-draft');
  assert.equal(added[0]?.opts['jobId'], 'a1:draft:0');
  assert.equal(added[0]?.opts['attempts'], 3);
  assert.deepEqual(jobOptions({ stage: 'triage', jobId: 'z', data: baseJob() })['backoff'], { type: 'exponential', delay: 30000 });
  // worker de triagem processa e encadeia o próximo estágio na fila certa
  const res = await workers[0]!.proc({ data: { stage: 'triage', jobId: 'a1:triage:0', data: baseJob() } });
  assert.deepEqual(res, { kind: 'next' });
  assert.equal(added.at(-1)?.queue, 'editorial-context');
  await p.close();
});

// ---------- reescrita guiada pelo gate determinístico (no máximo 1, só achados textuais) ----------

/** 1º parágrafo da evidência MOCK copiado quase inteiro (cópia literal: bem mais de 8 palavras seguidas). */
const COPIED = 'O Programa Alfa (empresa fictícia) informou nesta segunda-feira uma parceria com a Varejista Beta para acúmulo de pontos em compras.';
const copyingDraft = () => goodDraftOutput(ev.id, {
  body: `${COPIED} A regra passa a valer em 1º de dezembro de 2026 e prevê 2 pontos para cada real gasto. Segundo a diretora fictícia Maria Teste, "${MOCK_EVIDENCE_QUOTE}".`,
});
const feedbackOf = (r: { input: unknown }) => ((r.input as { feedback?: Array<{ code: string; message: string }> }).feedback ?? []);

test('reescrita guiada: 1ª redação copia → UMA reescrita com o trecho copiado entre aspas no feedback → 2ª redação limpa segue para a checagem', async () => {
  let n = 0;
  const gw = new MockGateway(ev.id, { draft: () => mockOk('deepseek', ++n === 1 ? copyingDraft() : goodDraftOutput(ev.id)) });
  const d = deps(gw);
  const r = await run(d, baseJob());
  assert.equal(r.blockedList.length, 0, JSON.stringify(r.blockedList));
  assert.deepEqual(r.q.processed.map((p) => p.spec.stage), ['triage', 'context', 'draft', 'draft', 'factcheck', 'review']);
  assert.deepEqual(r.q.processed.filter((p) => p.spec.stage === 'draft').map((p) => p.spec.jobId), ['a1:draft:0', 'a1:draft:0:r1'], 'a reescrita volta à fila com jobId próprio');
  const drafts = gw.requests.filter((x) => x.taskClass === 'draft');
  assert.equal(drafts.length, 2);
  // chamada normal de redação, com chave de idempotência própria (o gate de orçamento/ledger vê duas reservas distintas)
  assert.deepEqual(drafts.map((x) => x.idempotencyKey), ['a1:draft:0', 'a1:draft:0:r1']);
  assert.deepEqual(feedbackOf(drafts[0]!), []);
  const fb = feedbackOf(drafts[1]!);
  assert.ok(fb.length > 0 && fb.every((f) => f.code === 'copy_literal'), JSON.stringify(fb));
  const withPassage = fb.find((f) => /reescreva/.test(f.message) && /"[^"]+"$/.test(f.message));
  assert.ok(withPassage, 'o feedback nomeia o trecho copiado, entre aspas, com a ordem de reescrever');
  assert.ok(withPassage.message.includes('"O Programa Alfa (empresa fictícia) informou nesta segunda-feira uma parceria com a Varejista Beta para acúmulo de pontos em compras."'), withPassage.message);
  assert.ok(withPassage.message.startsWith('corpo:'));
  // a matéria aprovada é a 2ª redação; checagem e revisão avaliam essa revisão do rascunho
  const out = r.done[0]!;
  assert.ok(out.kind === 'done' && out.event === 'article.approved');
  assert.equal(out.kind === 'done' && out.data.draft!.id, 'a1:d0:r1');
  assert.equal(out.kind === 'done' && out.data.feedback, undefined);
  const fc = gw.requests.find((x) => x.taskClass === 'factcheck')!;
  assert.equal((fc.input as { reviewedDraft: { taskId: string } }).reviewedDraft.taskId, 'a1:draft:0:r1');
  assert.equal(fc.idempotencyKey, 'a1:factcheck:0', 'checagem segue uma por tentativa: não colide com a nova checagem pedida (a1:factcheck:1)');
  assert.ok(d.audit.entries.some((e) => e.event === 'draft_revision_requested' && e.detail === 'copy_literal'));
});

test('reescrita guiada (DP-129): a 3ª redação ainda copia → sem 4ª chamada e a matéria SEGUE para a checagem (cópia não barra)', async () => {
  const gw = new MockGateway(ev.id, { draft: () => mockOk('deepseek', copyingDraft()) });
  const r = await run(deps(gw), baseJob());
  assert.equal(gw.requests.filter((x) => x.taskClass === 'draft').length, 3, 'no máximo duas reescritas');
  assert.deepEqual(r.q.processed.map((p) => p.spec.stage).slice(0, 6), ['triage', 'context', 'draft', 'draft', 'draft', 'factcheck']);
  assert.ok(!r.blockedList.some((b) => b.kind === 'blocked' && b.blocked.blockers.includes('copy_literal')));
  assert.equal(gw.requests.filter((x) => x.taskClass === 'factcheck').length, 1);
});

test('número fora da fonte (24/12/2026): a redação volta UMA vez, com o texto anterior, para retirá-lo e segue para a checagem', async () => {
  let n = 0;
  const comNumero = () => goodDraftOutput(ev.id, { body: `${(goodDraftOutput(ev.id) as { body: string }).body} O programa cresceu 87% em 2026.` });
  const gw = new MockGateway(ev.id, { draft: () => mockOk('deepseek', ++n === 1 ? comNumero() : goodDraftOutput(ev.id)) });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.blockedList.length, 0, JSON.stringify(r.blockedList));
  assert.deepEqual(r.q.processed.map((p) => p.spec.stage), ['triage', 'context', 'draft', 'draft', 'factcheck', 'review']);
  const [, volta] = gw.requests.filter((x) => x.taskClass === 'draft');
  const fb = feedbackOf(volta!);
  assert.ok(fb.some((f) => f.code === 'unsupported_metric' && f.message.includes('87')), 'o feedback diz qual número sai');
  assert.ok(fb.some((f) => /retire cada número/.test(f.message)));
  assert.match((volta!.input as { rascunhoAnterior: { corpo: string } }).rascunhoAnterior.corpo, /87%/);
  const out = r.done[0]!;
  assert.ok(out.kind === 'done' && !out.data.draft!.body.includes('87%'));
});

test('número fora da fonte que continua no texto depois da volta: bloqueia, sem 3ª chamada nem checagem', async () => {
  const gw = new MockGateway(ev.id, {
    draft: () => mockOk('deepseek', goodDraftOutput(ev.id, { body: `${COPIED} O programa cresceu 87% em 2026.` })),
  });
  const r = await run(deps(gw), baseJob());
  assert.equal(gw.requests.filter((x) => x.taskClass === 'draft').length, 2);
  const b = r.blockedList[0]!;
  assert.ok(b.kind === 'blocked' && b.blocked.stage === 'draft');
  assert.ok(b.kind === 'blocked' && !b.blocked.blockers.includes('copy_literal') && b.blocked.blockers.includes('unsupported_claim'));
  assert.deepEqual(r.q.processed.map((p) => p.spec.stage), ['triage', 'context', 'draft', 'draft']);
});

test('número fora da fonte junto de outro achado que não se corrige (fala inventada): bloqueia já', async () => {
  const gw = new MockGateway(ev.id, {
    draft: () => mockOk('deepseek', goodDraftOutput(ev.id, { body: `${COPIED} O programa cresceu 87% em 2026. "Esta frase nunca foi dita por ninguém", afirmou.` })),
  });
  const r = await run(deps(gw), baseJob());
  assert.equal(gw.requests.filter((x) => x.taskClass === 'draft').length, 1);
  assert.equal(r.blockedList.length, 1);
});

test('reescrita guiada: no máximo DUAS por matéria; re-redação pedida (attempt > 0) ou com feedback anterior de outra origem não ganha reescrita automática', async () => {
  assert.equal(MAX_DRAFT_REVISIONS, 2);
  const gw = new MockGateway(ev.id, { draft: () => mockOk('deepseek', copyingDraft()) });
  const d = deps(gw);
  // já reescrita duas vezes (com e sem o feedback carregado): não reescreve mais e, como cópia não barra (DP-129), segue para a checagem
  const toFactcheck = (o: Awaited<ReturnType<typeof draftStage>>): boolean => o.kind === 'next' && o.next.stage === 'factcheck';
  assert.ok(toFactcheck(await draftStage(d, baseJob({ revision: 2, feedback: [{ code: 'copy_literal', message: 'x' }] }))));
  assert.ok(toFactcheck(await draftStage(d, baseJob({ revision: 2 }))));
  // re-redação pedida fora da 1ª tentativa
  assert.ok(toFactcheck(await draftStage(d, baseJob({ attempt: 1 }))));
  // com feedback de outra origem
  assert.ok(toFactcheck(await draftStage(d, baseJob({ feedback: [{ code: 'unsupported_claim', message: 'editor' }] }))));
  assert.equal(gw.requests.filter((x) => x.taskClass === 'draft').length, 4, 'uma chamada por estágio, nenhuma reescrita extra');
  // a 1ª redação, sim, volta UMA vez
  const o5 = await draftStage(d, baseJob());
  assert.ok(o5.kind === 'next' && o5.next.stage === 'draft' && o5.next.data.revision === 1 && o5.next.jobId === 'a1:draft:0:r1');
  assert.equal(o5.kind === 'next' && o5.next.data.draft, undefined, 'o rascunho barrado não segue no job');
  // e, ainda copiando depois da 1ª reescrita, volta mais UMA vez com o próprio feedback
  const o6 = await draftStage(d, baseJob({ revision: 1, feedback: [{ code: 'copy_literal', message: 'x' }] }));
  assert.ok(o6.kind === 'next' && o6.next.data.revision === 2 && o6.next.jobId === 'a1:draft:0:r2');
});

test('checagem em dúvida: UMA reescrita com as afirmações em dúvida; a nova redação passa na checagem e na revisão e publica', async () => {
  let fc = 0;
  const gw = new MockGateway(ev.id, {
    factcheck: () => (++fc === 1
      ? mockOk('anthropic', { verdicts: [{ claimId: 'c1', verdict: 'inconclusive' }, { claimId: 'c2', verdict: 'inconclusive' }, { claimId: 'c3', verdict: 'pass' }, { claimId: 'c4', verdict: 'pass' }] })
      : mockOk('anthropic', { verdicts: ['c1', 'c2', 'c3', 'c4'].map((claimId) => ({ claimId, verdict: 'pass' })) })),
  });
  const d = deps(gw);
  const r = await run(d, baseJob());
  assert.equal(r.blockedList.length, 0, JSON.stringify(r.blockedList));
  assert.equal(r.done.length, 1);
  const drafts = gw.requests.filter((x) => x.taskClass === 'draft');
  assert.equal(drafts.length, 2);
  const fb = (drafts[1]!.input as { feedback: Array<{ code: string; message: string; claimId?: string }> }).feedback;
  assert.deepEqual(fb.filter((f) => f.claimId).map((f) => f.claimId), ['c1', 'c2']);
  assert.ok(fb.every((f) => f.code === 'factcheck_inconclusive'));
  const fcs = gw.requests.filter((x) => x.taskClass === 'factcheck').map((x) => x.idempotencyKey);
  assert.deepEqual(fcs, ['a1:factcheck:0', 'a1:factcheck:0:r1'], 'a nova checagem tem chave própria (sem ela a fila e o gateway a descartavam)');
  assert.ok(d.audit.entries.some((e) => e.event === 'draft_revision_requested' && e.detail === 'factcheck_inconclusive'));
});

test('checagem com claim reprovado ("fail") bloqueia já, sem reescrita, mesmo com outras em dúvida', async () => {
  const gw = new MockGateway(ev.id, { factcheck: () => mockOk('anthropic', { verdicts: [{ claimId: 'c1', verdict: 'fail' }, { claimId: 'c2', verdict: 'inconclusive' }, { claimId: 'c3', verdict: 'pass' }, { claimId: 'c4', verdict: 'pass' }] }) });
  const r = await run(deps(gw), baseJob());
  assert.equal(gw.requests.filter((x) => x.taskClass === 'draft').length, 1);
  assert.ok(r.blockedList[0]?.kind === 'blocked' && r.blockedList[0].blocked.stage === 'factcheck');
});

test('revisão que recusa (DP-126): a reescrita volta à checagem e à revisão com chaves próprias e publica', async () => {
  let rv = 0;
  const gw = new MockGateway(ev.id, { review: () => mockOk('anthropic', ++rv === 1 ? { approve: false, issues: ['título fraco'] } : { approve: true, issues: [] }) });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.done.length, 1, JSON.stringify(r.blockedList));
  assert.deepEqual(gw.requests.filter((x) => x.taskClass === 'review').map((x) => x.idempotencyKey), ['a1:review:0', 'a1:review:0:r1']);
});

// ---- 24/12/2026: detalhe de texto se corrige, não se descarta ----
type DraftInput = { feedback: Array<{ code: string; message: string }>; rascunhoAnterior?: { titulo: string; corpo: string; claims: unknown[] } };
const draftsDe = (gw: MockGateway) => gw.requests.filter((x) => x.taskClass === 'draft').map((x) => x.input as DraftInput);

test('reescrita pedida pela revisão recebe o texto recusado, sem o bloco de créditos do sistema', async () => {
  let rv = 0;
  const gw = new MockGateway(ev.id, { review: () => mockOk('anthropic', ++rv === 1 ? { approve: false, issues: ['título fraco'], soTexto: true } : { approve: true, issues: [] }) });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.done.length, 1, JSON.stringify(r.blockedList));
  const [primeiro, segundo] = draftsDe(gw);
  assert.equal(primeiro!.rascunhoAnterior, undefined);
  assert.equal(segundo!.rascunhoAnterior?.titulo, goodDraftOutput(ev.id).headline);
  assert.ok(segundo!.rascunhoAnterior!.corpo.length > 50 && segundo!.rascunhoAnterior!.claims.length > 0);
  assert.doesNotMatch(segundo!.rascunhoAnterior!.corpo, /Fontes:/);
});

test('o revisor não recebe o bloco "Fontes:" que o sistema acrescenta (reprovava a matéria por ele)', async () => {
  const gw = new MockGateway(ev.id);
  const r = await run(deps(gw), baseJob());
  assert.match((r.done[0] as { data: ArticleJob }).data.draft!.body, /Fontes:/, 'o crédito continua na matéria');
  const corpo = (gw.requests.find((x) => x.taskClass === 'review')!.input as { body: string }).body;
  assert.doesNotMatch(corpo, /Fontes:/);
});

test('segunda recusa só por texto: corrige mais uma vez e publica; a terceira descarta', async () => {
  let rv = 0;
  const ateDuas = new MockGateway(ev.id, { review: () => mockOk('anthropic', ++rv <= 2 ? { approve: false, issues: [`ajuste ${rv}`], soTexto: true } : { approve: true, issues: [] }) });
  const ok = await run(deps(ateDuas), baseJob());
  assert.equal(ok.done.length, 1, JSON.stringify(ok.blockedList));
  assert.deepEqual(ateDuas.requests.filter((x) => x.taskClass === 'review').map((x) => x.idempotencyKey), ['a1:review:0', 'a1:review:0:r1', 'a1:review:0:r2']);
  assert.equal(ateDuas.requests.filter((x) => x.taskClass === 'factcheck').length, 3, 'toda correção passa de novo pela checagem');
  const sempre = new MockGateway(ev.id, { review: () => mockOk('anthropic', { approve: false, issues: ['ajuste'], soTexto: true }) });
  const nao = await run(deps(sempre), baseJob());
  assert.equal(nao.done.length, 0);
  assert.equal(draftsDe(sempre).length, 3);
});

test('segunda recusa por afirmação sem fonte (ou sem dizer o tipo) descarta, como antes', async () => {
  for (const extra of [{ soTexto: false }, {}]) {
    const gw = new MockGateway(ev.id, { review: () => mockOk('anthropic', { approve: false, issues: ['invenção de fato'], ...extra }) });
    const r = await run(deps(gw), baseJob());
    assert.equal(r.done.length, 0);
    assert.equal(draftsDe(gw).length, 2);
    assert.ok(r.blockedList[0]?.kind === 'blocked' && r.blockedList[0].blocked.blockers.includes('approval_missing'));
    assert.ok(r.blockedList[0].blocked.findings?.some((f) => f.code === ('soTexto' in extra ? 'recusa_sem_base' : 'recusa_nao_informado')));
  }
});

test('a revisão de texto corrigido recebe os apontamentos anteriores e a regra de só reprovar por problema grave; a primeira não', async () => {
  let rv = 0;
  const gw = new MockGateway(ev.id, { review: () => mockOk('anthropic', ++rv === 1 ? { approve: false, issues: ['título fraco'], soTexto: true } : { approve: true, issues: ['ritmo'] }) });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.done.length, 1, JSON.stringify(r.blockedList));
  const [primeira, segunda] = gw.requests.filter((x) => x.taskClass === 'review');
  assert.equal((primeira!.input as Record<string, unknown>)['apontamentosAnteriores'], undefined);
  assert.deepEqual((segunda!.input as Record<string, unknown>)['apontamentosAnteriores'], ['título fraco']);
  assert.ok(!buildMessages(primeira!)[0]!.content.includes(REVIEW_CORRECTED_RULE));
  assert.ok(buildMessages(segunda!)[0]!.content.includes(REVIEW_CORRECTED_RULE));
});

test('recusa só por proximidade com a fonte (DP-129): duas reescritas e a matéria segue', async () => {
  const gw = new MockGateway(ev.id, { review: () => mockOk('anthropic', { approve: false, issues: ['paráfrase colada à fonte'], soTexto: true, soCopia: true }) });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.done.length, 1, JSON.stringify(r.blockedList));
  assert.equal(draftsDe(gw).length, 3);
});

test('proximidade com a fonte esgotada não salva afirmação sem base na última revisão', async () => {
  let rv = 0;
  const gw = new MockGateway(ev.id, { review: () => mockOk('anthropic', ++rv <= 2
    ? { approve: false, issues: ['paráfrase colada à fonte'], soTexto: true, soCopia: true }
    : { approve: false, issues: ['invenção de fato'], soTexto: false, soCopia: false }) });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.done.length, 0);
  assert.equal(draftsDe(gw).length, 3);
});

test('correção pós-revisão que escorrega no tom (exclamação no título) é corrigida, não descartada', async () => {
  let rv = 0; let dr = 0;
  const gw = new MockGateway(ev.id, {
    review: () => mockOk('anthropic', ++rv === 1 ? { approve: false, issues: ['título fraco'], soTexto: true } : { approve: true, issues: [] }),
    draft: () => mockOk('deepseek', ++dr === 2 ? goodDraftOutput(ev.id, { headline: `${goodDraftOutput(ev.id).headline}!` }) : goodDraftOutput(ev.id)),
  });
  const r = await run(deps(gw), baseJob());
  assert.equal(r.done.length, 1, JSON.stringify(r.blockedList));
  assert.equal(draftsDe(gw).length, 3);
  assert.ok(draftsDe(gw)[2]!.rascunhoAnterior, 'a correção de tom também parte do texto anterior');
});

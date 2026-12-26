import type { Collector } from '../collector/collector';
import type { EditorialFlagOverrides } from '../flags';
import { requireFlag } from '../flags';
import type { ModelGateway } from '../gateway';
import { InMemoryQueue, makeProcessor } from '../pipeline/queue';
import type { AuditLog, IndependenceMode, StageDeps } from '../pipeline/stages';
import type { PilotRowSink } from '../pipeline/pilot-sink';
import type { ArticleJob, BlockerCode, Stage, StageOutcome } from '../pipeline/jobs';
import { SourceRegistry } from '../sources/registry';
import { resolveEffectiveSources } from '../sources/state';
import { applyOutcome, eachArticlesWhere, slugTaken } from '../api/store';
import { sourcePriority } from '../sources/priority';
import type { EditorialStore } from '../api/store';
import { collectFromSources } from './collect';
import { anchorEvidences } from './anchor';
import type { CollectOutcome, SourceCollectReport } from './collect';
import { isOffTopicSecondary, isPermittedBlogAnchor } from '../rules/blog-anchor';
import { isLoyaltyTopic } from '../rules/loyalty-topic';
import { agruparPorAssunto, anterioresDoMesmoAssunto, JANELA_MS, MAX_JUNTOS, registroSuperavel, resumoDoAnterior, type RegistroAnterior } from './agrupar';
import type { Finding } from '../types';

/**
 * Fábrica ponta a ponta até a APROVAÇÃO: coleta (fontes habilitadas) → triagem → contexto → redação → checagem em provedor
 * distinto → revisão. Cada estágio é gravado no `EditorialStore` (PostgreSQL em produção) ao terminar; ao final a matéria está
 * `aprovado` (pronta para recibo e publicação pela rota oficial) ou `bloqueado` com os motivos. NÃO emite recibo nem publica.
 * Exige as flags `editorialCollector` e `editorialPipeline` (desligadas por padrão). `dryRun` só coleta e não chama modelo.
 */

export interface FactoryDeps {
  store: EditorialStore;
  /** Cadastro de fontes (imutável); o estado de habilitação vem do store. */
  registry: SourceRegistry;
  collector: Collector;
  gateway: ModelGateway;
  audit: AuditLog;
  flags?: EditorialFlagOverrides;
  /** Linha do piloto (planilha): veredito do gate e output_valid. Só com o piloto ligado; ausente = nada é gravado. */
  pilotSink?: PilotRowSink;
  /** Ver `IndependenceMode`. Ausente = por provedor. Só a montagem do piloto passa `agent`. */
  independence?: IndependenceMode;
  now?: () => Date;
}
export interface FactoryOptions {
  maxArticles?: number; limitPerSource?: number; onlySourceIds?: readonly string[]; dryRun?: boolean;
  /**
   * Atualidade: item cuja data de publicação na fonte é mais antiga que isto (em dias) não vira matéria. É registrado como bloqueado
   * (`not_relevant`, achado `stale_source`) sem chamar modelo e sem ocupar vaga de `maxArticles`, e não volta na próxima coleta.
   * Item sem data na fonte segue (a triagem decide). Sem a opção, não filtra.
   */
  maxAgeDays?: number;
  /** DP-128: piso de palavras do corpo da matéria (o worker usa 180). Ausente = sem piso. */
  minBodyWords?: number;
  /** Regra anterior ao DP-129 (cópia que resiste às reescritas bloqueia); só o ensaio histórico do piloto liga. */
  copyBlocks?: boolean;
  /**
   * Caminho rápido (pedido do proprietário, 10/12/2026, após a notícia da Smiles): chamado logo que cada matéria termina o pipeline,
   * para o worker publicar a aprovada na hora em vez de esperar o lote inteiro. Falha aqui não derruba a rodada.
   */
  onArticle?: (row: ArticleRunReport) => Promise<void>;
  /** Logo que a coleta termina, antes de redigir (a redação leva mais de 1 h): é o que registra a rodada de coleta. Falha aqui não derruba a rodada. */
  onCollected?: (sources: SourceCollectReport[]) => Promise<void>;
  /**
   * Recuperação de barradas (17/12/2026): matérias que uma PESSOA aprovou na fila de reavaliação do Studio. Entram antes das novas e
   * ocupam vaga de `maxArticles`; pulam só os filtros sem modelo que as barraram (antiga, fora do tema, blog sem âncora), porque a
   * decisão humana os substitui. Triagem, redação, checagem de fatos e revisão final rodam como em qualquer matéria. Blog sem página
   * oficial ganha o aviso `blog_unconfirmed` para a revisão.
   */
  /**
   * Acervo retroativo (17/12/2026): rodada só com as `retomar`, sem coletar as fontes (sem rede e sem carregar o índice de semelhança).
   */
  semColeta?: boolean;
  retomar?: ReadonlyArray<{ articleId: string; editoria: ArticleJob['editoria']; evidences: ArticleJob['evidences'] }>;
}

export interface ArticleRunReport {
  articleId: string; sourceId: string; url: string; status: string; stages: Stage[]; blockers: BlockerCode[]; findings: string[];
  /** Páginas de fonte primária coletadas pelos links do post para ancorar uma matéria de fonte secundária (blog). */
  anchors?: string[];
  /** Matéria barrada antes e devolvida à Fábrica por decisão humana na fila de reavaliação (17/12/2026). */
  retomada?: boolean;
  /** A redação voltou uma vez para retirar número que a fonte não tem (24/12/2026). */
  numeroRetirado?: boolean;
  /** Itens de outras fontes sobre o mesmo assunto que entraram nesta matéria (11/12/2026): ids e fontes. */
  juntos?: Array<{ articleId: string; sourceId: string }>;
}
export interface FactoryReport {
  startedAt: string; dryRun: boolean;
  sources: SourceCollectReport[];
  duplicates: CollectOutcome['duplicates'];
  /** Itens coletados e não processados por `maxArticles` (que conta só os que entram no pipeline de modelo) ou pelo limite de blogs barrados sem modelo. */
  deferred: string[];
  /** Itens descartados por data de publicação na fonte mais antiga que `maxAgeDays` (registrados como bloqueados). */
  stale: string[];
  /** Itens de fonte secundária fora das 10 editorias do portal (DP-117), barrados sem modelo. */
  offTopic: string[];
  articles: ArticleRunReport[];
  /** Motivo de parada antecipada (orçamento esgotado, parada de emergência, modelos desabilitados). */
  haltedBy: string | null;
}

/** Recusas do gateway que interrompem a rodada inteira (não adianta tentar as demais matérias). */
/**
 * Blogs barrados sem modelo (sem âncora primária) por rodada, no máximo. Sem teto desde 11/12/2026 (decisão do proprietário: o teto de 10
 * adiava rodada após rodada pauta válida de blog autorizado, como o anúncio da Smiles de 10/12). A busca de âncora segue sem modelo.
 */
export const MAX_PREMODEL_BLOCKS = Number.POSITIVE_INFINITY;

export const HALTING: ReadonlySet<string> = new Set(['budget_exhausted', 'budget_step_blocked', 'kill_switch', 'model_disabled', 'unknown_rate']);

export async function runFactory(deps: FactoryDeps, opts: FactoryOptions = {}): Promise<FactoryReport> {
  requireFlag(deps.flags, 'editorialCollector');
  const now = deps.now ?? (() => new Date());
  const report: FactoryReport = { startedAt: now().toISOString(), dryRun: opts.dryRun === true, sources: [], duplicates: [], deferred: [], stale: [], offTopic: [], articles: [], haltedBy: null };
  const collected: CollectOutcome = opts.semColeta
    ? { items: [], duplicates: [], sources: [], effective: new SourceRegistry(await resolveEffectiveSources(deps.registry, deps.store)) }
    : await collectFromSources(
      { store: deps.store, registry: deps.registry, collector: deps.collector, now },
      { ...(opts.limitPerSource ? { limitPerSource: opts.limitPerSource } : {}), ...(opts.onlySourceIds ? { onlySourceIds: opts.onlySourceIds } : {}) },
    );
  report.sources = collected.sources; report.duplicates = collected.duplicates;
  if (opts.onCollected && !opts.semColeta && !opts.dryRun) await opts.onCollected(collected.sources).catch(() => undefined);
  if (opts.dryRun) {
    report.articles = collected.items.map((i) => ({ articleId: i.articleId, sourceId: i.sourceId, url: i.evidence.url, status: 'coletado (dry-run)', stages: [], blockers: [], findings: [] }));
    return report;
  }
  requireFlag(deps.flags, 'editorialPipeline');

  // Atualidade: notícia velha não vira matéria (sem modelo); as novas vão da mais recente para a mais antiga (sem data, por último)
  const pubMs = (i: (typeof collected.items)[number]): number => { const t = Date.parse(i.evidence.publishedAt ?? ''); return Number.isFinite(t) ? t : Number.NaN; };
  const maxAgeMs = opts.maxAgeDays && opts.maxAgeDays > 0 ? opts.maxAgeDays * 86_400_000 : null;
  const fresh: typeof collected.items = [];
  for (const i of collected.items) {
    const t = pubMs(i);
    if (maxAgeMs !== null && Number.isFinite(t) && now().getTime() - t > maxAgeMs) {
      const job: ArticleJob = { articleId: i.articleId, editoria: i.editoria, evidences: [i.evidence], attempt: 0 };
      const out: StageOutcome = { kind: 'blocked', blocked: { articleId: i.articleId, stage: 'triage', blockers: ['not_relevant'], findings: [{ code: 'stale_source', message: `publicada na fonte em ${new Date(t).toISOString().slice(0, 10)}, mais de ${opts.maxAgeDays} dias atrás` }] } };
      await applyOutcome(deps.store, job, out, now().toISOString());
      report.stale.push(i.articleId);
    } else fresh.push(i);
  }
  // prioridade da fonte (setor primeiro, governo por último; ver sources/priority.ts); secundária depois de primária no mesmo nível;
  // dentro de cada grupo, da mais recente
  const prio = (i: (typeof collected.items)[number]): number => sourcePriority(collected.effective.get(i.sourceId));
  const tier = (i: (typeof collected.items)[number]): number => (i.evidence.sourceTier === 'secondary' ? 1 : 0);
  const recent = (i: (typeof collected.items)[number]): number => (Number.isFinite(pubMs(i)) ? pubMs(i) : -Infinity);
  // Caminho rápido (10/12/2026): pauta de fidelidade (programa, milhas, pontos) passa na frente de qualquer outra, de qualquer fonte;
  // antes, um anúncio de programa vindo de blog esperava todos os itens de regulador e sala de imprensa da rodada. Só vale para item
  // que pode virar matéria sozinho (fonte primária ou blog da lista DP-59); blog fora da lista segue como pista, no lugar de sempre
  const hot = (i: (typeof collected.items)[number]): number =>
    (isLoyaltyTopic(i.evidence) && (i.evidence.sourceTier !== 'secondary' || isPermittedBlogAnchor(i.evidence)) ? 0 : 1);
  fresh.sort((a, b) => hot(a) - hot(b) || prio(a) - prio(b) || tier(a) - tier(b) || (recent(b) - recent(a) || 0));
  // `maxArticles` conta só o que entra no pipeline de modelo; o barrado antes (blog sem âncora) não ocupa vaga nem tem teto por rodada
  // (MAX_PREMODEL_BLOCKS, sem teto desde 11/12/2026; cada um custa só uma busca das páginas linkadas, sem modelo)
  const max = opts.maxArticles ?? fresh.length + (opts.retomar?.length ?? 0);
  let modelSlots = 0; let premodel = 0; let offTopic = 0;
  const stageDeps: StageDeps = {
    gateway: deps.gateway, registry: collected.effective, audit: deps.audit, ...(deps.flags ? { flags: deps.flags } : {}),
    now, slugExists: (slug) => slugTaken(deps.store, slug),
    ...(deps.pilotSink ? { pilotSink: deps.pilotSink } : {}),
    ...(deps.independence ? { independence: deps.independence } : {}),
    ...(opts.minBodyWords ? { minBodyWords: opts.minBodyWords } : {}),
    ...(opts.copyBlocks ? { copyBlocks: true } : {}),
  };
  // Matéria com várias fontes (11/12/2026): itens de fontes diferentes sobre o mesmo assunto entram juntos, liderados pelo primeiro
  // na ordem acima. O juntado não vira matéria própria: sua URL fica nas evidências do líder e não volta na próxima coleta.
  // Recuperação de barradas (17/12/2026): as aprovadas por pessoa vão primeiro, com vaga de modelo, e pulam só os filtros sem modelo
  const retomadas = new Set<string>();
  for (const r of opts.retomar ?? []) {
    if (retomadas.has(r.articleId) || !r.evidences.length) continue;
    retomadas.add(r.articleId);
    if (report.haltedBy || modelSlots >= max) { report.deferred.push(r.articleId); continue; }
    const ev = r.evidences[0]!;
    const row: ArticleRunReport = { articleId: r.articleId, sourceId: ev.sourceId, url: ev.url, status: 'rascunho', stages: [], blockers: [], findings: [], retomada: true };
    report.articles.push(row);
    const queue = new InMemoryQueue();
    const processor = makeProcessor(stageDeps, queue);
    const persisting = async (spec: Parameters<typeof processor>[0]) => {
      const out = await processor(spec);
      row.stages.push(spec.stage);
      if (spec.data.metricRevised) row.numeroRetirado = true;
      const rec = await applyOutcome(deps.store, spec.data, out, now().toISOString());
      row.status = rec.status;
      if (out.kind === 'blocked') {
        row.blockers = out.blocked.blockers; row.findings = out.blocked.findings.map((f) => `${f.code}: ${f.message}`);
        if (out.blocked.findings.some((f) => HALTING.has(f.code))) report.haltedBy = out.blocked.findings.find((f) => HALTING.has(f.code))!.code;
      }
      return out;
    };
    const job: ArticleJob = { articleId: r.articleId, editoria: r.editoria, evidences: [...r.evidences], attempt: 0 };
    const semOficial = ev.sourceTier === 'secondary' && !r.evidences.some((e) => e.sourceTier !== 'secondary');
    modelSlots++;
    await queue.enqueue({ stage: 'triage', jobId: `${r.articleId}:triage:retomada`, data: job });
    await queue.drain(persisting);
    if (semOficial) {
      const unconfirmed: Finding = { code: 'blog_unconfirmed', message: 'recuperada da fila de reavaliação sem página oficial: confirmar no programa antes de publicar' };
      const rec = await deps.store.getArticle(r.articleId);
      if (rec) await deps.store.putArticle({ ...rec, findings: [...rec.findings, unconfirmed] });
      row.findings = [...row.findings, `${unconfirmed.code}: ${unconfirmed.message}`];
    }
    await deps.store.appendAudit({ at: now().toISOString(), userId: null, action: 'factory.article', target: r.articleId, detail: `${row.status}; retomada da reavaliação; estágios: ${row.stages.join('>')}` });
    if (opts.onArticle) await opts.onArticle(row).catch(() => undefined);
  }
  const grupos = agruparPorAssunto(fresh.filter((i) => !retomadas.has(i.articleId)));
  // só as barradas recentes interessam a anterioresDoMesmoAssunto (antes: a tabela inteira, segura a rodada toda; incidente de 17/12/2026)
  const anteriores: RegistroAnterior[] = [];
  await eachArticlesWhere(deps.store, { statuses: ['bloqueado'], updatedSinceIso: new Date(now().getTime() - JANELA_MS).toISOString() }, (lote) => {
    for (const r of lote) if (registroSuperavel(r)) anteriores.push(resumoDoAnterior(r));
  });
  const juntosDe = new Map(grupos.map((g) => [g.lider.articleId, g.juntos] as const));
  const ordem = grupos.map((g) => g.lider);
  for (const item of ordem) {
    // DP-117: secundária fora das 10 editorias é barrada já (sem custo de modelo nem de busca), mesmo sem vaga
    const foraDoSetor = isOffTopicSecondary(item.evidence);
    if (!foraDoSetor && (report.haltedBy || modelSlots >= max || (item.evidence.sourceTier === 'secondary' && premodel >= MAX_PREMODEL_BLOCKS))) { report.deferred.push(item.articleId, ...(juntosDe.get(item.articleId) ?? []).map((j) => j.articleId)); continue; }
    const row: ArticleRunReport = { articleId: item.articleId, sourceId: item.sourceId, url: item.evidence.url, status: 'rascunho', stages: [], blockers: [], findings: [] };
    report.articles.push(row);
    const queue = new InMemoryQueue();
    const processor = makeProcessor(stageDeps, queue);
    // grava cada estágio ao terminar: uma queda no meio deixa o último estado consistente no banco
    const persisting = async (spec: Parameters<typeof processor>[0]) => {
      const out = await processor(spec);
      row.stages.push(spec.stage);
      if (spec.data.metricRevised) row.numeroRetirado = true;
      const rec = await applyOutcome(deps.store, spec.data, out, now().toISOString());
      row.status = rec.status;
      if (out.kind === 'blocked') {
        row.blockers = out.blocked.blockers; row.findings = out.blocked.findings.map((f) => `${f.code}: ${f.message}`);
        if (out.blocked.findings.some((f) => HALTING.has(f.code))) report.haltedBy = out.blocked.findings.find((f) => HALTING.has(f.code))!.code;
      }
      return out;
    };
    const daRodada = juntosDe.get(item.articleId) ?? [];
    const juntos = [...daRodada, ...anterioresDoMesmoAssunto(item, daRodada, anteriores, now().getTime(), MAX_JUNTOS - daRodada.length)];
    if (juntos.length) row.juntos = juntos.map((j) => ({ articleId: j.articleId, sourceId: j.sourceId }));
    const job: ArticleJob = { articleId: item.articleId, editoria: item.editoria, evidences: [item.evidence, ...juntos.map((j) => j.evidence)], attempt: 0 };
    /** Aviso para a revisão (não bloqueia): blog autorizado sem confirmação oficial, ou com página oficial que não pôde ser lida. */
    let unconfirmed: Finding | null = null;
    if (foraDoSetor) {
      // DP-117: fonte secundária fora das 10 editorias não segue, sem busca de âncora nem modelo
      const out: StageOutcome = { kind: 'blocked', blocked: { articleId: item.articleId, stage: 'triage', blockers: ['not_relevant'], findings: [{ code: 'off_topic', message: 'fonte secundária fora das editorias do portal (DP-117)' }] } };
      const rec = await applyOutcome(deps.store, job, out, now().toISOString());
      row.status = rec.status; row.blockers = ['not_relevant']; row.findings = out.blocked.findings.map((f) => `${f.code}: ${f.message}`);
      offTopic++;
      report.offTopic.push(item.articleId);
      continue;
    }
    if (item.evidence.sourceTier === 'secondary') {
      // DP-29: blog é pista. Sem âncora em fonte primária habilitada, a matéria não segue (nem gasta modelo), salvo DP-59.
      const anc = await anchorEvidences(deps.collector, collected.effective, item.evidence);
      row.anchors = anc.anchors.map((e) => e.canonicalUrl);
      const ja = new Set(job.evidences.map((e) => e.canonicalUrl));
      job.evidences = [...job.evidences, ...anc.anchors.filter((e) => !ja.has(e.canonicalUrl))];
      // DP-59: blog autorizado segue mesmo sem página oficial; as que ele linkar (fontes habilitadas) entram como confirmação
      if (!anc.anchors.length && !isPermittedBlogAnchor(item.evidence)) {
        const why = anc.considered ? `os ${anc.considered} link(s) para fonte primária não puderam ser coletados (${anc.skipped.map((k) => k.code).join(',') || 'sem evidência'})` : 'o post não linka nenhuma fonte primária habilitada';
        const out: StageOutcome = { kind: 'blocked', blocked: { articleId: item.articleId, stage: 'triage', blockers: ['unanchored'], findings: [{ code: 'needs_primary_anchor', message: `fonte secundária sem âncora primária: ${why}` }] } };
        const rec = await applyOutcome(deps.store, job, out, now().toISOString());
        row.status = rec.status; row.blockers = ['unanchored']; row.findings = out.blocked.findings.map((f) => `${f.code}: ${f.message}`);
        await deps.store.appendAudit({ at: now().toISOString(), userId: null, action: 'factory.article', target: item.articleId, detail: `${row.status}; sem âncora primária` });
        premodel++;
        continue;
      }
      const unread = anc.considered - anc.anchors.length;
      // um item de fonte primária juntado (mesmo assunto, outra fonte) também confirma o blog autorizado
      const primarioJunto = juntos.some((j) => j.evidence.sourceTier !== 'secondary');
      if (isPermittedBlogAnchor(item.evidence) && ((!anc.anchors.length && !primarioJunto) || unread > 0)) {
        unconfirmed = { code: 'blog_unconfirmed', message: unread > 0
          ? `${unread} página(s) oficial(is) linkada(s) pelo blog não puderam ser lidas (${anc.skipped.map((k) => k.code).join(',') || 'sem evidência'}): confirmar antes de publicar`
          : 'sem página oficial linkada em fonte habilitada: confirmar no programa antes de publicar' };
      }
    }
    modelSlots++;
    await queue.enqueue({ stage: 'triage', jobId: `${item.articleId}:triage:0`, data: job });
    await queue.drain(persisting);
    if (unconfirmed) {
      const rec = await deps.store.getArticle(item.articleId);
      if (rec) await deps.store.putArticle({ ...rec, findings: [...rec.findings, unconfirmed] });
      row.findings = [...row.findings, `${unconfirmed.code}: ${unconfirmed.message}`];
    }
    await deps.store.appendAudit({ at: now().toISOString(), userId: null, action: 'factory.article', target: item.articleId, detail: `${row.status}; estágios: ${row.stages.join('>')}` });
    if (opts.onArticle) await opts.onArticle(row).catch(() => undefined);
  }
  await deps.store.appendAudit({ at: now().toISOString(), userId: null, action: 'factory.run', target: 'factory', detail: `${report.articles.length} matérias; ${report.stale.length} antigas descartadas; ${offTopic} fora das editorias; parada: ${report.haltedBy ?? 'não'}` });
  return report;
}

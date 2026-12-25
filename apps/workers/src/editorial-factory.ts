// Composição da Fábrica editorial para o staging (Frente 06): PostgreSQL (PgEditorialStore) + coletor com fetcher real
// (DNS fixado, anti-SSRF) + gateway de modelos (@ln/modelops: roteamento, orçamento e provedor) por trás da porta do Editorial.
// Tudo atrás de flags DESLIGADAS por padrão. Sem chamada de modelo real enquanto `modelosHabilitados` estiver desligada
// (cliente SIMULADO: o texto "SIMULADO" nunca vira matéria — o estágio recusa como invalid_model_output).
import type { Db } from '@ln/auth';
import { Pool } from 'pg';
import { anyPemSet, pgPoolConfig, selfCheckPemSet } from '@ln/db/tls';
import { onClientError } from '@ln/db/safe-log';
import { FLAG_DEFAULTS, type FlagState } from '@ln/contracts';
import {
  type ModelGateway, type PilotRowSink, normalizeModelId, Collector, type CollectorOptions, type Fetcher, type Resolver, type ReaderPort, type ShadowPort, StoreReadBudget, registeredCollectorGuards, shadowReader, shadowObserver, drainShadow, InMemoryAuditLog, runAutoralQueue, type AutoralQueueReport, SEED_SOURCES, SourceRegistry, createLlmGateway, createNodeFetcher, runFactory, runStage, applyOutcome, systemResolver,
  type ChatRequest, type ChatResult, type ChatTransport, type FactoryOptions, type FactoryReport, type RefusalCode, type TaskClass, type IndependenceMode, type StageDeps, type ArticleJob, type Stage,
  auditWhere, slugTaken, parseModelJson,
} from '@ln/editorial';
import { ANTHROPIC_PROVIDER, DEFAULT_CHECK_MODEL, DEFAULT_DRAFT_MODEL, DEFAULT_TRIAGE_MODEL, callAnthropic, callModel, type AnthropicDeps, type GatewayCall, type GatewayDeps } from '@ln/modelops';
import { PgEditorialStore } from './editorial-store';
import { fetchLongo } from './fetch-longo';

// ------------------------------------------------------------------------------------------------------------------
// Flags: o dono liga/desliga; aqui só se LÊ uma lista explícita e restrita (nunca ligar por padrão).
export const FACTORY_FLAG_WHITELIST = ['editorialCollector', 'editorialPipeline', 'publicacaoPortal', 'publicacaoAutonoma', 'modelosHabilitados'] as const;
export type FactoryFlagName = (typeof FACTORY_FLAG_WHITELIST)[number];

/** "editorialCollector,editorialPipeline" → overrides. Nome fora da lista é erro (nada de ligar flag por engano). */
export function parseFactoryFlags(csv: string | undefined): Partial<FlagState> {
  const out: Partial<FlagState> = {};
  for (const raw of (csv ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
    if (!(FACTORY_FLAG_WHITELIST as readonly string[]).includes(raw)) throw new Error(`flag fora da lista permitida da fábrica: ${raw}`);
    out[raw as FactoryFlagName] = true;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------------
// Transporte do Editorial sobre @ln/modelops (callModel): tarefa do pipeline → tarefa do catálogo do gateway.
const TASK_MAP: Partial<Record<TaskClass, string>> = {
  triage: 'classification', context: 'classification', draft: 'editorial_draft', factcheck: 'fact_check', review: 'editorial_review', roles: 'entity_resolution',
};
/** Trabalho editorial ainda NÃO publicado exige ZDR no processador; cargos saem de matéria já publicada. */
const UNPUBLISHED: ReadonlySet<TaskClass> = new Set(['triage', 'context', 'draft', 'factcheck', 'review']);

export interface ModelopsTransportOptions {
  deps: GatewayDeps;
  mode: 'production' | 'simulation';
  qualifiedModelIds: readonly string[];
  zdrVerifiedModelIds: readonly string[];
  now?: () => Date;
}

const refusalOf = (reason: string, detail: string): { refusal: RefusalCode; detail: string } => {
  if (reason === 'kill_global' || reason === 'kill_route') return { refusal: 'kill_switch', detail };
  if (reason.startsWith('budget') || reason === 'balance_low') return { refusal: /degrau|step|42|40|35/i.test(detail) ? 'budget_step_blocked' : 'budget_exhausted', detail };
  if (reason === 'unknown_class' || reason === 'personal_no_approved_processor' || reason === 'data_class_not_approved') return { refusal: 'restricted_data', detail };
  if (reason === 'draft_author_unknown' || reason === 'response_same_author') return { refusal: 'no_independent_provider', detail };
  return { refusal: 'model_disabled', detail: `${reason}: ${detail}` };
};

/** Autor do rascunho para o roteador de modelops: o modelo excluído (`provedor/modelo`) ou, sem ele, `provedor/rascunho`. */
function draftAuthorOf(req: ChatRequest): string | undefined {
  const m = req.excludeModels?.[0];
  // o roteador de modelops separa autores pelo prefixo de provedor (mais estrito que o DP-116); o estágio ainda confere o modelo na resposta
  if (m) return m.includes('/') ? m : `${req.excludeProviders[0] ?? (m.startsWith('claude') ? ANTHROPIC_PROVIDER : m)}/${m}`;
  return req.excludeProviders[0] ? `${req.excludeProviders[0]}/rascunho` : undefined;
}

export function createModelopsTransport(o: ModelopsTransportOptions): ChatTransport {
  return {
    async chat(req: ChatRequest): Promise<ChatResult> {
      const task = TASK_MAP[req.taskClass];
      // social_pack não tem rota de modelo no catálogo (composição determinística do Growth): recusa explícita, sem improvisar.
      if (!task) return { ok: false, refusal: 'model_disabled', detail: `sem rota de modelo para ${req.taskClass} (composição determinística)` };
      const call: GatewayCall = {
        task, dataClasses: ['public'], unpublished: UNPUBLISHED.has(req.taskClass), mode: o.mode,
        qualifiedModelIds: o.qualifiedModelIds, zdrVerifiedModelIds: o.zdrVerifiedModelIds, now: (o.now ?? (() => new Date()))(),
        // checagem/revisão independentes: o autor do rascunho (modelo exato, DP-116; ou o provedor, legado) é quem NÃO pode responder
        ...(draftAuthorOf(req) ? { draftModelId: draftAuthorOf(req)! } : {}),
        messages: req.messages,
        idempotencyKey: req.idempotencyKey,
        estimate: { promptTokens: req.estimate.promptTokens, cacheWriteTokens: 0, cacheReadTokens: 0, maxOutputTokens: req.estimate.maxOutputTokens, uncertain: true },
      };
      const out = await callModel(o.deps, call);
      if (out.status === 'deterministic') return { ok: false, refusal: 'model_disabled', detail: 'tarefa determinística: não passa por modelo' };
      if (out.status === 'blocked') return { ok: false, ...refusalOf(out.reason, out.detail) };
      const text = out.response.choices?.[0]?.message?.content ?? '';
      return {
        ok: true, provider: out.model.split('/')[0] ?? out.model, model: out.model, text,
        usage: { inputTokens: out.response.usage?.prompt_tokens ?? 0, outputTokens: out.response.usage?.completion_tokens ?? 0, costMicrosUsd: Math.round(out.costUsd * 1_000_000) },
      };
    },
  };
}

// ------------------------------------------------------------------------------------------------------------------
// Transporte do Editorial sobre a API da ANTHROPIC (texto da Fábrica; decisão do proprietário 05/12/2026). Mesmo BudgetGate/ledger.
// Independência (DP-116): checagem e revisão excluem o MODELO do redator. Sonnet redige; Opus checa e revisa (modelo distinto, mesmo
// provedor = independente). Se o modelo de checagem for o mesmo do redator, a tarefa é RECUSADA (no_independent_provider): a regra não afrouxa.
// Rascunho legado sem modelo registrado exclui o PROVEDOR: aí a Anthropic não responde (vai ao `independent`, se houver, ou recusa).
export interface AnthropicTransportOptions {
  deps: AnthropicDeps;
  /** LN_MODEL_DRAFT (padrão claude-sonnet-5-5): rascunho. */
  draftModel?: string;
  /** LN_MODEL_CHECK (padrão claude-opus-5-5): checagem de fatos e revisão (precisa ser modelo diferente do redator). */
  checkModel?: string;
  /** LN_MODEL_TRIAGE (padrão claude-haiku-5-5): triagem e contexto. */
  triageModel?: string;
  /** Opcional: transporte de OUTRO provedor só para rascunho legado que exclui o provedor inteiro. Ausente = recusa. */
  independent?: ChatTransport;
  /** Modelos que não começam por `claude-` vão ao OpenCode Go (assinatura do dono, 17/12/2026; ex.: DeepSeek). Ausente = recusa. */
  opencode?: OpenCodeOptions;
  now?: () => Date;
}

// OpenCode Go (pedido do proprietário 17/12/2026): assinatura mensal com franquia própria; a chamada não tem custo marginal (usage.cost 0),
// então não reserva no BudgetGate da Anthropic e entra no ledger da Fábrica como US$ 0. Endpoint compatível com OpenAI; a chave fica só
// em env (LN_OPENCODE_API_KEY): o repositório é público. Franquia esgotada (429/402) para a rodada como orçamento esgotado.
export const OPENCODE_PROVIDER = 'opencode-go';
export const OPENCODE_BASE_URL = 'https://opencode.ai/zen/go/v1';
export interface OpenCodeOptions { apiKey: string; baseUrl?: string; fetchImpl?: typeof fetch; session?: string; timeoutMs?: number; /** Linha de log sem texto de matéria: só modelo, tarefa e motivo. */ log?: (line: string) => void }
export const ehModeloOpenCode = (model: string): boolean => !normalizeModelId(model).startsWith('claude-');

async function callOpenCode(o: OpenCodeOptions, model: string, req: ChatRequest, maxTokens: number): Promise<ChatResult> {
  // sem fetchImpl: fetchLongo (o fetch nativo cai em 300 s sem cabeçalhos, antes do prazo de 10 min)
  const f = o.fetchImpl ?? (fetchLongo as unknown as typeof fetch);
  const vazio: ChatResult = { ok: true, provider: OPENCODE_PROVIDER, model, text: '', usage: { inputTokens: 0, outputTokens: 0, costMicrosUsd: 0 } };
  const avisa = (motivo: string) => o.log?.(`[workers] OpenCode Go: ${model} ${req.taskClass} sem saída útil (${motivo})`);
  // DeepSeek Pro leva minutos em checagem longa: 10 min por tentativa e uma nova tentativa em queda de rede, tempo esgotado ou 5xx
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    let res: Response;
    try {
      res = await f(`${(o.baseUrl ?? OPENCODE_BASE_URL).replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${o.apiKey}`, 'content-type': 'application/json', 'x-opencode-session': o.session ?? 'ln-fabrica' },
        // o raciocínio do DeepSeek conta no max_tokens: com 16 mil a redação longa acabava em finish_reason "length" e texto vazio (17/12 17:50Z).
        // Teto folgado (sem custo marginal) e esforço baixo no Flash, que tria e redige; o Pro (checagem) só aceita esforço alto.
        body: JSON.stringify({
          model, messages: req.messages.map((m) => ({ role: m.role, content: m.content })), max_tokens: Math.max(maxTokens, 96_000),
          ...(/flash/i.test(model) ? { reasoning_effort: 'low' } : {}),
        }),
        signal: AbortSignal.timeout(o.timeoutMs ?? 600_000),
      });
    } catch (e) {
      const causa = e instanceof Error ? ((e as { cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code) : undefined;
      avisa(`tentativa ${tentativa}: ${e instanceof Error ? e.name : 'erro de rede'}${causa ? ` ${causa}` : ''}`);
      continue;
    }
    if (res.status === 429 || res.status === 402) return { ok: false, refusal: 'budget_exhausted', detail: `OpenCode Go: franquia ou limite atingido (HTTP ${res.status})` };
    if (res.status === 401 || res.status === 403) return { ok: false, refusal: 'model_disabled', detail: `OpenCode Go: chave recusada (HTTP ${res.status})` };
    if (res.status >= 500) { avisa(`tentativa ${tentativa}: HTTP ${res.status}`); continue; }
    if (!res.ok) { avisa(`HTTP ${res.status}`); return vazio; }
    const j = await res.json().catch(() => null) as { model?: string; choices?: Array<{ finish_reason?: string; message?: { content?: string | null } }>; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } } | null;
    // NUL no texto quebra o json do Postgres (22P05): sai aqui
    const text = (j?.choices?.[0]?.message?.content ?? '').split(String.fromCharCode(0)).join('');
    const fim = j?.choices?.[0]?.finish_reason;
    if (!text.trim() || fim === 'length') avisa(`finish_reason ${fim ?? '?'}, ${text.length} caracteres`);
    else if (!/[{]/.test(text)) avisa('resposta sem JSON');
    return {
      ok: true, provider: OPENCODE_PROVIDER, model: j?.model ?? model, text,
      usage: { inputTokens: j?.usage?.prompt_tokens ?? 0, outputTokens: j?.usage?.completion_tokens ?? 0, costMicrosUsd: Math.round((j?.usage?.cost ?? 0) * 1_000_000) },
    };
  }
  return vazio;
}

const KINDS_DE_CLAIM = new Set(['fact', 'number', 'quote', 'date']);
/**
 * Diagnóstico (23/12/2026): o acervo com Haiku teve rascunhos recusados como invalid_model_output sem dizer o porquê. Quando a saída
 * da redação não passa no formato esperado, o log diz se o JSON não abriu (e onde o texto termina) ou qual campo falhou. Só lê; não muda nada.
 */
export function diagnosticarSaida(task: TaskClass, model: string, text: string, outputTokens: number, log: (m: string) => void = console.warn): void {
  if (task !== 'draft') return;
  const o = parseModelJson(text);
  const base = `[workers] redação fora do formato: modelo=${model} tokens_saida=${outputTokens} chars=${text.length}`;
  if (!o) {
    const fim = text.slice(-80).replace(/\s+/g, ' ');
    log(`${base} motivo=json_invalido fim="${fim}"`);
    return;
  }
  const faltam = ['headline', 'body'].filter((k) => typeof o[k] !== 'string');
  const claims = o['claims'];
  if (!Array.isArray(claims)) faltam.push('claims');
  if (faltam.length) { log(`${base} motivo=campos_ausentes campos=${faltam.join(',')} chaves=${Object.keys(o).join(',')}`); return; }
  const ruins = (claims as unknown[]).flatMap((c, i) => {
    if (typeof c !== 'object' || c === null) return [`#${i}:nao_objeto`];
    const r = c as Record<string, unknown>;
    const p: string[] = [];
    if (typeof r['id'] !== 'string') p.push('id');
    if (typeof r['text'] !== 'string') p.push('text');
    if (!Array.isArray(r['evidenceIds'])) p.push('evidenceIds');
    if (!KINDS_DE_CLAIM.has(String(r['kind']))) p.push(`kind=${String(r['kind'])}`);
    return p.length ? [`#${i}:${p.join('|')}`] : [];
  });
  if (ruins.length) log(`${base} motivo=claim_invalido ${ruins.slice(0, 5).join(' ')}`);
}

/** Quantas vezes uma etapa pode ser refeita com chave nova quando a resposta anterior, já paga, se perdeu num reinício. */
export const REFAZER_EXECUCAO = 3;
const TRIAGE_TASKS: ReadonlySet<TaskClass> = new Set(['triage', 'context', 'roles']);
const CHECK_TASKS: ReadonlySet<TaskClass> = new Set(['factcheck', 'review']);

export function createAnthropicTransport(o: AnthropicTransportOptions): ChatTransport {
  return {
    async chat(req: ChatRequest): Promise<ChatResult> {
      const task = TASK_MAP[req.taskClass];
      if (!task) return { ok: false, refusal: 'model_disabled', detail: `sem rota de modelo para ${req.taskClass} (composição determinística)` };
      if (req.excludeProviders.includes(ANTHROPIC_PROVIDER)) {
        if (o.independent) return o.independent.chat(req);
        return { ok: false, refusal: 'no_independent_provider', detail: `${req.taskClass} de rascunho sem modelo registrado precisa de provedor distinto do redator (anthropic) e nenhum outro provedor está configurado` };
      }
      const triage = TRIAGE_TASKS.has(req.taskClass);
      const model = triage ? (o.triageModel ?? DEFAULT_TRIAGE_MODEL) : CHECK_TASKS.has(req.taskClass) ? (o.checkModel ?? DEFAULT_CHECK_MODEL) : (o.draftModel ?? DEFAULT_DRAFT_MODEL);
      if ((req.excludeModels ?? []).some((x) => normalizeModelId(x) === normalizeModelId(model))) {
        return { ok: false, refusal: 'no_independent_provider', detail: `${req.taskClass} precisa de modelo distinto do redator (${model}); ajuste LN_MODEL_CHECK` };
      }
      if (ehModeloOpenCode(model)) {
        if (!o.opencode) return { ok: false, refusal: 'model_disabled', detail: `${model} exige LN_OPENCODE_API_KEY (OpenCode Go)` };
        return callOpenCode(o.opencode, model, req, triage ? Math.max(req.estimate.maxOutputTokens, 4_000) : Math.max(req.estimate.maxOutputTokens, 16_000));
      }
      const chamar = (idempotencyKey: string) => callAnthropic(o.deps, {
        task, model,
        system: req.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n'),
        user: req.messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n\n'),
        // pensamento adaptativo consome tokens de saída: piso folgado (a reserva usa este teto; o commit usa o custo real)
        maxOutputTokens: triage ? Math.max(req.estimate.maxOutputTokens, 4_000) : Math.max(req.estimate.maxOutputTokens, 16_000),
        promptTokens: req.estimate.promptTokens,
        effort: triage ? 'low' : 'medium',
        stream: !triage,
        idempotencyKey,
        now: (o.now ?? (() => new Date()))(),
      });
      // Execução repetida: o worker reiniciou no meio da rodada, a chamada anterior foi paga e a resposta se perdeu. A matéria refaz a etapa com
      // chave nova (no máximo REFAZER_EXECUCAO vezes). Antes isto virava "orçamento esgotado" e parava a RODADA inteira (22/12/2026 03:59Z).
      let out = await chamar(req.idempotencyKey);
      for (let n = 1; n <= REFAZER_EXECUCAO && out.status === 'blocked' && out.reason === 'budget_duplicate_execution'; n++) out = await chamar(`${req.idempotencyKey}:r${n}`);
      if (out.status === 'ok') {
        diagnosticarSaida(req.taskClass, out.model, out.text, out.usage.output_tokens);
        return {
          ok: true, provider: ANTHROPIC_PROVIDER, model: out.model, text: out.text,
          usage: { inputTokens: out.usage.input_tokens, outputTokens: out.usage.output_tokens, costMicrosUsd: Math.round(out.costUsd * 1_000_000) },
        };
      }
      // recusa do modelo ou saída cortada: a matéria é bloqueada pelo estágio (saída inválida), sem parar a rodada inteira
      if (out.reason === 'model_refusal' || out.reason === 'max_tokens' || out.reason === 'budget_duplicate_execution') {
        console.warn(`[workers] saída do modelo descartada: tarefa=${req.taskClass} modelo=${model} motivo=${out.reason} (${out.detail ?? ''})`);
        return { ok: true, provider: ANTHROPIC_PROVIDER, model, text: '', usage: { inputTokens: 0, outputTokens: 0, costMicrosUsd: Math.round((out.costUsd ?? 0) * 1_000_000) } };
      }
      // o código que para a rodada (model_disabled) junta credencial, crédito, limite de taxa e rede: só este aviso diz qual foi (25/12/2026)
      if (!out.reason.startsWith('budget')) console.warn(`[workers] modelo recusou a chamada: tarefa=${req.taskClass} modelo=${model} motivo=${out.reason} (${out.detail})`);
      return { ok: false, ...refusalOf(out.reason, out.detail) };
    },
  };
}

// ------------------------------------------------------------------------------------------------------------------
export interface RunEditorialFactoryInput {
  db: Db;
  /** Overrides de flags (lista restrita: ver parseFactoryFlags). Sem nada = tudo desligado. */
  flags?: Partial<FlagState>;
  /** Padrão TRUE: só coleta e relata (sem modelo, sem gravar matéria). */
  dryRun?: boolean;
  options?: Omit<FactoryOptions, 'dryRun'>;
  /** Deps do gateway de modelos (política, orçamento, cliente). Obrigatório fora do dry-run, salvo `modelGateway`. */
  gateway?: ModelopsTransportOptions;
  /** Texto na API da Anthropic (substitui `gateway` quando informado). O ledger persistente é o do BudgetGate dele. */
  anthropic?: AnthropicTransportOptions;
  /**
   * Gateway de modelos PRONTO (ex.: OpenBotModelGateway do piloto, DP-41, só staging). Quando informado substitui o gateway de modelops;
   * a chave de idempotência continua `<matéria>:<classe>:<tentativa>` e checagem/revisão recebem `reviewedDraftTaskId`.
   */
  modelGateway?: ModelGateway;
  /** Linha do piloto (planilha de medição): veredito do gate e output_valid gravados por tarefa. */
  pilotSink?: PilotRowSink;
  /** `agent` = independência por agente e execução (DP-71). Só com o `modelGateway` do piloto; nunca com o gateway tarifado. Ausente = por provedor. */
  independence?: IndependenceMode;
  /**
   * Orçamento persistido em PostgreSQL? Sem isso, `modelosHabilitados` é recusada (o teto de US$ 50/mês não sobreviveria a um restart).
   * Com `gateway` (modelops) vale o armazenamento REAL do gate (`gate.persistent`); esta declaração só conta para `modelGateway` pronto.
   */
  persistentLedger?: boolean;
  registry?: SourceRegistry;
  collector?: Collector;
  /** DP-31: serviço de leitura (ex.: TavilyReader) para as fontes com acesso 'via-provedor'. Ausente = essas fontes são puladas. */
  reader?: ReaderPort;
  /** Shadow ao vivo do roteador de scraping (só mede; ligado só no staging com SCRAPING_SHADOW_MODE=true). Ausente = nenhum efeito. */
  shadow?: ShadowPort;
  /** Rede e resolução de DNS do coletor padrão (testes injetam simulados; padrão: rede real com anti-SSRF). Ignorados se `collector` for informado. */
  fetcher?: Fetcher;
  resolver?: Resolver;
  /** Só para teste. Ausente = o que a decisão vigente manda para este uso (COLLECTOR_ALLOWLIST.appliesTo); o main não passa este campo. */
  collectorGuards?: Pick<CollectorOptions, 'allowlist' | 'hostBudget' | 'restrictedBudget'>;
  /** Opções do coletor padrão (ex.: ritmo). Só para testes/operação; o padrão mantém 3 s por host. */
  collectorOptions?: Partial<CollectorOptions>;
  now?: () => Date;
}

/** Gateway de modelops: o armazenamento do gate decide (não há como declarar persistência com ledger em memória). */
export function hasPersistentLedger(i: Pick<RunEditorialFactoryInput, 'gateway' | 'persistentLedger' | 'anthropic'>): boolean {
  if (i.anthropic) return i.anthropic.deps.gate.persistent;
  return i.gateway ? i.gateway.deps.gate.persistent : i.persistentLedger === true;
}

/** Falha fechada: a independência por agente só existe no gateway pronto do piloto, que informa quem fez cada tarefa. */
function independenceOf(i: Pick<RunEditorialFactoryInput, 'independence' | 'modelGateway' | 'pilotSink'>): { independence?: IndependenceMode } {
  if (i.independence !== 'agent') return {};
  if (!i.modelGateway || !i.pilotSink) throw new Error('independência por agente só vale no piloto (gateway e planilha do piloto); recusado');
  return { independence: 'agent' };
}

export async function runEditorialFactory(i: RunEditorialFactoryInput): Promise<FactoryReport> {
  const flags: FlagState = { ...FLAG_DEFAULTS, ...(i.flags ?? {}) };
  const dryRun = i.dryRun !== false;
  if (!dryRun && flags.modelosHabilitados && !hasPersistentLedger(i)) {
    throw new Error('modelosHabilitados exige ledger de orçamento persistente (PostgreSQL); recusado para não perder o teto mensal em um restart');
  }
  if (!dryRun && !i.gateway && !i.anthropic && !i.modelGateway) throw new Error('fora do dry-run é preciso informar o gateway de modelos');
  const store = new PgEditorialStore(i.db);
  const registry = i.registry ?? new SourceRegistry(SEED_SOURCES);
  const now = i.now ?? (() => new Date());
  const reader = shadowReader(i.reader, i.shadow);
  const observer = shadowObserver(i.shadow);
  const collector = i.collector ?? new Collector(i.fetcher ?? createNodeFetcher(), { now, resolver: i.resolver ?? systemResolver, flags, readBudget: new StoreReadBudget(store), ...(reader ? { reader } : {}), ...(observer ? { onDirectRead: observer } : {}), ...(i.collectorOptions ?? {}), ...(i.collectorGuards ?? registeredCollectorGuards(store, 'fabrica')) });
  const llm: ChatTransport = i.anthropic ? createAnthropicTransport(i.anthropic) : i.gateway ? createModelopsTransport(i.gateway) : { chat: async () => ({ ok: false, refusal: 'model_disabled', detail: 'dry-run: sem modelo' }) };
  const modelGateway = i.modelGateway ?? createLlmGateway(llm);
  try {
    return await runFactory({ store, registry, collector, gateway: modelGateway, audit: new InMemoryAuditLog(), flags, now, ...(i.pilotSink ? { pilotSink: i.pilotSink } : {}), ...independenceOf(i) }, { ...(i.options ?? {}), dryRun });
  } finally {
    await drainShadow(i.shadow); // o job só termina quando a fila da sombra termina
  }
}

/**
 * Pauta autoral (DP-29): processa as pautas PENDENTES registradas por POST /api/studio/editorial/pautas. Mesmas flags, gateway, coletor
 * e leitor da fábrica; termina cada matéria em 'aprovado' ou 'bloqueado' (sem recibo, sem publicação). Fora do dry-run exige gateway.
 */
export async function runEditorialAutoral(i: Omit<RunEditorialFactoryInput, 'options' | 'dryRun'> & { max?: number }): Promise<AutoralQueueReport> {
  const flags: FlagState = { ...FLAG_DEFAULTS, ...(i.flags ?? {}) };
  if (flags.modelosHabilitados && !hasPersistentLedger(i)) {
    throw new Error('modelosHabilitados exige ledger de orçamento persistente (PostgreSQL); recusado para não perder o teto mensal em um restart');
  }
  if (!i.gateway && !i.modelGateway) throw new Error('a pauta autoral chama modelo: informe o gateway de modelos');
  const store = new PgEditorialStore(i.db);
  const registry = i.registry ?? new SourceRegistry(SEED_SOURCES);
  const now = i.now ?? (() => new Date());
  const reader = shadowReader(i.reader, i.shadow);
  const observer = shadowObserver(i.shadow);
  const collector = i.collector ?? new Collector(i.fetcher ?? createNodeFetcher(), { now, resolver: i.resolver ?? systemResolver, flags, readBudget: new StoreReadBudget(store), ...(reader ? { reader } : {}), ...(observer ? { onDirectRead: observer } : {}), ...(i.collectorOptions ?? {}), ...(i.collectorGuards ?? registeredCollectorGuards(store, 'pauta_autoral')) });
  const modelGateway = i.modelGateway ?? createLlmGateway(createModelopsTransport(i.gateway!));
  try {
    return await runAutoralQueue({ store, registry, collector, gateway: modelGateway, audit: new InMemoryAuditLog(), flags, now, ...(i.pilotSink ? { pilotSink: i.pilotSink } : {}), ...independenceOf(i) }, { ...(i.max ? { max: i.max } : {}) });
  } finally {
    await drainShadow(i.shadow);
  }
}

/**
 * Piloto de 10 matérias pelo OpenBot (DP-41, SÓ staging): gateway do OpenBot no lugar do de modelops e gravação do veredito na linha do piloto.
 * Liga só com APP_ENV=staging E LN_OPENBOT_PILOT=1 (as duas; qualquer outra combinação = nada muda e nada é importado). A montagem real
 * (OpenBotModelGateway com PgTaskIo, fila, ledger e flags + PgPilotRowStore/applyRowPatch) fica no módulo de fiação do Backend/Integration, que
 * precisa exportar `createPilotWiring(env): Promise<{ gateway: ModelGateway; sink: PilotRowSink }>`; o Editorial não depende desses pacotes.
 * Ligada e sem o módulo, o job RECUSA começar (não cai em silêncio no gateway de modelops).
 */
export async function loadPilotWiring(env: Record<string, string | undefined>, importer: (spec: string) => Promise<Record<string, unknown>> = (s) => import(/* @vite-ignore */ s) as Promise<Record<string, unknown>>): Promise<{ gateway: ModelGateway; sink: PilotRowSink; independence?: IndependenceMode } | undefined> {
  if (env['LN_OPENBOT_PILOT'] !== '1') return undefined;
  if (env['APP_ENV'] !== 'staging') throw new Error('LN_OPENBOT_PILOT=1 só vale com APP_ENV=staging (DP-41): recusado');
  const spec = env['LN_OPENBOT_PILOT_WIRING'] ?? '@ln/openbot-wiring';
  const mod = await importer(spec).catch(() => null);
  const make = mod?.['createPilotWiring'];
  if (typeof make !== 'function') throw new Error(`LN_OPENBOT_PILOT=1, mas ${spec} (createPilotWiring) não está disponível neste ambiente`);
  const w = (await make(env)) as { gateway?: ModelGateway; sink?: PilotRowSink; independence?: IndependenceMode };
  if (!w?.gateway || typeof w.gateway.invoke !== 'function') throw new Error('createPilotWiring não devolveu um gateway com invoke()');
  return { gateway: w.gateway, ...(w.sink ? { sink: w.sink } : {}), ...(w.independence === 'agent' ? { independence: w.independence } : {}) } as { gateway: ModelGateway; sink: PilotRowSink; independence?: IndependenceMode };
}

/**
 * Shadow ao vivo do roteador de scraping (só medição; dono: loyalty-news-scraping-benchmark). Desligado por padrão: só com SCRAPING_SHADOW_MODE=true
 * (staging) o pacote do benchmark é carregado e o caminho do JSONL vem de SCRAPING_SHADOW_SINK. O pacote não é dependência do Editorial: se a
 * flag estiver ligada e o pacote ou a fábrica `createLiveShadowFromEnv` não existirem, o job RECUSA começar (não segue sem medir em silêncio).
 */
export async function loadShadow(env: Record<string, string | undefined>, importer: (spec: string) => Promise<Record<string, unknown>> = (s) => import(/* @vite-ignore */ s) as Promise<Record<string, unknown>>): Promise<ShadowPort | undefined> {
  if (env['SCRAPING_SHADOW_MODE'] !== 'true') return undefined;
  const mod = await importer('@ln/scraping-benchmark').catch(() => null);
  const make = mod?.['createLiveShadowFromEnv'];
  if (typeof make !== 'function') throw new Error('SCRAPING_SHADOW_MODE=true, mas @ln/scraping-benchmark (createLiveShadowFromEnv) não está disponível neste ambiente');
  return make(env) as ShadowPort;
}

/**
 * Pool do PostgreSQL da Fábrica, SEMPRE com TLS (ADR-001; a Vertra exige TLS com certificado de cliente: DB_SSL_CA_PEM, DB_SSL_CERT_PEM e
 * DB_SSL_KEY_PEM, em PEM multilinha ou numa linha com \n escapado). Mesmo construtor do worker e do auth (`pgPoolConfig` de @ln/db/tls):
 * a URL perde os parâmetros de TLS e o `ssl` vem do ambiente; em NODE_ENV=production, sem os PEM, é erro (falha fechada); `DB_SSL_MODE=disable`
 * só com CI=true. Os PEM são conferidos ANTES de conectar (só nomes e fatos de formato, nunca o conteúdo). `pool.on('error')` (C1): sem ouvinte
 * o Node imprime o objeto do erro inteiro, com ca/cert/key do TLS; o ouvinte registra só nome, código e mensagem saneada.
 */
export function createFactoryPool(env: Record<string, string | undefined>, opts: { max?: number; log?: (line: string) => void } = {}): Pool {
  const log = opts.log ?? ((l: string) => console.log(l));
  if (anyPemSet(env, 'DB_SSL')) {
    const r = selfCheckPemSet(env, 'DB_SSL');
    for (const l of r.lines) log(`[fábrica] TLS ${r.ok ? '' : 'PROBLEMA: '}${l}`);
    if (!r.ok) throw new Error('TLS inválido: veja as linhas "TLS PROBLEMA" acima (variável, erro e formato recebido)');
  }
  // A Fábrica só roda contra o banco da Vertra: sem DB_SSL_MODE explícito vale verify-full (PEM obrigatório em QUALQUER NODE_ENV).
  // A única saída sem TLS é `DB_SSL_MODE=disable` com `CI=true` (Postgres efêmero do CI).
  const pool = new Pool(pgPoolConfig({ ...env, DB_SSL_MODE: env['DB_SSL_MODE'] ?? 'verify-full' }, { max: opts.max ?? 4 })); // lança sem os PEM ou com DB_SSL_MODE inválido
  pool.on('error', onClientError('[fábrica] pg (conexão ociosa)', opts.log ? (l) => opts.log!(l) : undefined)); // C1
  return pool;
}

// ------------------------------------------------------------------------------------------------------------------
// Reprocessamento por articleId + etapa (F, aprovado pelo PM em 26/11): caminho de OPERADOR, uma matéria, uma etapa.
// Nasceu da art_5d5557a6: o status voltou para collected, mas runFactory só processa o que coletou na rodada, e o id é
// estável pela URL canônica. Aqui a matéria vem do store (não da coleta), roda UMA etapa e grava a trilha com operador e motivo.
// Recusa bloqueio editorial real (finding unsupported_*); idempotente por articleId+etapa (trilha editorial.reprocess).
export type ReprocessStage = Extract<Stage, 'triage' | 'context' | 'draft' | 'factcheck' | 'review'>;
export const REPROCESS_STAGES: readonly ReprocessStage[] = ['triage', 'context', 'draft', 'factcheck', 'review'];

export class ReprocessRefused extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'ReprocessRefused'; }
}

export function reprocessRefusal(a: { status: string; findings: Array<{ code: string }> }): string[] {
  const out: string[] = [];
  if (['aprovado', 'publicado', 'corrigido', 'despublicado'].includes(a.status)) out.push(`status ${a.status}: use o fluxo próprio (publicação/correção), não o reprocessamento`);
  // Bloqueio editorial é por FINDING, não por lista de status: fato não suportado, duplicidade e âncora ausente
  // exigem decisão editorial, não reprocessamento de infraestrutura.
  const editorial = [...new Set(a.findings.filter((f) => /^unsupported_/.test(f.code) || f.code === 'duplicate' || f.code === 'unanchored').map((f) => f.code))];
  if (editorial.length) out.push(`falha editorial real (${editorial.join(', ')}): só bloqueio de infraestrutura ou falso positivo se reprocessa`);
  return out;
}

export interface ReprocessReport { articleId: string; stage: ReprocessStage; status: string; findings: string[]; operatorId: string; motivo: string }

export async function runEditorialReprocess(
  i: Omit<RunEditorialFactoryInput, 'options' | 'dryRun'> & { articleId: string; stage: ReprocessStage; motivo: string; operatorId: string },
): Promise<ReprocessReport> {
  const flags: FlagState = { ...FLAG_DEFAULTS, ...(i.flags ?? {}) };
  if (!i.modelGateway && !i.gateway) throw new ReprocessRefused('NO_GATEWAY', 'reprocessar chama modelo: informe o gateway');
  if (!REPROCESS_STAGES.includes(i.stage)) throw new ReprocessRefused('BAD_STAGE', `etapa inválida: ${String(i.stage)} (use ${REPROCESS_STAGES.join('|')})`);
  if (i.motivo.trim().length < 10) throw new ReprocessRefused('BAD_MOTIVO', 'motivo curto: explique em 10 a 500 caracteres por que o bloqueio é de infraestrutura/falso positivo');
  if (!i.operatorId.trim()) throw new ReprocessRefused('NO_OPERATOR', 'operador identificado é obrigatório');
  const store = new PgEditorialStore(i.db);
  const article = await store.getArticle(i.articleId);
  if (!article) throw new ReprocessRefused('NOT_FOUND', `matéria ${i.articleId} não encontrada`);
  const refusal = reprocessRefusal(article);
  if (refusal.length) throw new ReprocessRefused('REFUSED', refusal.join(' | '));
  const target = `${i.articleId}:${i.stage}`;
  const jaPedido = (await auditWhere(store, { actions: ['editorial.reprocess'], target })).length > 0;
  if (jaPedido) throw new ReprocessRefused('ALREADY_REQUESTED', `${target} já foi reprocessado uma vez; a mesma etapa não duplica tarefa`);
  const now = i.now ?? (() => new Date());
  const registry = i.registry ?? new SourceRegistry(SEED_SOURCES);
  const llm: ChatTransport = i.gateway ? createModelopsTransport(i.gateway) : { chat: async () => ({ ok: false, refusal: 'model_disabled', detail: 'sem transporte' }) };
  const modelGateway = i.modelGateway ?? createLlmGateway(llm);
  const stageDeps: StageDeps = {
    gateway: modelGateway, registry, audit: new InMemoryAuditLog(), flags, now,
    slugExists: (slug) => slugTaken(store, slug),
    ...(i.pilotSink ? { pilotSink: i.pilotSink } : {}),
  };
  const job: ArticleJob = { articleId: article.articleId, editoria: article.editoria, evidences: article.evidences, ...(article.draft ? { draft: article.draft } : {}), attempt: 0 };
  const out = await runStage(stageDeps, { stage: i.stage, jobId: `${target}:rp`, data: job });
  const rec = await applyOutcome(store, job, out, now().toISOString());
  await store.appendAudit({
    at: now().toISOString(), userId: i.operatorId, action: 'editorial.reprocess', target,
    detail: JSON.stringify({ motivo: i.motivo, status: rec.status, ...(out.kind === 'blocked' ? { blockers: out.blocked.blockers, findings: out.blocked.findings.map((f) => f.code) } : {}) }),
  });
  return { articleId: i.articleId, stage: i.stage, status: rec.status, findings: out.kind === 'blocked' ? out.blocked.findings.map((f) => f.code) : [], operatorId: i.operatorId, motivo: i.motivo };
}

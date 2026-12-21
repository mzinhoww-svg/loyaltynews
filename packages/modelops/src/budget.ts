// Portão de orçamento: reserva atômica em micro-USD contra o teto agregado de US$ 50 (DP-04, ADR-015).
// Cada operação roda dentro de store.withLock: no banco, uma transação com trava de consultoria, então
// processos diferentes não estouram o teto. O estado vem do log (replay), então sobrevive a restart.
import { usdToMicro, microToUsd } from './money';
import { monthKey } from './month';
import { budgetStepKeys, capForMonth, isUncappedMonth, UNCAPPED_MICRO } from './budget-steps';
import { PostgresLedgerStore } from './budget-pg';
import { checkExternalSpend, replay, spentMicro, type KillState, type LedgerIO, type LedgerStore, type Lane, type ReservationState } from './ledger';
import { AUDIT_RESERVE_TASK_KEYS, type ModelPolicy, type Pool, type TaskClass } from './types';

export interface GateConfig {
  capMicro: number; // teto mensal agregado (50)
  providerAllocationMicro: Record<string, number>; // openai 20, anthropic 22, deepseek 0
  imageAllocationMicro: number; // images 0
  escalationSublimitMicro: number; // 5 dentro da verba da Anthropic
  reserveMicro: number; // 8, exclusiva de auditoria e errata
  reserveTaskIds: readonly string[];
  ceilingMicro: Record<TaskClass, number>; // degraus: premium 35, não essencial 40, essencial 42, reserva 50
  qualificationCapMicro: number; // teto próprio do modo qualification (ADR-021): até 5; 0 = sem modo
}

export interface ReserveInput {
  taskId: string;
  taskClass: TaskClass;
  lane: Lane;
  route?: string; // rota da política (ex.: review); registrada para auditoria
  provider: string;
  model: string;
  escalation: boolean;
  /** Modo qualification (ADR-021): pool `qualification`, dentro do teto próprio; sem verba de provedor, degrau nem reserva de auditoria. */
  qualification?: boolean;
  /** Teto (US$) da etapa desta chamada de qualificação (v7). Gasto da etapa = reservas do pool com o mesmo `taskId`. */
  qualificationStageCapUsd?: number;
  amountUsd: number | null; // teto superior estimado; null = custo desconhecido
  at: Date;
  /** Id da execução. Mesma chave com reserva viva (aberta, pendente ou conciliada) = recusa `duplicate_execution`, sem nova reserva nem cobrança. */
  idempotencyKey?: string;
}

export type ReserveRefusal =
  | 'unknown_cost'
  | 'zero_allocation'
  | 'image_allocation_zero'
  | 'reserve_task_not_eligible'
  | 'reserve_pool_exhausted'
  | 'provider_allocation_exhausted'
  | 'escalation_sublimit'
  | 'step_ceiling'
  | 'hard_cap'
  | 'kill_switch'
  | 'qualification_cap'
  | 'duplicate_execution';

export type ReserveResult =
  | { ok: true; reservationId: string; amountMicro: number }
  | { ok: false; reason: ReserveRefusal; detail: string };

export interface Snapshot {
  monthKey: string;
  /**
   * Gasto AGREGADO do mês (L-13, teto único de US$ 50): o deste ledger (`ownMicro`) + o de fora que conta no mesmo teto (`externalMicro`,
   * ex.: OpenBot). É este total que os degraus (35/40/42) e o teto de 50 conferem.
   */
  totalMicro: number;
  /** Só o deste ledger (reservas abertas, pendentes e conciliadas do modelops). */
  ownMicro: number;
  /** Gasto de fora deste ledger por origem (ex.: `openbot_recorded`, `openbot_in_flight`); vazio quando não há. */
  externalMicro: Record<string, number>;
  allocationMicro: number;
  reserveMicro: number;
  providerMicro: Record<string, number>;
  escalationMicro: number;
  /** Gasto do pool `qualification` (conta no total, no teto de US$ 50 e na verba do provedor; nunca na reserva de 8). */
  qualificationMicro: number;
  openReservations: number;
  pendingReservations: number;
}

export interface CommitResult {
  ok: boolean;
  overrun: boolean;
  actualMicro: number;
  detail: string;
}

// Constrói a configuração do portão a partir da política validada. Degraus mapeados explicitamente.
// `at` escolhe o mês: um mês com teto maior aprovado (MONTHLY_CAP_OVERRIDES_USD) soma a diferença na verba anthropic e nos degraus.
export function gateConfigFromPolicy(policy: ModelPolicy, at: Date = new Date()): GateConfig {
  const rules = policy.rules;
  const alloc = rules.budget_allocation_usd;
  const steps = rules.budget_steps_usd;
  const capUsd = capForMonth(rules.hard_monthly_budget_usd, monthKey(at));
  const extraUsd = capUsd - rules.hard_monthly_budget_usd;
  const providerAllocationMicro: Record<string, number> = {
    openai: usdToMicro(alloc.openai),
    anthropic: usdToMicro(alloc.anthropic + extraUsd),
  };
  // v5 ainda traz DeepSeek (verba 0); a v6/DP-26 o remove: sem entrada, o provedor cai em `zero_allocation`
  if (alloc.deepseek !== undefined) providerAllocationMicro.deepseek = usdToMicro(alloc.deepseek);
  const cfg: GateConfig = {
    capMicro: usdToMicro(capUsd),
    providerAllocationMicro,
    imageAllocationMicro: usdToMicro(alloc.images),
    // v5: `..._opus_fable_included`; v6: `..._opus_included` (só Opus)
    escalationSublimitMicro: usdToMicro(alloc.anthropic_escalation_opus_included ?? alloc.anthropic_escalation_opus_fable_included ?? 0),
    reserveMicro: usdToMicro(alloc.audit_errata_reserve),
    reserveTaskIds: AUDIT_RESERVE_TASK_KEYS,
    qualificationCapMicro: qualificationPoolCapMicro(policy.qualification?.mode),
    // degraus nas frações do teto (70/80/84/100%): 35/40/42/50 com teto 50; 105/120/126/150 com teto 150. Mês com teto maior aprovado:
    // a diferença soma em TODOS os degraus (dez/2026 +10: 115/130/136/160), senão o degrau de 80% engole quase tudo e nada novo roda.
    ceilingMicro: (() => {
      const [premium, nonEssential, essential, reserve] = budgetStepKeys(rules.hard_monthly_budget_usd).map((k) => findStep(steps, k) + extraUsd);
      return { premium: usdToMicro(premium!), non_essential: usdToMicro(nonEssential!), essential: usdToMicro(essential!), reserve: usdToMicro(reserve!) };
    })(),
  };
  if (!isUncappedMonth(monthKey(at))) return cfg;
  // mês sem teto (decisão do proprietário de 21/12/2026): todo limite em dinheiro vira UNCAPPED_MICRO; verba zero continua zero (provedor desligado)
  const sem = (m: number): number => (m > 0 ? UNCAPPED_MICRO : m);
  return {
    ...cfg,
    capMicro: UNCAPPED_MICRO,
    providerAllocationMicro: Object.fromEntries(Object.entries(cfg.providerAllocationMicro).map(([k, v]) => [k, sem(v)])),
    escalationSublimitMicro: UNCAPPED_MICRO,
    reserveMicro: UNCAPPED_MICRO,
    ceilingMicro: { premium: UNCAPPED_MICRO, non_essential: UNCAPPED_MICRO, essential: UNCAPPED_MICRO, reserve: UNCAPPED_MICRO },
  };
}

// Teto do pool de qualificação: v6 = cap_usd; v7 = soma dos tetos por etapa (cada etapa tem o seu, conferido na reserva). Sem modo = 0.
function qualificationPoolCapMicro(mode: NonNullable<ModelPolicy['qualification']>['mode']): number {
  if (!mode) return 0;
  const stages = Object.values(mode.stage_caps_usd ?? {});
  if (stages.length > 0) return stages.reduce((a, v) => a + usdToMicro(v), 0);
  return mode.cap_usd === undefined ? 0 : usdToMicro(mode.cap_usd);
}

// Os valores dos degraus são texto ("stop premium/experiments"); o teto de cada degrau vem da chave.
function findStep(steps: Record<string, string>, key: string): number {
  if (!(key in steps)) throw new Error(`degrau ${key} ausente`);
  return Number(key);
}

export class BudgetGate {
  private readonly config: GateConfig;
  private readonly store: LedgerStore;

  constructor(config: GateConfig, store: LedgerStore) {
    this.config = config;
    this.store = store;
  }

  /** O ledger sobrevive a restart (PostgreSQL)? Derivado do armazenamento real, nunca declarado por quem chama. */
  get persistent(): boolean {
    return this.store instanceof PostgresLedgerStore;
  }

  private async states(io: LedgerIO): Promise<Map<string, ReservationState>> {
    return replay(await io.readAll());
  }

  async snapshot(at: Date): Promise<Snapshot> {
    return this.store.withLock(async (io) => this.computeSnapshot(await this.states(io), monthKey(at), await this.external(io, monthKey(at))));
  }

  /** Gasto externo lido sob a MESMA trava (L-13). Erro propaga: sem saber o gasto de fora, nada é reservado (falha fechada). */
  private async external(io: LedgerIO, month: string): Promise<Record<string, number>> {
    return io.externalSpend ? checkExternalSpend(await io.externalSpend(month)) : {};
  }

  private computeSnapshot(states: Map<string, ReservationState>, month: string, external: Record<string, number> = {}): Snapshot {
    const externalTotal = Object.values(external).reduce((a, v) => a + v, 0);
    const snap: Snapshot = {
      monthKey: month,
      totalMicro: externalTotal,
      ownMicro: 0,
      externalMicro: { ...external },
      allocationMicro: 0,
      reserveMicro: 0,
      providerMicro: {},
      escalationMicro: 0,
      qualificationMicro: 0,
      openReservations: 0,
      pendingReservations: 0,
    };
    for (const s of states.values()) {
      if (s.monthKey !== month) continue;
      const spent = spentMicro(s);
      if (s.status === 'open') snap.openReservations += 1;
      if (s.status === 'pending') snap.pendingReservations += 1;
      if (s.pool === 'qualification') {
        // DP-30/ADR-021: a qualificação debita a VERBA do provedor chamado (e o teto de US$ 50), nunca a reserva de 8
        snap.qualificationMicro += spent;
        snap.allocationMicro += spent;
        snap.providerMicro[s.provider] = (snap.providerMicro[s.provider] ?? 0) + spent;
      } else if (s.pool === 'reserve') {
        snap.reserveMicro += spent;
      } else {
        snap.allocationMicro += spent;
        snap.providerMicro[s.provider] = (snap.providerMicro[s.provider] ?? 0) + spent;
        if (s.escalation) snap.escalationMicro += spent;
      }
      snap.totalMicro += spent;
      snap.ownMicro += spent;
    }
    return snap;
  }

  async reserve(input: ReserveInput): Promise<ReserveResult> {
    return this.store.withLock(async (io) => {
      const month = monthKey(input.at);
      const refuse = (reason: ReserveRefusal, detail: string): ReserveResult => ({ ok: false, reason, detail });

      // 0. Parada persistida (defesa em profundidade: o gateway já a lê antes de rotear, mas a reserva é o último ponto antes do gasto).
      //    Global recusa tudo, inclusive auditoria; parada de rota recusa só aquela rota. Conciliar e liberar não passam por aqui.
      const kill = await io.readKill();
      if (kill.global) return refuse('kill_switch', 'parada global ativa');
      if (input.route && kill.routes.includes(input.route)) return refuse('kill_switch', `rota ${input.route} parada`);

      // 0b. Idempotência por execução: a mesma chave não gera nova reserva nem nova cobrança (vale entre processos: lido sob a trava).
      //     Reserva liberada (nada cobrado) não bloqueia a repetição; a nova reserva ganha sufixo para respeitar o índice único do banco.
      let storedKey: string | undefined;
      if (input.idempotencyKey !== undefined) {
        if (input.idempotencyKey === '' || input.idempotencyKey.includes('~')) return refuse('duplicate_execution', 'chave de idempotência inválida');
        const base = input.idempotencyKey;
        const same = [...(await this.states(io)).values()].filter((s) => s.idempotencyKey === base || s.idempotencyKey?.startsWith(`${base}~`));
        const live = same.find((s) => s.status !== 'released');
        if (live) return refuse('duplicate_execution', `execução ${base} já tem a reserva ${live.id} (${live.status})`);
        storedKey = same.length === 0 ? base : `${base}~${same.length}`;
      }

      // 1. Custo desconhecido bloqueia (block_unknown_cost).
      if (input.amountUsd === null || !Number.isFinite(input.amountUsd) || input.amountUsd < 0) {
        return refuse('unknown_cost', 'custo máximo não estimado');
      }
      const amountMicro = usdToMicro(input.amountUsd);

      // 1b. Modo qualification (ADR-021, DP-30): pool próprio com teto próprio (cap_usd), dentro do teto mensal de US$ 50 e debitando a verba
      //     do provedor chamado; NÃO usa degrau nem a reserva de auditoria. Teto 0 = modo ausente.
      if (input.qualification) {
        if (this.config.qualificationCapMicro <= 0) return refuse('qualification_cap', 'modo de qualificação sem teto configurado');
        const statesQ = await this.states(io);
        const snapQ = this.computeSnapshot(statesQ, month, await this.external(io, month));
        if (input.qualificationStageCapUsd !== undefined) {
          // teto da etapa conferido ANTES de reservar: gasto da etapa no mês + esta reserva não pode passar dele
          const stageCap = usdToMicro(input.qualificationStageCapUsd);
          let stageSpent = 0;
          for (const s of statesQ.values()) if (s.monthKey === month && s.pool === 'qualification' && s.taskId === input.taskId) stageSpent += spentMicro(s);
          if (stageSpent + amountMicro > stageCap) {
            return refuse('qualification_cap', `teto da etapa de US$ ${microToUsd(stageCap)} atingido (${microToUsd(stageSpent)} gastos + ${microToUsd(amountMicro)} reservados)`);
          }
        }
        if (snapQ.qualificationMicro + amountMicro > this.config.qualificationCapMicro) {
          return refuse('qualification_cap', `teto de qualificação de US$ ${microToUsd(this.config.qualificationCapMicro)} atingido`);
        }
        if (snapQ.totalMicro + amountMicro > this.config.capMicro) return refuse('hard_cap', 'teto mensal de US$ 50 atingido (agregado: modelops + OpenBot)');
        // a qualificação sai da verba do provedor chamado (com production_enabled=false as verbas 20/22 estão ociosas); nunca da reserva de 8
        const qCap = this.config.providerAllocationMicro[input.provider];
        if (qCap === undefined || qCap === 0) return refuse('zero_allocation', `verba zero ou inexistente para ${input.provider}`);
        if ((snapQ.providerMicro[input.provider] ?? 0) + amountMicro > qCap) {
          return refuse('provider_allocation_exhausted', `verba de ${input.provider} esgotada no mês`);
        }
        const qid = await io.nextReservationId();
        await io.append({
          seq: (await io.readAll()).length + 1,
          at: input.at.toISOString(),
          monthKey: month,
          type: 'reserve',
          reservationId: qid,
          taskId: input.taskId,
          taskClass: 'non_essential',
          pool: 'qualification',
          lane: input.lane,
          ...(input.route ? { route: input.route } : {}),
          provider: input.provider,
          model: input.model,
          escalation: false,
          amountMicro,
          ...(storedKey ? { idempotencyKey: storedKey } : {}),
        });
        return { ok: true, reservationId: qid, amountMicro };
      }

      // 2. Reserva exclusiva: só tarefas de auditoria podem tocar a reserva de 8.
      const isAudit = this.config.reserveTaskIds.includes(input.taskId);
      if (input.taskClass === 'reserve' && !isAudit) {
        return refuse('reserve_task_not_eligible', `tarefa ${input.taskId} não pode usar a reserva`);
      }

      // 3. Verba zero vale para qualquer bolsa: provedor sem verba (DeepSeek) não recebe chamada.
      const providerCap = this.config.providerAllocationMicro[input.provider];
      if (providerCap === undefined || providerCap === 0) {
        return refuse('zero_allocation', `verba zero ou inexistente para ${input.provider}`);
      }
      if (input.lane === 'image' && this.config.imageAllocationMicro === 0) {
        return refuse('image_allocation_zero', 'verba de imagens é zero até o preço ser verificado');
      }

      const snap = this.computeSnapshot(await this.states(io), month, await this.external(io, month));

      // 4. Bolsa. Auditoria usa a verba do provedor até 42 e a reserva de 8 acima de 42 (DP-02 v5).
      //    Demais tarefas nunca tocam a reserva.
      const pool: Pool = isAudit && snap.totalMicro + amountMicro > this.config.ceilingMicro.essential ? 'reserve' : 'allocation';
      const stepClass: TaskClass = pool === 'reserve' ? 'reserve' : input.taskClass === 'reserve' ? 'essential' : input.taskClass;

      if (pool === 'reserve') {
        if (snap.reserveMicro + amountMicro > this.config.reserveMicro) {
          return refuse('reserve_pool_exhausted', 'reserva de 8 esgotada no mês');
        }
      } else {
        const providerSpent = snap.providerMicro[input.provider] ?? 0;
        if (providerSpent + amountMicro > providerCap) {
          return refuse('provider_allocation_exhausted', `verba de ${input.provider} esgotada no mês`);
        }
        if (input.escalation) {
          if (snap.escalationMicro + amountMicro > this.config.escalationSublimitMicro) {
            return refuse('escalation_sublimit', 'sublimite de escalonamento (Opus/Fable) esgotado');
          }
        }
      }

      // 4. Degrau da classe: o gasto total projetado não pode passar do teto da classe.
      const ceiling = this.config.ceilingMicro[stepClass];
      if (snap.totalMicro + amountMicro > ceiling) {
        return refuse('step_ceiling', `degrau ${microToUsd(ceiling)} para classe ${input.taskClass}`);
      }

      // 5. Teto mensal agregado, sempre.
      if (snap.totalMicro + amountMicro > this.config.capMicro) {
        return refuse('hard_cap', 'teto mensal de US$ 50 atingido (agregado: modelops + OpenBot)');
      }

      // Id vem do armazenamento (UUID), não da contagem de eventos: sem colisão entre processos.
      const id = await io.nextReservationId();
      const seq = (await io.readAll()).length + 1; // ordem informativa do log; não identifica a reserva
      await io.append({
        seq,
        at: input.at.toISOString(),
        monthKey: month,
        type: 'reserve',
        reservationId: id,
        taskId: input.taskId,
        taskClass: input.taskClass,
        pool,
        lane: input.lane,
        route: input.route ?? '',
        provider: input.provider,
        model: input.model,
        escalation: input.escalation,
        amountMicro,
        ...(storedKey ? { idempotencyKey: storedKey } : {}),
      });
      return { ok: true, reservationId: id, amountMicro };
    });
  }

  // Estado atual de uma reserva (ou undefined se não existe).
  async statusOf(reservationId: string): Promise<ReservationState | undefined> {
    return this.store.withLock(async (io) => (await this.states(io)).get(reservationId));
  }

  // Reservas conciliadas (committed) de um mês, para a conciliação com o provedor (G4.2).
  async committedOf(month: string): Promise<ReservationState[]> {
    return this.store.withLock(async (io) => [...(await this.states(io)).values()].filter((s) => s.monthKey === month && s.status === 'committed'));
  }

  // Resultado incerto depois do envio: a reserva continua contando no teto como pendente de conciliação.
  async markPending(reservationId: string, reason: string, at: Date): Promise<CommitResult> {
    return this.store.withLock(async (io) => {
      const s = (await this.states(io)).get(reservationId);
      if (!s) return { ok: false, overrun: false, actualMicro: 0, detail: 'reserva inexistente' };
      if (s.status !== 'open') return { ok: false, overrun: false, actualMicro: 0, detail: `reserva já ${s.status}` };
      await io.append({
        seq: (await io.readAll()).length + 1,
        at: at.toISOString(),
        monthKey: s.monthKey,
        type: 'pending',
        reservationId,
        reason,
      });
      return { ok: true, overrun: false, actualMicro: 0, detail: 'pendente de conciliação' };
    });
  }

  // Conciliação pelo custo real. generationId é a prova da cobrança (id da geração no provedor).
  async commit(reservationId: string, actualUsd: number, at: Date, generationId?: string): Promise<CommitResult> {
    return this.store.withLock(async (io) => {
      const states = await this.states(io);
      const s = states.get(reservationId);
      if (!s) return { ok: false, overrun: false, actualMicro: 0, detail: 'reserva inexistente' };
      if (s.status !== 'open' && s.status !== 'pending') {
        return { ok: false, overrun: false, actualMicro: 0, detail: `reserva já ${s.status}` };
      }
      if (!Number.isFinite(actualUsd) || actualUsd < 0) {
        return { ok: false, overrun: false, actualMicro: 0, detail: 'custo real inválido (negativo ou não numérico): recusado' };
      }
      const actualMicro = usdToMicro(actualUsd);
      const overrun = actualMicro > s.reservedMicro;
      await io.append({
        seq: (await io.readAll()).length + 1,
        at: at.toISOString(),
        monthKey: s.monthKey,
        type: 'commit',
        reservationId,
        actualMicro,
        overrun,
        generationId,
      });
      return {
        ok: true,
        overrun,
        actualMicro,
        detail: overrun ? 'custo real acima da reserva: registrado e sinalizado' : 'conciliado',
      };
    });
  }

  // Libera só reserva que nunca teve resultado incerto (rejeição com status sem cobrança).
  async release(reservationId: string, reason: string, at: Date): Promise<CommitResult> {
    return this.store.withLock(async (io) => {
      const s = (await this.states(io)).get(reservationId);
      if (!s) return { ok: false, overrun: false, actualMicro: 0, detail: 'reserva inexistente' };
      if (s.status !== 'open') {
        return { ok: false, overrun: false, actualMicro: 0, detail: `reserva ${s.status}: só conciliação libera` };
      }
      await io.append({
        seq: (await io.readAll()).length + 1,
        at: at.toISOString(),
        monthKey: s.monthKey,
        type: 'release',
        reservationId,
        reason,
      });
      return { ok: true, overrun: false, actualMicro: 0, detail: 'liberada' };
    });
  }

  // Liberação de reserva pendente, só com evidência de não cobrança (ex.: consulta de geração).
  async releaseConciliated(reservationId: string, evidence: string, at: Date): Promise<CommitResult> {
    return this.store.withLock(async (io) => {
      if (evidence.trim().length === 0) {
        return { ok: false, overrun: false, actualMicro: 0, detail: 'evidência vazia: liberação recusada' };
      }
      const s = (await this.states(io)).get(reservationId);
      if (!s) return { ok: false, overrun: false, actualMicro: 0, detail: 'reserva inexistente' };
      if (s.status !== 'pending') return { ok: false, overrun: false, actualMicro: 0, detail: `reserva ${s.status}: não está pendente` };
      await io.append({
        seq: (await io.readAll()).length + 1,
        at: at.toISOString(),
        monthKey: s.monthKey,
        type: 'release',
        reservationId,
        reason: 'conciliada sem cobrança',
        evidence,
      });
      return { ok: true, overrun: false, actualMicro: 0, detail: 'liberada após conciliação' };
    });
  }

  // Estado da parada (global e por rota), lido a cada chamada.
  async killState(): Promise<KillState> {
    return this.store.readKill();
  }

  // Liga ou desliga a parada. Escopo 'global' ou 'route:<nome>'.
  async setKill(scope: 'global' | `route:${string}`, active: boolean, reason: string, at: Date): Promise<void> {
    await this.store.setKill(scope, active, reason, at);
  }

  // Compra de crédito no OpenRouter: custo registrado à parte e fora do teto (DP-11/P3).
  async recordRefillFee(amountUsd: number, at: Date): Promise<void> {
    await this.store.withLock(async (io) => {
      await io.append({
        seq: (await io.readAll()).length + 1,
        at: at.toISOString(),
        monthKey: monthKey(at),
        type: 'refill_fee',
        reservationId: `fee-${at.toISOString()}`,
        amountMicro: usdToMicro(amountUsd),
      });
    });
  }
}

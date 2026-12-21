// Saúde da Fábrica autônoma (L-11): a MESMA regra para o vigia de dentro do processo (linha `ALERTA fábrica` no log do worker) e para a rota
// pública GET /api/status/fabrica (sonda externa do OpenBot). A fonte é a trilha editorial (`editorial_audit`, somente-acréscimo):
//   - `factory.autopilot.run`  ao fim de cada rodada que rodou (contagens em formato fixo, ver `runDetail`);
//   - `factory.autopilot.skip` quando a rodada NÃO rodou por pausa, flag do portal, configuração ausente ou falha (só o código do motivo).
// Nada de texto de matéria, fonte, URL, erro ou segredo entra nesses registros nem sai daqui; o orçamento sai só como porcentagem do teto.

export const RUN_ACTION = 'factory.autopilot.run';
export const SKIP_ACTION = 'factory.autopilot.skip';
/** Matéria NOVA posta no ar pela Fábrica (gravado pelo autopilot; o acervo retroativo não conta: ele roda à parte e esconderia a Fábrica parada). */
export const PUBLISHED_ACTION = 'factory.autopilot.published';
/** Matéria aprovada na rodada, gravado antes de publicar: se o processo cair no meio, a rodada seguinte sabe que ela é da Fábrica e tenta de novo. */
export const APPROVED_ACTION = 'factory.autopilot.approved';

/** Sem rodada boa há mais que isto = `atrasada` (intervalo padrão de 2 h: duas rodadas perdidas e folga de 1 h). */
export const FACTORY_STALE_AFTER_MS = 5 * 3_600_000;
/** Rodadas seguidas em que TODA matéria redigida foi bloqueada (nenhuma aprovada) até alertar. */
export const BLOCKED_STREAK_ALERT = 3;
/** Fração do teto único (modelops + OpenBot) a partir da qual alerta; 1 = esgotado. Mesmo 80% do teto suave da política. */
export const BUDGET_ALERT_FRACTION = 0.8;

export type SkipReason = 'pausada' | 'portal_desligado' | 'nao_configurada' | 'falha';

export interface RunCounts {
  articles: number;
  approved: number;
  published: number;
  blocked: number;
  halted: boolean;
  /** Matérias barradas na triagem, antes da redação (fora das editorias, irrelevantes, fonte secundária sem âncora): filtro, não falha. */
  filtered?: number;
  /** Rodada que rodou mas não redigiu nada novo por motivo de operação (`daily_cap`, `no_provider`...). */
  reason?: string;
}

/** Detalhe da rodada no registro: prefixo de formato fixo (lido por `parseRun`) e o resumo legível de antes. */
export function runDetail(c: RunCounts, haltedBy: string | null): string {
  const reason = c.reason && /^[a-z_]{1,40}$/.test(c.reason) ? ` motivo=${c.reason}` : '';
  const filtered = c.filtered ? ` filtradas=${c.filtered}` : '';
  return `rodada artigos=${c.articles} aprovadas=${c.approved} publicadas=${c.published} bloqueadas=${c.blocked} parada=${c.halted ? 'sim' : 'nao'}${reason}${filtered}; `
    + `${c.articles} matéria(s); publicadas: ${c.published}; parada: ${haltedBy ?? 'não'}`;
}

const RUN_RE = /^rodada artigos=(\d+) aprovadas=(\d+) publicadas=(\d+) bloqueadas=(\d+) parada=(sim|nao)(?: motivo=([a-z_]+))?(?: filtradas=(\d+))?;/;

/** Contagens de um registro de rodada; registro antigo (sem o prefixo) = null (conta como rodada, mas neutra na sequência de bloqueios). */
export function parseRun(detail: string | undefined): RunCounts | null {
  const m = RUN_RE.exec(detail ?? '');
  if (!m) return null;
  return { articles: Number(m[1]), approved: Number(m[2]), published: Number(m[3]), blocked: Number(m[4]), halted: m[5] === 'sim', ...(m[6] ? { reason: m[6] } : {}), ...(m[7] ? { filtered: Number(m[7]) } : {}) };
}

export const skipDetail = (reason: SkipReason): string => `pulo motivo=${reason}`;
const SKIP_RE = /^pulo motivo=(pausada|portal_desligado|nao_configurada|falha)$/;
export const parseSkip = (detail: string | undefined): SkipReason | null => (SKIP_RE.exec(detail ?? '')?.[1] as SkipReason | undefined) ?? null;

export interface FactoryEvent { action: string; at: string; detail?: string }

export interface BudgetUse { usedMicro: number; capMicro: number }

export type FactoryState = 'ok' | 'pausada' | 'alerta' | 'atrasada' | 'nunca';

export interface FactoryHealth {
  estado: FactoryState;
  /** Códigos fixos (nunca texto livre): atrasada, nunca, pausada, portal_desligado, nao_configurada, falha, tudo_bloqueado, rodada_interrompida, orcamento_alerta, orcamento_esgotado, sem_modelo. */
  motivos: string[];
  ultimaRodadaEm: string | null;
  /** Última rodada concluída sem interrupção do pipeline (é o relógio do `atrasada`). */
  ultimaRodadaOkEm: string | null;
  rodadasSeguidasTodasBloqueadas: number;
  /** Última matéria posta no ar pela Fábrica: prova de vida que não depende do fim da rodada (uma rodada leva mais de 1 h). */
  ultimaPublicacaoEm: string | null;
  /** Teto ÚNICO (L-13): % usado (modelops + OpenBot) e situação; null se o orçamento não pôde ser lido. */
  orcamento: { usadoPct: number; situacao: 'ok' | 'alerta' | 'esgotado' } | null;
}

/** Regra única. `events` em qualquer ordem; só ações da Fábrica contam. */
/**
 * Prazo do `atrasada` configurável no web (LN_FACTORY_STALE_AFTER_MIN, 30 a 1440 min). Incidente de 10/12/2026: com rodada a cada 30 min,
 * as 5 h do padrão deixaram o worker parado sem alarme a manhã inteira. Em produção, use umas duas rodadas perdidas (ex.: 150).
 */
export function staleAfterFromEnv(env: Record<string, string | undefined>): number {
  const n = Number(env.LN_FACTORY_STALE_AFTER_MIN ?? '');
  return (env.LN_FACTORY_STALE_AFTER_MIN ?? '').trim() !== '' && Number.isFinite(n) && n >= 30 && n <= 1440 ? n * 60_000 : FACTORY_STALE_AFTER_MS;
}

export function factoryHealth(events: readonly FactoryEvent[], now: Date, budget: BudgetUse | null, staleAfterMs: number = FACTORY_STALE_AFTER_MS): FactoryHealth {
  const evs = events.filter((e) => e.action === RUN_ACTION || e.action === SKIP_ACTION).map((e) => ({ ...e, t: Date.parse(e.at) })).filter((e) => Number.isFinite(e.t)).sort((a, b) => b.t - a.t);
  const runs = evs.filter((e) => e.action === RUN_ACTION);
  const lastRun = runs[0];
  const lastOk = runs.find((e) => !parseRun(e.detail)?.halted);
  const pubs = events.filter((e) => e.action === PUBLISHED_ACTION).map((e) => Date.parse(e.at)).filter((t) => Number.isFinite(t) && t <= now.getTime());
  const lastPub = pubs.length ? Math.max(...pubs) : null;
  let streak = 0;
  for (const r of runs) {
    if (lastPub !== null && lastPub >= r.t) break; // publicou depois desta rodada: a sequência de bloqueios acabou
    const c = parseRun(r.detail);
    if (c?.halted) continue; // interrompida (verba, provedor): as matérias não foram julgadas, então não prova nem desmente bloqueio
    // só contam as matérias que chegaram à redação: as barradas na triagem são o filtro funcionando, não falha
    const drafted = c ? c.articles - (c.filtered ?? 0) : 0;
    if (!c || drafted <= 0) continue; // rodada sem matéria redigida (ou registro antigo): neutra
    if (c.approved === 0 && c.published === 0 && c.blocked - (c.filtered ?? 0) === drafted) streak += 1;
    else break;
  }
  const motivos: string[] = [];
  let orcamento: FactoryHealth['orcamento'] = null;
  if (budget && budget.capMicro > 0) {
    const frac = budget.usedMicro / budget.capMicro;
    const situacao = frac >= 1 ? 'esgotado' : frac >= BUDGET_ALERT_FRACTION ? 'alerta' : 'ok';
    orcamento = { usadoPct: Math.round(frac * 1000) / 10, situacao };
    if (situacao === 'esgotado') motivos.push('orcamento_esgotado');
    else if (situacao === 'alerta') motivos.push('orcamento_alerta');
  }
  if (streak >= BLOCKED_STREAK_ALERT) motivos.push('tudo_bloqueado');
  const lastCounts = parseRun(lastRun?.detail);
  if (lastCounts?.halted) motivos.push('rodada_interrompida');
  if (lastCounts?.reason === 'no_provider' || lastCounts?.reason === 'bad_model_config' || lastCounts?.reason === 'no_independent_provider') motivos.push('sem_modelo');
  // um pulo mais novo que a última rodada diz por que a Fábrica parou de rodar
  const skip = evs[0]?.action === SKIP_ACTION ? parseSkip(evs[0].detail) : null;
  if (skip && skip !== 'pausada') motivos.push(skip);

  const base = {
    ultimaRodadaEm: lastRun ? new Date(lastRun.t).toISOString() : null,
    ultimaRodadaOkEm: lastOk ? new Date(lastOk.t).toISOString() : null,
    rodadasSeguidasTodasBloqueadas: streak,
    ultimaPublicacaoEm: lastPub === null ? null : new Date(lastPub).toISOString(),
    orcamento,
  };
  if (skip === 'pausada') return { estado: 'pausada', motivos: ['pausada', ...motivos], ...base };
  // sinal de vida = o mais novo entre a última rodada boa e a última matéria no ar
  const vida = Math.max(lastOk?.t ?? -Infinity, lastPub ?? -Infinity);
  if (!lastRun && lastPub === null) return { estado: 'nunca', motivos: ['nunca', ...motivos], ...base };
  if (now.getTime() - vida > staleAfterMs) return { estado: 'atrasada', motivos: ['atrasada', ...motivos], ...base };
  return { estado: motivos.length ? 'alerta' : 'ok', motivos, ...base };
}

/**
 * Código HTTP da rota pública: 200 ok/pausada (pausa é ato do operador) e 424 em todo o resto (alerta, atrasada, nunca, indisponível).
 * Até 21/12/2026 atrasada/nunca/indisponível davam 503, mas a borda da Vertra troca o corpo de 502-504 pela página "app fora do ar":
 * quem abria a rota via só "502" e não o estado. O estado e os motivos estão sempre no corpo JSON.
 */
export const httpStatusOf = (estado: FactoryState | 'indisponivel'): number => (estado === 'ok' || estado === 'pausada' ? 200 : 424);

// GET /api/status/fabrica: rota PÚBLICA para o vigia externo (OpenBot), L-11. Responde só a saúde da Fábrica autônoma:
//   { estado, motivos, ultimaRodadaEm, ultimaRodadaOkEm, rodadasSeguidasTodasBloqueadas, ultimaPublicacaoEm, orcamento: { usadoPct, situacao } | null }
// 200 em 'ok' e 'pausada' (pausa é ato do operador); 424 em 'alerta', 'atrasada', 'nunca' e 'indisponivel' (a borda da hospedagem troca o
// corpo de 502-504 pela página "fora do ar", então nada aqui usa 5xx; até 21/12/2026 os três últimos davam 503). Sem texto de matéria, fonte, URL, erro, host, flag, valor em dólar ou segredo: só códigos, horários, contagens e a
// porcentagem do teto ÚNICO (modelops + OpenBot, L-13). A regra é a de @ln/workers/factory-health (a mesma do vigia dentro do worker).
// Leitura guardada em memória por pouco tempo (também a falha), no máximo UMA em curso por processo, com prazo no próprio banco.
import { sql } from 'drizzle-orm';
import { errLine } from '@ln/db/safe-log';
import { monthKey, readMonthSpend, type SqlDatabase } from '@ln/modelops';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import { factoryHealth, httpStatusOf, staleAfterFromEnv, PUBLISHED_ACTION, RUN_ACTION, SKIP_ACTION, type BudgetUse, type FactoryEvent, type FactoryHealth } from '@ln/workers/factory-health';
import type { Db } from '@ln/auth';
import type { Deps } from './deps';
import { budgetConfig } from './orcamento';

export const CACHE_MS = 60_000;
export const CACHE_FALHA_MS = 10_000;
export const PRAZO_DA_CONSULTA_MS = 2_000;
/** Registros lidos: cobrem com folga a sequência de bloqueios e a última rodada boa (uma rodada a cada 2 h). */
export const LIMITE_DE_REGISTROS = 60;

interface Lido { eventos: FactoryEvent[]; orcamento: BudgetUse | null }
type Guardado = { db: Db; ate: number; valor: Promise<Lido> };
let guardado: Guardado | null = null;
let emCurso: { db: Db; consulta: Promise<Lido> } | null = null;
export function limparCacheDaFabricaParaTeste(): void {
  guardado = null;
  emCurso = null;
}

/** Gasto do mês sem a trava do orçamento (não disputa com quem reserva), com prazo no banco. Falha = null (a rota não inventa número). */
async function lerOrcamento(db: Db, agora: Date): Promise<BudgetUse | null> {
  try {
    const capMicro = budgetConfig(agora).capMicro;
    const s = await (db as unknown as SqlDatabase).transaction(async (tx) => {
      await tx.execute(sql`select set_config('statement_timeout', ${`${PRAZO_DA_CONSULTA_MS}ms`}, true)`);
      return readMonthSpend(tx, monthKey(agora));
    });
    return { usedMicro: s.totalMicro, capMicro };
  } catch (e) {
    console.error(errLine('[status] leitura do orçamento da fábrica falhou', e));
    return null;
  }
}

async function ler(db: Db, agora: Date): Promise<Lido> {
  const store = new PgEditorialStore(db);
  const rodadas = await store.recentSystemAudit([RUN_ACTION, SKIP_ACTION], LIMITE_DE_REGISTROS, PRAZO_DA_CONSULTA_MS);
  // à parte: publicações são muitas e tomariam o lugar das rodadas no limite; só a mais nova importa
  const publicacao = await store.recentSystemAudit([PUBLISHED_ACTION], 1, PRAZO_DA_CONSULTA_MS);
  const eventos = [...rodadas, ...publicacao];
  return { eventos, orcamento: await lerOrcamento(db, agora) };
}

function consultar(db: Db, agora: Date): Promise<Lido> {
  if (emCurso?.db === db) return emCurso.consulta;
  const atual = { db, consulta: ler(db, agora) };
  emCurso = atual;
  const soltar = () => { if (emCurso === atual) emCurso = null; };
  atual.consulta.then(soltar, soltar);
  return atual.consulta;
}

function comPrazo<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, recusa) => { t = setTimeout(() => recusa(new Error('prazo da consulta')), PRAZO_DA_CONSULTA_MS * 2); });
  return Promise.race([p, prazo]).finally(() => clearTimeout(t));
}

type Corpo = FactoryHealth | { estado: 'indisponivel'; motivos: []; ultimaRodadaEm: null; ultimaRodadaOkEm: null; rodadasSeguidasTodasBloqueadas: null; ultimaPublicacaoEm: null; orcamento: null };
const INDISPONIVEL: Corpo = { estado: 'indisponivel', motivos: [], ultimaRodadaEm: null, ultimaRodadaOkEm: null, rodadasSeguidasTodasBloqueadas: null, ultimaPublicacaoEm: null, orcamento: null };
const responder = (corpo: Corpo) => Response.json(corpo, { status: httpStatusOf(corpo.estado), headers: { 'cache-control': 'no-store' } });

export async function statusDaFabrica(deps: Deps | null): Promise<Response> {
  if (!deps) return responder(INDISPONIVEL);
  const agora = deps.now();
  const t = agora.getTime();
  if (!guardado || guardado.db !== deps.db || t >= guardado.ate) {
    const novo: Guardado = { db: deps.db, ate: t + CACHE_MS, valor: comPrazo(consultar(deps.db, agora)) };
    novo.valor.catch((e: unknown) => { novo.ate = t + CACHE_FALHA_MS; console.error(errLine('[status] leitura da fábrica falhou', e)); });
    guardado = novo;
  }
  try {
    const l = await guardado.valor;
    return responder(factoryHealth(l.eventos, agora, l.orcamento, staleAfterFromEnv(process.env)));
  } catch {
    return responder(INDISPONIVEL);
  }
}

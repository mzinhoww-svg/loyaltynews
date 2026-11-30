// GET /api/status/workers: rota PÚBLICA para o vigia externo (missão 48 h; Security, parecer 137). Responde só
// { estado, motivo, ultimoBatimentoEm, falhasDefinitivas }: sem nome de fila, id, erro, host ou flag. 200 em 'ok'; 424 em 'alerta' (a borda
// da hospedagem troca o corpo de 502, 503 e 504, e o motivo se perderia); 503 em 'parado' e 'indisponivel'. 'ok' prova processo no ar e fila
// com worker, não que trabalho entra e sai. A leitura do Redis é guardada por pouco tempo (também a falha), há no máximo UMA em curso e no
// máximo UMA conexão por processo, para a rota pública não virar carga.
import { errLine } from '@ln/db/safe-log';
import { CHAVE_DO_BATIMENTO, estadoDosWorkers, type EstadoDosWorkers } from '@ln/workers/batimento';
import { isQueueEnabled, QUEUE_NAMES } from '@ln/workers/queues';

export const CACHE_MS = 10_000;
export const PRAZO_MS = 2_000;

export type LeitorDoBatimento = () => Promise<string | null>;

interface Cliente {
  get(chave: string): Promise<string | null>;
  disconnect(): void;
}

function comPrazo<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, recusa) => { t = setTimeout(() => recusa(new Error('prazo do Redis')), PRAZO_MS); });
  return Promise.race([p, prazo]).finally(() => clearTimeout(t));
}

/**
 * Uma conexão por processo, própria desta rota (não é a do ad server: aqui há prazo por comando e a conexão é FECHADA quando não responde,
 * o que não pode acontecer com a de contagem). Qualquer falha ou prazo fecha a conexão; a leitura seguinte abre outra (parecer 137, C1 e C2).
 */
function leitorDeUmaConexao(env: Record<string, string | undefined>, url: string): LeitorDoBatimento {
  let atual: { cliente: Cliente; pronta: Promise<unknown> } | null = null;
  const abrir = async () => {
    const { default: IORedis } = await import('ioredis');
    const { redisTlsOptions } = await import('@ln/workers/redis-tls');
    const r = new IORedis(url, { lazyConnect: true, maxRetriesPerRequest: 0, enableOfflineQueue: false, connectTimeout: 1500, commandTimeout: 1500, ...redisTlsOptions(env) });
    r.on('error', () => undefined); // sem ouvinte o erro (com o objeto do TLS) iria inteiro ao log; a leitura já falha pela promessa
    const pronta = r.connect();
    pronta.catch(() => undefined);
    return { cliente: r as unknown as Cliente, pronta };
  };
  return async () => {
    const usada = atual ?? (atual = await abrir());
    try {
      return await comPrazo(usada.pronta.then(() => usada.cliente.get(CHAVE_DO_BATIMENTO)));
    } catch (e) {
      if (atual === usada) atual = null;
      usada.cliente.disconnect();
      throw e;
    }
  };
}

let doProcesso: { url: string; leitor: LeitorDoBatimento } | null = null;

/** O leitor do processo para a URL de ambiente; sem REDIS_URL, sem leitor. */
export function leitorDoRedis(env: Record<string, string | undefined>): LeitorDoBatimento | null {
  const url = env.REDIS_URL;
  if (!url) return null;
  if (doProcesso?.url !== url) doProcesso = { url, leitor: leitorDeUmaConexao(env, url) };
  return doProcesso.leitor;
}

type Lido = { ok: true; valor: string | null } | { ok: false };
let guardado: { ate: number; lido: Promise<Lido> } | null = null;
let emCurso: { leitor: LeitorDoBatimento; leitura: Promise<string | null> } | null = null;
export function limparCacheDosWorkersParaTeste(): void {
  guardado = null;
  emCurso = null;
  doProcesso = null;
}

/** A leitura em curso, se houver; senão abre uma e a solta só quando ela de fato terminar (o prazo da resposta não conta). */
function ler(leitor: LeitorDoBatimento): Promise<string | null> {
  if (emCurso?.leitor === leitor) return emCurso.leitura;
  const atual = { leitor, leitura: leitor() };
  emCurso = atual;
  const soltar = () => { if (emCurso === atual) emCurso = null; };
  atual.leitura.then(soltar, soltar);
  return atual.leitura;
}

type Corpo = EstadoDosWorkers | { estado: 'indisponivel'; motivo: null; ultimoBatimentoEm: null; falhasDefinitivas: null };
const CODIGO: Record<Corpo['estado'], number> = { ok: 200, alerta: 424, parado: 503, indisponivel: 503 };
const responder = (corpo: Corpo) => Response.json(corpo, { status: CODIGO[corpo.estado], headers: { 'cache-control': 'no-store' } });
const INDISPONIVEL: Corpo = { estado: 'indisponivel', motivo: null, ultimoBatimentoEm: null, falhasDefinitivas: null };

export async function statusDosWorkers(leitor: LeitorDoBatimento | null, agora: Date = new Date()): Promise<Response> {
  if (!leitor) return responder(INDISPONIVEL);
  const t = agora.getTime();
  if (!guardado || t >= guardado.ate) {
    const lido = comPrazo(ler(leitor)).then(
      (valor): Lido => ({ ok: true, valor }),
      (e: unknown): Lido => { console.error(errLine('[status] leitura do batimento falhou', e)); return { ok: false }; },
    );
    guardado = { ate: t + CACHE_MS, lido };
  }
  const r = await guardado.lido;
  return responder(r.ok ? estadoDosWorkers(r.valor, agora, QUEUE_NAMES.filter(isQueueEnabled)) : INDISPONIVEL);
}

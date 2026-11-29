// GET /api/status/workers: rota PÚBLICA para o vigia externo (missão 48 h; a exposição pública depende de parecer da Security). Responde só
// { estado, motivo, ultimoBatimentoEm, falhasDefinitivas }: sem nome de fila, id, erro, host ou flag. 200 em 'ok'; 424 em 'alerta' (a borda
// da hospedagem troca o corpo de 502, 503 e 504, e o motivo se perderia); 503 em 'parado' e 'indisponivel'. A leitura do Redis é guardada por
// pouco tempo (também a falha) e há no máximo UMA em curso por processo, para a rota pública não virar carga.
import { errLine } from '@ln/db/safe-log';
import { CHAVE_DO_BATIMENTO, estadoDosWorkers, type EstadoDosWorkers } from '@ln/workers/batimento';
import { isQueueEnabled, QUEUE_NAMES } from '@ln/workers/queues';

export const CACHE_MS = 10_000;
export const PRAZO_MS = 2_000;

export type LeitorDoBatimento = () => Promise<string | null>;

/** Lê a chave no Redis da URL de ambiente; sem REDIS_URL, sem leitor. */
export function leitorDoRedis(env: Record<string, string | undefined>): LeitorDoBatimento | null {
  const url = env.REDIS_URL;
  if (!url) return null;
  return async () => {
    const { default: IORedis } = await import('ioredis');
    const { redisTlsOptions } = await import('@ln/workers/redis-tls');
    const r = new IORedis(url, { lazyConnect: true, maxRetriesPerRequest: 0, connectTimeout: 1500, ...redisTlsOptions(env) });
    r.on('error', () => undefined); // sem ouvinte o erro (com o objeto do TLS) iria inteiro ao log; a leitura já falha pela promessa
    try {
      await r.connect();
      return await r.get(CHAVE_DO_BATIMENTO);
    } finally {
      r.disconnect();
    }
  };
}

type Lido = { ok: true; valor: string | null } | { ok: false };
let guardado: { ate: number; lido: Promise<Lido> } | null = null;
export function limparCacheDosWorkersParaTeste(): void {
  guardado = null;
}

function comPrazo<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, recusa) => { t = setTimeout(() => recusa(new Error('prazo do Redis')), PRAZO_MS); });
  return Promise.race([p, prazo]).finally(() => clearTimeout(t));
}

type Corpo = EstadoDosWorkers | { estado: 'indisponivel'; motivo: null; ultimoBatimentoEm: null; falhasDefinitivas: null };
const CODIGO: Record<Corpo['estado'], number> = { ok: 200, alerta: 424, parado: 503, indisponivel: 503 };
const responder = (corpo: Corpo) => Response.json(corpo, { status: CODIGO[corpo.estado], headers: { 'cache-control': 'no-store' } });
const INDISPONIVEL: Corpo = { estado: 'indisponivel', motivo: null, ultimoBatimentoEm: null, falhasDefinitivas: null };

export async function statusDosWorkers(leitor: LeitorDoBatimento | null, agora: Date = new Date()): Promise<Response> {
  if (!leitor) return responder(INDISPONIVEL);
  const t = agora.getTime();
  if (!guardado || t >= guardado.ate) {
    const lido = comPrazo(leitor()).then(
      (valor): Lido => ({ ok: true, valor }),
      (e: unknown): Lido => { console.error(errLine('[status] leitura do batimento falhou', e)); return { ok: false }; },
    );
    guardado = { ate: t + CACHE_MS, lido };
  }
  const r = await guardado.lido;
  return responder(r.ok ? estadoDosWorkers(r.valor, agora, QUEUE_NAMES.filter(isQueueEnabled)) : INDISPONIVEL);
}

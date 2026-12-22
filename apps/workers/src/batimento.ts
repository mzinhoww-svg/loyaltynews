// Batimento dos workers: saúde verificável, com alerta (missão 48 h, PM fcaa5c0c). A cada intervalo o processo grava no Redis a hora, as
// filas que têm worker rodando e, por fila ligada, quantos jobs estão em `failed` (falha definitiva: tentativas gastas; `removeOnFail`
// desligado) e quando foi o mais recente. SÓ LÊ as filas: apagar um job retido faria o reconciliador reenfileirar o item. Nada de payload,
// id ou texto de erro (pode levar consulta e parâmetros). Quem julga o estado é `estadoDosWorkers`, a mesma regra para a rota pública.
export const CHAVE_DO_BATIMENTO = 'ln:workers:batimento';
export const INTERVALO_MS = 15_000;
/** Batimento mais velho que isto = parado (quatro batidas perdidas). */
export const VALIDADE_MS = 60_000;
/** Falha definitiva mais nova que isto deixa o estado em alerta; mais antiga continua contada, sem alerta. */
export const JANELA_DO_ALERTA_MS = 24 * 3_600_000;
/**
 * Queda em laço (ensaio de 22/12/2026): cada subida grava um batimento novo e a espera máxima do supervisor é igual à validade, então um
 * worker que cai sem parar aparecia "ok" 92% do tempo. Com este tanto de religadas dentro da janela o estado vira alerta.
 */
export const RELIGADAS_PARA_ALERTA = 3;
export const JANELA_DAS_QUEDAS_MS = 20 * 60_000;
/** A chave dura mais que a validade para a rota ainda dizer QUANDO parou. */
const GUARDA_S = 7 * 86_400;
const PRAZO_DA_LEITURA_MS = 3_000;

export interface FalhasDaFila {
  /** Jobs retidos em `failed`. */
  total: number;
  /** Hora (ms) do mais recente; nulo quando não há. */
  ultimaEm: number | null;
}

export interface Batimento {
  em: string;
  desde: string;
  /** Filas com worker rodando neste processo. */
  filas: string[];
  /** Nulo = a contagem daquela fila não pôde ser lida nesta batida. */
  falhas: Record<string, FalhasDaFila | null>;
  /** Horas (ms) das religadas recentes pelo supervisor; ausente em batimento de versão anterior. */
  religadas?: number[];
}

export function religadasDoAmbiente(valor: string | undefined): number[] {
  return (valor ?? '').split(',').map(Number).filter((t) => Number.isInteger(t) && t > 0);
}

export interface RedisDoBatimento {
  set(chave: string, valor: string, modo: 'EX', segundos: number): Promise<unknown>;
}

export interface BatimentoOpcoes {
  redis: RedisDoBatimento;
  /** Filas com worker rodando AGORA. */
  filas: () => readonly string[];
  /** Filas ligadas (as que têm de ter worker). */
  ligadas: readonly string[];
  falhasDe: (fila: string) => Promise<FalhasDaFila>;
  /** Horas (ms) das religadas recentes, recebidas do supervisor. */
  religadas?: readonly number[];
  intervalMs?: number;
  now?: () => Date;
  log?: (linha: string) => void;
  alerta?: (linha: string) => void;
  onError?: (e: unknown) => void;
}

function comPrazo<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, recusa) => { t = setTimeout(() => recusa(new Error('prazo da leitura da fila')), ms); });
  return Promise.race([p, prazo]).finally(() => clearTimeout(t));
}

export function startBatimento(o: BatimentoOpcoes) {
  const agora = o.now ?? (() => new Date());
  const log = o.log ?? ((l: string) => console.log(l));
  const alerta = o.alerta ?? ((l: string) => console.error(l));
  const desde = agora().toISOString();
  const vistas = new Map<string, number>();
  let semWorker = '';
  let correndo = false;
  let parado = false;

  const tick = async (): Promise<void> => {
    if (correndo || parado) return;
    correndo = true;
    try {
      const falhas: Batimento['falhas'] = {};
      await Promise.all(o.ligadas.map(async (fila) => {
        try {
          falhas[fila] = await comPrazo(o.falhasDe(fila), PRAZO_DA_LEITURA_MS);
        } catch (e) {
          falhas[fila] = null;
          o.onError?.(e);
        }
      }));
      for (const [fila, f] of Object.entries(falhas)) {
        if (!f) continue;
        const antes = vistas.get(fila);
        const recente = f.ultimaEm !== null && agora().getTime() - f.ultimaEm < JANELA_DO_ALERTA_MS;
        // na subida só avisa do que é recente; depois, de todo aumento
        if (f.total > (antes ?? 0) && (antes !== undefined || recente)) alerta(`[workers][ALERTA] fila ${fila}: ${f.total} job(s) em falha definitiva (tentativas esgotadas)`);
        else if (antes && f.total === 0) log(`[workers] fila ${fila}: nenhuma falha definitiva retida`);
        vistas.set(fila, f.total);
      }
      const filas = [...o.filas()].sort();
      const faltam = o.ligadas.filter((f) => !filas.includes(f)).join(', ');
      if (faltam && faltam !== semWorker) alerta(`[workers][ALERTA] fila(s) ligada(s) sem worker rodando: ${faltam}`);
      else if (!faltam && semWorker) log('[workers] todas as filas ligadas voltaram a ter worker');
      semWorker = faltam;
      const b: Batimento = { em: agora().toISOString(), desde, filas, falhas, religadas: [...(o.religadas ?? [])] };
      if (!parado) await comPrazo(o.redis.set(CHAVE_DO_BATIMENTO, JSON.stringify(b), 'EX', GUARDA_S), PRAZO_DA_LEITURA_MS);
    } catch (e) {
      o.onError?.(e);
    } finally {
      correndo = false;
    }
  };

  const timer = setInterval(() => void tick(), o.intervalMs ?? INTERVALO_MS);
  timer.unref?.();
  void tick();
  return { tick, stop: () => { parado = true; clearInterval(timer); } };
}

export type Estado = 'ok' | 'alerta' | 'parado';
export type Motivo = 'sem_batimento' | 'batimento_antigo' | 'fila_sem_worker' | 'falha_definitiva' | 'contagem_indisponivel' | 'reinicios_seguidos';

export interface EstadoDosWorkers {
  estado: Estado;
  motivo: Motivo | null;
  ultimoBatimentoEm: string | null;
  /** Soma dos jobs retidos em `failed` (inclui os antigos); nulo = desconhecida. */
  falhasDefinitivas: number | null;
}

const parado = (motivo: Motivo, em: string | null = null): EstadoDosWorkers => ({ estado: 'parado', motivo, ultimoBatimentoEm: em, falhasDefinitivas: null });

/** O estado a partir do que está gravado. Qualquer coisa ilegível é "sem batimento": na dúvida, não está ok. */
export function estadoDosWorkers(gravado: string | null, agora: Date, ligadas: readonly string[]): EstadoDosWorkers {
  let b: Batimento;
  try {
    b = JSON.parse(gravado ?? '') as Batimento;
    if (!Number.isFinite(Date.parse(b.em)) || !Array.isArray(b.filas) || typeof b.falhas !== 'object' || b.falhas === null) return parado('sem_batimento');
  } catch {
    return parado('sem_batimento');
  }
  const em = new Date(Date.parse(b.em)).toISOString();
  if (agora.getTime() - Date.parse(b.em) > VALIDADE_MS) return parado('batimento_antigo', em);
  const contagens = ligadas.map((f) => b.falhas[f]);
  const desconhecida = contagens.some((f) => !f || !Number.isInteger(f.total));
  const total = desconhecida ? null : contagens.reduce((n, f) => n + f!.total, 0);
  const alerta = (motivo: Motivo): EstadoDosWorkers => ({ estado: 'alerta', motivo, ultimoBatimentoEm: em, falhasDefinitivas: total });
  const quedas = Array.isArray(b.religadas) ? b.religadas.filter((t) => agora.getTime() - t < JANELA_DAS_QUEDAS_MS).length : 0;
  if (quedas >= RELIGADAS_PARA_ALERTA) return alerta('reinicios_seguidos');
  if (ligadas.some((f) => !b.filas.includes(f))) return alerta('fila_sem_worker');
  if (contagens.some((f) => !!f && f.total > 0 && (f.ultimaEm === null || agora.getTime() - f.ultimaEm < JANELA_DO_ALERTA_MS))) return alerta('falha_definitiva');
  if (desconhecida) return alerta('contagem_indisponivel');
  return { estado: 'ok', motivo: null, ultimoBatimentoEm: em, falhasDefinitivas: total };
}

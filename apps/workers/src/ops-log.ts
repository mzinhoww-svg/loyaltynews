// L-11 (logs): a Vertra não exporta logs e a tela guarda só as últimas linhas. As linhas OPERACIONAIS que importam (alerta da
// Fábrica, falha de publicação ou de rede social, erro, configuração inválida, saída fatal) também são gravadas no banco, na trilha
// editorial (`ops.log`), para sobreviver à rotação. O texto passa pelo mesmo saneamento da saída (PEM e credenciais de URL) e é
// cortado em 500 caracteres. Teto de linhas por dia (padrão 200) para um laço de erro não inundar o banco. Nada é bloqueante:
// falha ao gravar é ignorada (o log normal continua).
import { sanitizeOutput } from '@ln/db/safe-log';

export const OPS_LOG_ACTION = 'ops.log';
export const OPS_LOG_PATTERN = /ALERTA|PROBLEMA|falhou|falha|NÃO ligad|interrompid|\berro\b|\berror\b|failed|\[fatal\]/i;
export const OPS_LOG_MAX_CHARS = 500;
export const OPS_LOG_MAX_PER_DAY = 200;

export interface OpsLogSink { appendAudit(a: { at: string; userId: null; action: string; target: string; detail: string }): Promise<unknown> }
type Write = (chunk: unknown, ...rest: unknown[]) => boolean;
interface Writable { write: Write }

export interface OpsLogOptions { now?: () => Date; maxPerDay?: number; streams?: Writable[] }

/** Linhas do trecho escrito que devem ir ao banco (já saneadas e cortadas). Exportada para teste. */
export function opsLines(chunk: string): string[] {
  return chunk.split('\n').map((l) => l.trim()).filter((l) => l && OPS_LOG_PATTERN.test(l)).map((l) => sanitizeOutput(l).slice(0, OPS_LOG_MAX_CHARS));
}

/** Liga a cópia das linhas operacionais para o banco. Devolve a função que desliga. */
export function startOpsLog(sink: OpsLogSink, o: OpsLogOptions = {}): () => void {
  const now = o.now ?? (() => new Date());
  const max = o.maxPerDay ?? OPS_LOG_MAX_PER_DAY;
  const streams = o.streams ?? [process.stdout as unknown as Writable, process.stderr as unknown as Writable];
  let day = ''; let count = 0; let capped = false;
  const record = (detail: string) => {
    const at = now().toISOString();
    if (at.slice(0, 10) !== day) { day = at.slice(0, 10); count = 0; capped = false; }
    if (count >= max) {
      if (!capped) { capped = true; void sink.appendAudit({ at, userId: null, action: OPS_LOG_ACTION, target: 'worker', detail: `teto diário de ${max} linhas atingido; o restante do dia fica só no log da Vertra` }).catch(() => undefined); }
      return;
    }
    count++;
    void sink.appendAudit({ at, userId: null, action: OPS_LOG_ACTION, target: 'worker', detail }).catch(() => undefined);
  };
  const originals = streams.map((s) => s.write);
  streams.forEach((s, i) => {
    const original = originals[i]!;
    s.write = function (this: unknown, chunk: unknown, ...rest: unknown[]): boolean {
      try {
        const t = typeof chunk === 'string' ? chunk : chunk instanceof Uint8Array ? Buffer.from(chunk).toString('utf8') : '';
        if (t) for (const l of opsLines(t)) record(l);
      } catch { /* nunca atrapalha a saída */ }
      return original.call(s, chunk, ...rest);
    } as Write;
  });
  return () => streams.forEach((s, i) => { s.write = originals[i]!; });
}

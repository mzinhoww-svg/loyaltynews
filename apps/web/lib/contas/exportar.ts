// Arquivos montados no aparelho do leitor. Nada vai ao servidor.
import { diaIcs, diaSeguinteIcs, dobrarIcs, escIcs, utcIcs } from '../ics';

const celula = (v: string | number | null): string => {
  if (v === null) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  const s = /^[=+\-@]/.test(v) ? `'${v}` : v; // texto que a planilha leria como fórmula
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Planilha que o Excel em português abre direto. */
export const paraCsv = (linhas: (string | number | null)[][]): string => `\uFEFF${linhas.map((l) => l.map(celula).join(';')).join('\r\n')}\r\n`;

export interface EventoCalendario { data: string; titulo: string; nota: string }
/** Um evento de dia inteiro por data. `agora` em ISO. */
export const paraIcs = (eventos: EventoCalendario[], agora: string): string => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Loyalty News//Calculadoras//PT-BR',
  ...eventos.flatMap((e, i) => ['BEGIN:VEVENT', `UID:${diaIcs(e.data)}-${i}-${utcIcs(agora)}@loyaltynews`, `DTSTAMP:${utcIcs(agora)}`, `DTSTART;VALUE=DATE:${diaIcs(e.data)}`, `DTEND;VALUE=DATE:${diaSeguinteIcs(e.data)}`, `SUMMARY:${escIcs(e.titulo)}`, `DESCRIPTION:${escIcs(e.nota)}`, 'END:VEVENT']),
  'END:VCALENDAR', '',
].map(dobrarIcs).join('\r\n');

/** Só no navegador. */
export function baixar(nome: string, tipo: string, texto: string): void {
  const url = URL.createObjectURL(new Blob([texto], { type: `${tipo};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

// Partes de um arquivo de calendário (.ics), usadas na agenda e nas calculadoras.
export const escIcs = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
export const utcIcs = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
export const diaIcs = (d: string) => d.replace(/-/g, '');
/** Dia seguinte (DTEND de evento de dia inteiro é exclusivo). */
export const diaSeguinteIcs = (d: string) => {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return diaIcs(t.toISOString().slice(0, 10));
};
/** Linha com até 75 bytes; o resto continua na seguinte, com um espaço na frente (RFC 5545). */
export function dobrarIcs(linha: string): string {
  const partes: string[] = [];
  let atual = ''; let bytes = 0;
  for (const c of linha) {
    const n = new TextEncoder().encode(c).length;
    if (bytes + n > 75) { partes.push(atual); atual = ' '; bytes = 1; }
    atual += c; bytes += n;
  }
  return [...partes, atual].join('\r\n');
}

/** Hoje no fuso de São Paulo, em AAAA-MM-DD. */
export function hojeSP(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
}

/** Evento ainda não terminou (fim >= hoje): entra na lista de próximos; senão vai para o arquivo. */
export const eventoVigente = (fim: string, hoje: string): boolean => fim >= hoje;

/**
 * Data e hora no horário de Brasília (America/Sao_Paulo), no formato 31/12/2026, 14:05.
 * Recebe o ISO que vem da API (em UTC); valor vazio ou inválido volta como veio (ou '—'), sem inventar data.
 */
export function dataHoraBrasilia(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

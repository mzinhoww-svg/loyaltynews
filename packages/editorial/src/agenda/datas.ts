// Datas de evento escritas em português ("7 a 10 de janeiro de 2027", "28 de abril a 1 de maio de 2027",
// "16 de Março a 18 de Março de 2027", "8 de dezembro de 2026"). Saída em ISO (AAAA-MM-DD). Data que não fecha
// (31 de fevereiro, fim antes do início, mês desconhecido) devolve null: dado duvidoso não vira palpite.

const MESES: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const mesDe = (nome: string | undefined): number | null => (nome ? MESES[semAcento(nome)] ?? null : null);

function iso(ano: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return d.toISOString().slice(0, 10);
}

export interface Periodo { inicio: string; fim: string }

// "D[ de MÊS][ de ANO] a D de MÊS de ANO" ou "D de MÊS de ANO"
const INTERVALO = /(\d{1,2})(?:º)?(?:\s+de\s+([a-zà-ú]+))?(?:\s+de\s+(\d{4}))?\s+(?:a|até)\s+(\d{1,2})(?:º)?\s+de\s+([a-zà-ú]+)\s+de\s+(\d{4})/i;
const UNICO = /(\d{1,2})(?:º)?\s+de\s+([a-zà-ú]+)\s+de\s+(\d{4})/i;

export function parsePeriodoPt(texto: string): Periodo | null {
  const t = texto.replace(/\s+/g, ' ').trim();
  const m = INTERVALO.exec(t);
  if (m) {
    const anoFim = Number(m[6]);
    const mesFim = mesDe(m[5]);
    if (!mesFim) return null;
    const mesIni = m[2] ? mesDe(m[2]) : mesFim;
    if (!mesIni) return null;
    // sem ano no início: mesmo ano do fim, salvo virada (dezembro a janeiro)
    const anoIni = m[3] ? Number(m[3]) : mesIni > mesFim ? anoFim - 1 : anoFim;
    const inicio = iso(anoIni, mesIni, Number(m[1]));
    const fim = iso(anoFim, mesFim, Number(m[4]));
    if (!inicio || !fim || fim < inicio) return null;
    return { inicio, fim };
  }
  const u = UNICO.exec(t);
  if (u) {
    const mes = mesDe(u[2]);
    const dia = mes ? iso(Number(u[3]), mes, Number(u[1])) : null;
    return dia ? { inicio: dia, fim: dia } : null;
  }
  return null;
}

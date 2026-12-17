// Planilha (CSV) do histórico de um par de transferência: recurso LN Pro `md_exportacao`, aberto por enquanto.
// Só os dados públicos que a página do par já mostra (data, bônus, prazo, situação, marcas e o link da fonte). Função pura, sem I/O.
// Formato pensado para o Excel/Sheets em português: UTF-8 com BOM, separador ';', decimal com vírgula, linhas com CRLF.

/** O que a planilha lê de cada campanha (mesmo formato de CampanhaDoPar, da leitura pública lerPar). */
export interface CampanhaPlanilha {
  vistaEm: string;
  bonus: number | null;
  ate: string | null;
  situacao: 'vigente' | 'vigente_estimada' | 'encerrada';
  todosOsParceiros: boolean;
  relampago: boolean;
  confirmadaPeloPrograma: boolean;
  link: string;
}

export const CABECALHO_PLANILHA_PAR = ['vista_em', 'bonus_pct', 'ate', 'situacao', 'todos_parceiros', 'relampago', 'confirmada_pelo_programa', 'fonte'] as const;

const BOM = '\uFEFF';
const SEP = ';';
const FIM = '\r\n';

/** Escapa um campo: aspas duplicadas e campo entre aspas quando tem ';', aspas ou quebra de linha. Neutraliza fórmula (=, +, -, @) no início. */
export function campoCsv(v: string): string {
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const data = (iso: string | null): string => (iso ? iso.slice(0, 10) : '');
const bonus = (v: number | null): string => (v === null ? '' : String(v).replace('.', ','));
const simNao = (b: boolean): string => (b ? 'sim' : 'não');

/** Monta o CSV completo (com BOM). Mantém a ordem recebida (a mesma da tabela da página). */
export function planilhaDoPar(campanhas: readonly CampanhaPlanilha[]): string {
  const linhas = [CABECALHO_PLANILHA_PAR.join(SEP)];
  for (const c of campanhas) {
    linhas.push(
      [data(c.vistaEm), bonus(c.bonus), data(c.ate), c.situacao, simNao(c.todosOsParceiros), simNao(c.relampago), simNao(c.confirmadaPeloPrograma), c.link]
        .map(campoCsv)
        .join(SEP),
    );
  }
  return BOM + linhas.join(FIM) + FIM;
}

/** Nome do arquivo: <slug>-historico.csv, só com caracteres seguros. */
export function nomePlanilhaPar(slug: string): string {
  const s = slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'par';
  return `${s}-historico.csv`;
}

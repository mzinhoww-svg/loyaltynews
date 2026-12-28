// Tabelas dos estudos: dados-estudos.json é gerado por infra/scripts/gerar-dados-estudos.mjs a partir do histórico de campanhas;
// dados-projetos.json é escrito à mão, com números lidos em fontes públicas e a data da leitura no título ou na nota.
import base from './dados-estudos.json';
import projetos from './dados-projetos.json';

export type Celula = string | number | null;
export interface TabelaEstudo { forma: 'tabela' | 'barras' | 'paineis'; titulo: string; unidade?: string; colunas: string[]; nota?: string; linhas: Celula[][] }

export const DADOS = base as unknown as { de: string; ate: string; campanhas: number; transferencias: number; comPercentual: number; tabelas: Record<string, TabelaEstudo> };
export const PROJETOS = projetos as unknown as { tabelas: Record<string, TabelaEstudo> };
export const tabelaDe = (id: string): TabelaEstudo | null => DADOS.tabelas[id] ?? PROJETOS.tabelas[id] ?? null;

/** A unidade vale para as medidas, não para contagens nem para o ano. */
const CONTAGEM = /^(Ano|Campanhas|Campanhas na janela|Ofertas|Total)$/;
export const ehMedida = (t: TabelaEstudo, coluna: number): boolean => Boolean(t.unidade) && !CONTAGEM.test(t.colunas[coluna] ?? '');
export const valorTxt = (t: TabelaEstudo, v: Celula, coluna: number): string =>
  v === null ? 'sem campanha' : typeof v === 'string' ? v : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${ehMedida(t, coluna) ? t.unidade : ''}`;

const campo = (v: Celula) => { const s = v === null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : v; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Planilha com todas as tabelas do estudo, no formato que o Excel em português abre direto. */
export const planilha = (ids: readonly string[]): string =>
  '\uFEFF' + ids.map((id) => ({ t: tabelaDe(id)! })).filter((x) => x.t).map(({ t }) => [[t.titulo + (t.unidade ? ` (em ${t.unidade})` : '')], t.colunas, ...t.linhas].map((l) => l.map(campo).join(';')).join('\r\n')).join('\r\n\r\n') + '\r\n';

import { describe, expect, it } from 'vitest';
import { COLUNA_DECISAO, decisaoDaCelula, decisoesDaPlanilha, lerCsv, planilhaReavaliacaoCsv, type LinhaPlanilhaReav } from './reavaliacao-planilha';

const l = (id: string, proposta: string, titulo = `Título ${id}`): LinhaPlanilhaReav => ({
  articleId: id, nota: 85, faixa: 'alta', proposta, editoria: 'bancos', secundarias: 'pontos', motivoOriginal: 'sem_ancora', titulo, url: `https://x.com.br/${id}`,
  fonte: 'Blog', publicadoNaFonte: '2026-12-16T10:00:00Z', provisoria: false, antiga: false, justificativa: 'fidelidade 30/30 (milhas; pontos)', oportunidade: 'mudanca_regra', empresas: 'Itaú', decisao: null,
});

describe('planilha da recuperação de barradas', () => {
  it('gera CSV com BOM, ";" e a coluna do sistema; título com ; e aspas e fórmula viram texto seguro', () => {
    const csv = planilhaReavaliacaoCsv([l('a1', 'reentrada', 'Itaú; "novo" cartão'), l('a2', 'descartar', '=HYPERLINK("x")')]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const rows = lerCsv(csv);
    expect(rows[0]).toContain(COLUNA_DECISAO);
    expect(rows[1]![3]).toBe('sim');
    expect(rows[1]![6]).toBe('Itaú; "novo" cartão');
    expect(rows[2]![3]).toBe('não');
    expect(rows[2]![6]!.startsWith("'=")).toBe(true);
    expect(rows[1]![11]).toBe('Bancos & Cartões');
  });
  it('lê a planilha preenchida (também com vírgula, do Google Planilhas) e agrupa as decisões', () => {
    const csv = planilhaReavaliacaoCsv([l('a1', 'reentrada'), l('a2', 'revisao'), l('a3', 'monitorar'), l('a4', 'descartar'), l('a5', 'revisao')]);
    const rows = lerCsv(csv);
    rows[1]![4] = 'Sim'; rows[2]![4] = 'não'; rows[3]![4] = 'monitorar'; rows[4]![4] = ''; rows[5]![4] = 'quem sabe';
    const virgula = rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
    const d = decisoesDaPlanilha(virgula);
    expect(d.porDecisao).toEqual({ aprovar: ['a1'], recusar: ['a2'], monitorar: ['a3'] });
    expect(d.invalidas).toBe(1);
  });
  it('recusa planilha sem as colunas', () => {
    expect(decisoesDaPlanilha('a;b\n1;2').erro).toMatch(/colunas/);
    expect(decisaoDaCelula('APROVADA')).toBe('aprovar');
    expect(decisaoDaCelula('  ')).toBeNull();
  });
});

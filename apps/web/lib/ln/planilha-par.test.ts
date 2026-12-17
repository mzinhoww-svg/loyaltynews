import { describe, expect, it } from 'vitest';
import { CABECALHO_PLANILHA_PAR, campoCsv, nomePlanilhaPar, planilhaDoPar, type CampanhaPlanilha } from './planilha-par';

const base: CampanhaPlanilha = {
  vistaEm: '2026-11-03T12:00:00.000Z', bonus: 80, ate: '2026-11-05', situacao: 'encerrada',
  todosOsParceiros: false, relampago: true, confirmadaPeloPrograma: true, link: 'https://exemplo.com.br/campanha',
};

describe('planilha do histórico do par (md_exportacao)', () => {
  it('começa com BOM, cabeçalho fixo e separador ;', () => {
    const csv = planilhaDoPar([]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe('vista_em;bonus_pct;ate;situacao;todos_parceiros;relampago;confirmada_pelo_programa;fonte\r\n');
    expect(CABECALHO_PLANILHA_PAR).toHaveLength(8);
  });

  it('uma linha por campanha, na ordem recebida, com decimal em vírgula e vazios para o não informado', () => {
    const csv = planilhaDoPar([base, { ...base, vistaEm: '2026-10-01', bonus: 72.5, ate: null, situacao: 'vigente_estimada', relampago: false, confirmadaPeloPrograma: false, todosOsParceiros: true }, { ...base, bonus: null }]);
    const linhas = csv.slice(1).split('\r\n');
    expect(linhas[1]).toBe('2026-11-03;80;2026-11-05;encerrada;não;sim;sim;https://exemplo.com.br/campanha');
    expect(linhas[2]).toBe('2026-10-01;72,5;;vigente_estimada;sim;não;não;https://exemplo.com.br/campanha');
    expect(linhas[3]!.split(';')[1]).toBe('');
    expect(linhas[4]).toBe('');
    expect(linhas).toHaveLength(5);
  });

  it('escapa ; e aspas, e neutraliza fórmula', () => {
    expect(campoCsv('simples')).toBe('simples');
    expect(campoCsv('a;b')).toBe('"a;b"');
    expect(campoCsv('diz "oi"')).toBe('"diz ""oi"""');
    expect(campoCsv('linha\nnova')).toBe('"linha\nnova"');
    expect(campoCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(campoCsv('+1')).toBe("'+1");
    const csv = planilhaDoPar([{ ...base, link: 'https://x.com/a;b?q="1"' }]);
    expect(csv).toContain('"https://x.com/a;b?q=""1"""');
  });

  it('nome do arquivo segue o slug, só com caracteres seguros', () => {
    expect(nomePlanilhaPar('livelo-smiles')).toBe('livelo-smiles-historico.csv');
    expect(nomePlanilhaPar('../a"b')).toBe('a-b-historico.csv');
    expect(nomePlanilhaPar('')).toBe('par-historico.csv');
  });
});

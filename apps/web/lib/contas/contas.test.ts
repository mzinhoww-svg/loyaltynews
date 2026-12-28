// Exemplos conferidos à mão. Os mesmos números aparecem nos guias e estudos.
import { describe, expect, it } from 'vitest';
import { contaCaixa } from './caixa';
import { contasNoAr } from './calendario';
import { contaTotais, pedidosParaEmpatar, type Totais } from './campanha-total';
import { custoDaMeta, custoDoDegrau, type Credito, type Plano } from './clube';
import { paraCsv, paraIcs } from './exportar';
import { primeiraRecompensa } from './jornada';
import { lerNumero, lerPositivo } from './ler';
import { contaQuebra } from './quebra';
import { decompor } from './radar';
import type { Conta } from './tipos';
import { contaTransferencia, type EntradaTransferencia, type Transferencia } from './transferencia';

const certo = <T,>(c: Conta<T>): { ok: true } & T => { if (!c.ok) throw new Error(JSON.stringify(c.erros)); return c; };
const erro = (c: Conta<unknown>): string | undefined => (c.ok ? undefined : c.erros[0]?.campo);

describe('campanha com os totais dos grupos', () => {
  const grupo = (g: [number, number | null, number | null]) => ({ pessoas: g[0], margem: g[1], custo: g[2] });
  const conta = (com: [number, number | null, number | null], sem: [number, number | null, number | null], fixo: number, proporcaoPrevista: number | null = null, janelaEncerrada = true) =>
    contaTotais({ com: grupo(com), sem: grupo(sem), fixo, proporcaoPrevista, janelaEncerrada });
  const COM: [number, number, number] = [8_000, 88_000, 6_000]; const SEM: [number, number, number] = [4_000, 40_000, 500];
  const resumo = (t: Totais) => [t.margemAdicional, t.investimento, t.resultado];

  it('iguala o tamanho dos grupos antes de comparar', () => {
    const r = certo(conta(COM, SEM, 2_000));
    expect(r.k).toBe(2);
    expect(resumo(r)).toEqual([8_000, 7_000, 1_000]);
    expect(r.retorno).toBeCloseTo(0.142857, 5);
  });
  it('devoluções podem virar o resultado, e o empate dá zero', () => {
    expect(certo(conta([8_000, 86_500, 6_000], SEM, 2_000)).resultado).toBe(-500);
    expect(certo(conta([8_000, 87_000, 6_000], SEM, 2_000)).retorno).toBe(0);
    expect(resumo(certo(conta([5_000, 60_000, 8_000], [5_000, 50_000, 1_000], 3_000)))).toEqual([10_000, 10_000, 0]);
  });
  it('não calcula retorno sem investimento', () => {
    expect(certo(conta([8_000, 88_000, 0], [4_000, 40_000, 1_000], 2_000))).toMatchObject({ investimento: 0, resultado: 8_000, retorno: null });
    expect(certo(conta(SEM, COM, 2_000))).toMatchObject({ margemAdicional: -4_000, investimento: -500, resultado: -3_500, retorno: null });
  });
  it('ausência não é zero, e janela aberta não dá resultado', () => {
    expect(erro(conta(COM, [4_000, 40_000, null], 2_000))).toBe('sem.custo');
    expect(erro(conta(COM, SEM, 2_000, null, false))).toBe('janela');
  });
  it('avisa quando a divisão fugiu do sorteio previsto', () => {
    expect(certo(conta([8_200, 1, 1], [3_800, 1, 1], 0, 2 / 3)).sorteio).toBe('desvio');
    expect(certo(conta([8_100, 1, 1], [3_900, 1, 1], 0, 2 / 3)).sorteio).toBe('ok');
  });
  it('pedidos para empatar', () => { expect(pedidosParaEmpatar(1_000, 45, 5)).toBe(25); expect(pedidosParaEmpatar(1_000, 5, 5)).toBeNull(); });
});

describe('transferência com teto e datas', () => {
  const base: EntradaTransferencia = { pontos: 100_000, razao: 0.8, bonus: 0.8, teto: 30_000, usado: 0, creditoBase: '2027-01-10', partes: [], saldo: 0, meta: null, data: null, abandonado: 1_760, despesas: 0, cadastroNoPrazo: true };
  const conta = (o: Partial<EntradaTransferencia> = {}): Transferencia => certo(contaTransferencia({ ...base, ...o }));
  const dia20 = [{ fracao: 1, credito: '2027-01-20' }];

  it('o teto corta o bônus anunciado', () => {
    expect(conta()).toMatchObject({ base: 80_000, bonus: { min: 30_000, max: 30_000 }, noFim: { min: 110_000, max: 110_000 }, bonusEfetivo: 0.375, custoPorMil: 16 });
    expect(conta({ usado: 30_000 }).bonus.max).toBe(0);
    expect(conta({ usado: 45_000 })).toMatchObject({ bonus: { max: 0 }, tetoPassou: true });
    expect(conta({ usado: null }).bonus).toEqual({ min: 0, max: 30_000 });
  });
  it('a data da emissão decide', () => {
    expect(conta({ meta: 100_000, data: '2027-01-12', partes: dia20 })).toMatchObject({ decisao: 'chega_tarde', falta: { max: 20_000 }, custoPorMil: 22 });
    expect(conta({ meta: 100_000, data: '2027-01-25', partes: dia20 })).toMatchObject({ decisao: 'transferir', custoPorMil: 17.6 });
    expect(conta({ meta: 150_000, data: '2027-01-25', partes: dia20 })).toMatchObject({ decisao: 'completar', falta: { max: 40_000 } });
    expect(conta({ saldo: 120_000, meta: 100_000, data: '2027-01-12' })).toMatchObject({ decisao: 'guardar', custoPorMil: null });
    expect(conta({ meta: 100_000, data: '2027-03-01', partes: [{ fracao: 1, credito: '2027-01-20', validade: '2027-02-20' }] })).toMatchObject({ decisao: 'vence_antes', falta: { max: 20_000 } });
  });
  it('parte de fração desconhecida nunca conta como o bônus inteiro', () => {
    const duas = { razao: 1, teto: 300_000, creditoBase: '2026-11-26', partes: [{ fracao: null, credito: '2026-12-09' }, { fracao: null, credito: '2026-12-26' }], abandonado: null };
    expect(conta({ ...duas, meta: 180_000, data: '2026-12-15' })).toMatchObject({ naData: { min: 100_000, max: 179_999 }, decisao: 'chega_tarde' });
    expect(conta({ ...duas, meta: 180_000, data: '2026-12-27' }).decisao).toBe('transferir');
    expect(conta({ ...duas, meta: 150_000, data: '2026-12-15' }).decisao).toBe('depende');
  });
  it('recusa entrada sem sentido', () => {
    expect(erro(contaTransferencia({ ...base, razao: 0 }))).toBe('razao');
    expect(erro(contaTransferencia({ ...base, pontos: 100_500, multiplo: 1_000 }))).toBe('pontos');
    expect(erro(contaTransferencia({ ...base, partes: [{ fracao: 0.5, credito: null }] }))).toBe('partes');
  });
});

describe('clube, caixa, pontos vencidos e primeira recompensa', () => {
  const plano = (mensal: number, prazoMinimo: number, extra: Credito[] = []): Plano => ({ id: 'x', mensal, entrada: 0, prazoMinimo, multa: 0, creditos: [...Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, pontos: 1_000 })), ...extra] });
  it('custo da meta conta as parcelas obrigatórias', () => {
    expect(custoDaMeta(plano(45, 0), 12_000, 12)).toMatchObject({ mes: 12, custo: 540, custoPorMil: 45 });
    expect(custoDaMeta(plano(42, 12), 12_000, 12).custo).toBe(504);
    expect(custoDaMeta(plano(45, 0), 3_000, 12).custo).toBe(135);
    expect(custoDaMeta(plano(42, 12), 3_000, 12).custoPorMil).toBe(168);
    expect(custoDaMeta(plano(45, 0), 20_000, 12).alcanca).toBe(false);
    expect(custoDaMeta(plano(45, 0, [{ mes: 3, pontos: 2_000 }]), 5_000, 6)).toMatchObject({ mes: 3, custoPorMil: 27 });
    expect(custoDoDegrau({ mensal: 46, pontos: 1_000 }, { mensal: 82, pontos: 2_000 })).toBe(36);
    expect(custoDoDegrau({ mensal: 45, pontos: 1_000 }, { mensal: 50, pontos: 1_000 })).toBeNull();
  });
  const fluxo = (atraso: number, fim = 99, saida = 0) => [-120, ...Array.from({ length: 36 }, (_, i) => (i + 1 > fim ? 0 : (i + 1 <= atraso ? 0 : 25) - 15 - (i + 1 === fim ? saida : 0)))];
  it('caixa: reserva, retorno e valor presente', () => {
    const r = contaCaixa(fluxo(0), 0.12);
    expect(r).toMatchObject({ reserva: 120, retorno: 12, nominal: 240 });
    expect(r.vpl).toBeCloseTo(183.748, 2);
    expect(contaCaixa(fluxo(2), 0.12)).toMatchObject({ reserva: 150, retorno: 17, nominal: 190 });
    expect(contaCaixa(fluxo(0, 12, 30), 0.12)).toMatchObject({ retorno: null, nominal: -30 });
    expect(contaCaixa(fluxo(0), 0).vpl).toBeCloseTo(240);
    expect(contaCaixa(fluxo(0), -1).vpl).toBeNull();
  });
  it('pontos vencidos: a conta precisa fechar', () => {
    expect(contaQuebra({ origem: 100, usados: 70, expirados: 20, validos: 10 })).toEqual({ fecha: true, diferenca: 0, hoje: 0.2, limite: 0.3 });
    expect(contaQuebra({ origem: 100, usados: 70, expirados: 20, validos: 5 })).toMatchObject({ fecha: false, diferenca: 5 });
  });
  it('primeira recompensa pode ser impossível no ritmo do cliente', () => {
    const j = (validadeDias: number | null) => primeiraRecompensa({ meta: 1_000, ganho: 200, intervalo: 14, credito: 2, entrega: 3, validadeDias });
    expect([j(null), j(45), j(56)]).toEqual([{ compras: 5, dias: 61 }, null, { compras: 5, dias: 61 }]);
  });
  it('radar: volume e destino somam a mudança', () => {
    const d = decompor(200, 0.3, 220, 0.25);
    expect(d.volume).toBeCloseTo(6); expect(d.composicao).toBeCloseTo(-11); expect(d.saldo).toBeCloseTo(-5);
  });
});

describe('leitura, arquivos e calendário', () => {
  it('lê número em português sem confundir vazio com zero', () => {
    expect(['1.234,5', 'R$ 45', '', '-3', '100.000', 'abc', '0'].map(lerNumero)).toEqual([1_234.5, 45, null, -3, 100_000, null, 0]);
    expect(lerPositivo('-3')).toBeNull();
  });
  it('a planilha não deixa texto virar fórmula', () => {
    expect(paraCsv([['=SOMA(A1)', 1.5, null], ['a;b', -2, 'x']])).toBe(`\uFEFF'=SOMA(A1);1,5;\r\n"a;b";-2;x\r\n`);
  });
  it('o calendário tem um evento por data e linhas curtas', () => {
    const ics = paraIcs([{ data: '2027-01-31', titulo: 'Conferir crédito das milhas', nota: 'Premissas que você digitou no Loyalty News; confira no regulamento, na página da campanha, antes de emitir.' }], '2027-01-08T12:00:00Z');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201');
    for (const l of ics.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(ics.replace(/\r\n /g, '')).toContain('no Loyalty News\\; confira no regulamento\\, na');
  });
  it('cada calculadora entra no seu dia, à meia-noite de São Paulo', () => {
    const ids = (d: string) => contasNoAr(new Date(d)).map((c) => c.id);
    expect(ids('2027-01-07T02:59:00Z')).toEqual([]);
    expect(ids('2027-01-07T03:00:00Z')).toEqual(['campanha', 'encerramento']);
    expect(ids('2027-01-08T15:00:00Z')).toContain('transferencia');
    expect(ids('2027-03-25T15:00:00Z')).toHaveLength(8);
  });
});

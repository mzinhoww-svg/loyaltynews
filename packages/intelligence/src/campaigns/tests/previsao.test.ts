import { describe, expect, it } from 'vitest';
import { diaSP, previsao, statusCampanha, textoAtraso, textoBase, textoJanela, type CampanhaParaPrevisao } from '../previsao';

// Datas ao meio-dia de São Paulo (15h UTC), para nenhum caso depender do fuso por acaso.
const c = (dia: string, extra: Partial<CampanhaParaPrevisao> = {}): CampanhaParaPrevisao => ({
  id: `c-${dia}`, inicio: `${dia}T15:00:00Z`, fim: `${dia}T23:00:00Z`, conta: true, ...extra,
});
const hoje = (dia: string) => `${dia}T15:00:00Z`;

describe('previsão de campanhas (casos T1 a T10 do pacote)', () => {
  it('T1: 2 ocorrências não dão previsão', () => {
    const p = previsao([c('2027-01-01'), c('2027-03-01')], hoje('2027-05-10'));
    expect(p.existe).toBe(false);
    expect(p.motivo).toBe('poucas_ocorrencias');
    expect(p.n).toBe(2);
  });

  it('T2: 01/01, 01/03, 01/05 → intervalos 59 e 61, mediana 60, janela mín/máx 29/06 a 01/07, N=3 desde jan', () => {
    const p = previsao([c('2027-01-01'), c('2027-03-01'), c('2027-05-01')], hoje('2027-05-10'));
    expect(p.existe).toBe(true);
    expect(p.intervalos).toEqual([59, 61]);
    expect(p.mediana).toBe(60);
    expect(p.janela).toEqual({ inicio: '2027-06-29', fim: '2027-07-01' });
    expect(p.n).toBe(3);
    expect(p.desde).toBe('2027-01');
    expect(textoBase(p)).toBe('Baseado em 3 campanhas desde janeiro de 2027');
    expect(textoJanela(p.janela!)).toBe('entre 29 de jun. e 1 de jul.');
  });

  it('T3: inícios a menos de 3 dias contam como uma', () => {
    const p = previsao([c('2027-01-01'), c('2027-01-02'), c('2027-03-01'), c('2027-05-01')], hoje('2027-05-10'));
    expect(p.n).toBe(3);
    expect(p.intervalos).toEqual([59, 61]);
  });

  it('T4: ocorrência de 30 meses atrás fica fora da janela de 24 meses', () => {
    const p = previsao([c('2024-11-01'), c('2027-01-01'), c('2027-03-01'), c('2027-05-01')], hoje('2027-05-10'));
    expect(p.n).toBe(3);
    expect(p.desde).toBe('2027-01');
  });

  it('T5: campanha ativa na chave → sem previsão, mostra a real', () => {
    const ativa = c('2027-05-08', { id: 'ativa', fim: '2027-05-20T23:00:00Z' });
    const p = previsao([c('2027-01-01'), c('2027-03-01'), c('2027-04-20'), ativa], hoje('2027-05-10'));
    expect(p.existe).toBe(false);
    expect(p.motivo).toBe('campanha_real');
    expect(p.campanhaReal).toEqual({ id: 'ativa', status: 'ativa' });
  });

  it('T5b: campanha já cadastrada para o futuro também vale como real', () => {
    const futura = c('2027-06-01', { id: 'futura' });
    const p = previsao([c('2027-01-01'), c('2027-03-01'), c('2027-05-01'), futura], hoje('2027-05-10'));
    expect(p.campanhaReal).toEqual({ id: 'futura', status: 'proxima' });
  });

  it('T6: janela que já passou vira mensagem de atraso, sem janela', () => {
    const p = previsao([c('2027-01-01'), c('2027-03-01'), c('2027-05-01')], hoje('2027-08-15'));
    expect(p.existe).toBe(true);
    expect(p.atrasada).toBe(true);
    expect(p.janela).toBeNull();
    expect(textoAtraso(p)).toBe('Atrasada em relação ao padrão (última em 1 de maio)');
    expect(p.medidor).toBe(1);
  });

  it('T7 e T8: exemplo e despublicada não contam (chegam com conta=false)', () => {
    const lista = [c('2027-01-01'), c('2027-03-01', { conta: false }), c('2027-05-01')];
    expect(previsao(lista, hoje('2027-05-10')).existe).toBe(false);
    const ativaDespublicada = c('2027-05-08', { conta: false, fim: '2027-05-20T23:00:00Z' });
    const p = previsao([c('2027-01-01'), c('2027-03-01'), c('2027-05-01'), ativaDespublicada], hoje('2027-05-10'));
    expect(p.existe).toBe(true);
    expect(p.campanhaReal).toBeNull();
  });

  it('T9: início 23h30 de 31/12 em São Paulo conta como 31/12', () => {
    expect(diaSP('2027-01-01T02:30:00Z')).toBe('2026-12-31');
    const p = previsao(
      [{ id: 'a', inicio: '2027-01-01T02:30:00Z', fim: null, encerrada: true, conta: true }, c('2027-03-01'), c('2027-05-01')],
      hoje('2027-05-10'),
    );
    expect(p.intervalos[0]).toBe(60);
  });

  it('T10: intervalos 30, 30, 90 → mediana 30 e janela mín/máx (30 a 90 dias)', () => {
    const p = previsao([c('2027-01-01'), c('2027-01-31'), c('2027-03-02'), c('2027-05-31')], hoje('2027-06-05'));
    expect(p.intervalos).toEqual([30, 30, 90]);
    expect(p.mediana).toBe(30);
    expect(p.janela).toEqual({ inicio: '2027-06-30', fim: '2027-08-29' });
  });
});

describe('chance em 30 dias (cálculo único)', () => {
  it('com 4+ intervalos usa a sobrevivência: considera há quanto tempo foi a última', () => {
    // intervalos de ~60 dias; 45 dias depois da última, quase todos os intervalos restantes acabam em 30 dias
    const lista = ['2026-01-01', '2026-03-02', '2026-05-01', '2026-07-01', '2026-08-30'].map((d) => c(d));
    const logo = previsao(lista, hoje('2026-09-04'));
    const perto = previsao(lista, hoje('2026-10-14'));
    expect(logo.metodoChance).toBe('sobrevivencia');
    expect(logo.chance30d).toBe(0);
    expect(perto.chance30d).toBe(1);
    expect(perto.faixa).toBe('alta');
  });

  it('com menos de 4 intervalos usa Poisson sobre as mesmas ocorrências', () => {
    const p = previsao([c('2027-01-01'), c('2027-03-01'), c('2027-05-01')], hoje('2027-05-10'));
    expect(p.metodoChance).toBe('poisson');
    expect(p.chance30d).toBeGreaterThan(0);
    expect(p.faixa).not.toBeNull();
  });
});

describe('status calculado no fuso de São Paulo', () => {
  const camp = { inicio: '2027-05-10T03:00:00Z', fim: '2027-05-20T02:59:00Z' }; // 10/05 00h00 a 19/05 23h59 em SP
  it('limites exatos de início e fim', () => {
    expect(statusCampanha(camp, '2027-05-10T02:59:00Z')).toBe('proxima'); // 09/05 23h59 em SP
    expect(statusCampanha(camp, '2027-05-10T03:00:00Z')).toBe('ativa');
    expect(statusCampanha(camp, '2027-05-20T02:58:00Z')).toBe('ativa'); // 19/05 23h58
    expect(statusCampanha(camp, '2027-05-20T03:00:00Z')).toBe('encerrada'); // 20/05 00h00
  });
  it('sem data de fim: ativa até ser marcada encerrada', () => {
    expect(statusCampanha({ inicio: '2027-05-01T15:00:00Z', fim: null }, '2027-08-01T15:00:00Z')).toBe('ativa');
    expect(statusCampanha({ inicio: '2027-05-01T15:00:00Z', fim: null, encerrada: true }, '2027-08-01T15:00:00Z')).toBe('encerrada');
  });
});

describe('textos', () => {
  it('janela no mesmo mês', () => expect(textoJanela({ inicio: '2027-01-10', fim: '2027-01-20' })).toBe('10 a 20 de jan.'));
});

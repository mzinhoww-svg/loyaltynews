import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HISTORICO_ARQUIVO, historicoParaStored, mesclarHistorico, type ArquivoHistorico, type RegistroHistorico } from './historico';
import { pairSummaries, type StoredCampaign } from './products';

const NOW = '2026-12-17T12:00:00Z';
const reg = (x: Partial<RegistroHistorico> & Pick<RegistroHistorico, 'id' | 'i'>): RegistroHistorico => ({
  t: 'transfer_bonus', o: 'livelo', d: 'smiles', p: 80, pk: 'bonus', f: null, s: [['pp', `https://x/${x.id}`, x.i]], ...x,
});
const arq = (cs: RegistroHistorico[]): ArquivoHistorico => ({ geradoEm: NOW, campanhas: cs });

describe('histórico curado nos produtos do Intelligence', () => {
  it('vira campanha do par certo, com situação pelo prazo', () => {
    const [a, b] = historicoParaStored(arq([reg({ id: 'a', i: '2022-03-01', f: '2022-03-03' }), reg({ id: 'b', i: '2026-12-16', f: '2026-12-18', rel: true })]), NOW);
    expect(a).toMatchObject({ pairKey: 'transfer_bonus|livelo|smiles', status: 'encerrada', bonusPct: 80, retroactive: true, firstUrl: 'https://x/a' });
    expect(b).toMatchObject({ status: 'vigente', flash: true });
  });

  it('deixa de fora cartão, status, programa fora do catálogo e desconto como bônus', () => {
    const r = historicoParaStored(arq([
      reg({ id: 'c', i: '2023-01-01', t: 'card' }), reg({ id: 's', i: '2023-01-01', t: 'status' }),
      reg({ id: 'k', i: '2023-01-01', o: 'kmv' }), reg({ id: 'p', i: '2023-01-01', t: 'points_purchase', o: null, d: 'smiles', pk: 'desconto', p: 50 }),
      reg({ id: 't', i: '2023-01-01', o: null, tod: true }), reg({ id: 'ec', i: '2023-01-01', o: 'smiles', d: 'smiles', p: 300 }),
    ]), NOW);
    expect(r.map((x) => x.id)).toEqual(['hist-p', 'hist-t']);
    expect(r[0]!.bonusPct).toBeNull();
    expect(r[1]!.pairKey).toBe('transfer_bonus|*|smiles');
  });

  it('motor vence: a mesma campanha (mesmo par, início a até 4 dias) não duplica', () => {
    const hist = historicoParaStored(arq([reg({ id: 'a', i: '2026-11-10' }), reg({ id: 'b', i: '2026-10-01' })]), NOW);
    const motor = { ...hist[0]!, id: 'motor-1', firstSeenAt: '2026-11-12T10:00:00Z', retroactive: false } as StoredCampaign;
    expect(mesclarHistorico([motor], hist).map((c) => c.id)).toEqual(['motor-1', 'hist-b']);
  });

  it('com o histórico, o par ganha média de 12 meses e totais desde a primeira campanha', () => {
    const hist = historicoParaStored(arq([
      reg({ id: 'a', i: '2022-02-01', p: 100 }), reg({ id: 'b', i: '2026-03-01', p: 70 }), reg({ id: 'c', i: '2026-09-01', p: 90 }),
    ]), NOW);
    const [p] = pairSummaries(hist, NOW);
    expect(p).toMatchObject({ count12m: 2, mean12m: 80, countAll: 3, meanAll: 86.7, maxAll: 100 });
    expect(p!.since!.slice(0, 7)).toBe('2022-02');
  });

  it('para uma origem, "todos os parceiros" do destino conta, sem contar duas vezes a mesma campanha', () => {
    const hist = historicoParaStored(arq([
      reg({ id: 'e', i: '2026-11-01', o: 'esfera', p: 70 }), reg({ id: 't1', i: '2026-11-02', o: null, tod: true, p: 70 }),
      reg({ id: 't2', i: '2026-12-01', o: null, tod: true, p: 90 }),
    ]), NOW);
    const esfera = pairSummaries(hist, NOW).find((p) => p.pairKey === 'transfer_bonus|esfera|smiles')!;
    expect(esfera).toMatchObject({ count12m: 2, mean12m: 80 });
    expect(pairSummaries(hist, NOW).find((p) => p.pairKey === 'transfer_bonus|*|smiles')!.count12m).toBe(2);
  });

  it('arquivo real: milhares de campanhas com par conhecido, a maior parte transferência ou compra', () => {
    const real = JSON.parse(readFileSync(resolve(__dirname, '../../../../', HISTORICO_ARQUIVO), 'utf8')) as ArquivoHistorico;
    const r = historicoParaStored(real, NOW);
    expect(r.length).toBeGreaterThan(5000);
    const livSmiles = r.filter((c) => c.pairKey === 'transfer_bonus|livelo|smiles');
    expect(livSmiles.length).toBeGreaterThan(30);
    expect(livSmiles.some((c) => c.firstSeenAt < '2022-07-01')).toBe(true);
  });
});

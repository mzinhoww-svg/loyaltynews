import { describe, expect, it } from 'vitest';
import { historicoParaStored, type StoredCampaign } from '@ln/intelligence';
import type { CampanhaBase } from '@/lib/ln/campanhas';
import { previsaoDaChave, contextoDaCombinacao } from './ln-campanhas';
import { totaisDoPar } from './campanhas-publicas';

const AGORA = new Date('2026-12-17T12:00:00Z');
const motor = (x: Partial<CampanhaBase> & Pick<CampanhaBase, 'id' | 'inicio'>): CampanhaBase => ({
  chave: 'transfer_bonus|nubank|latampass', tipo: 'transfer_bonus', origem: 'nubank', destino: 'latampass', bonus: 35, todosOsParceiros: false, relampago: false,
  fim: null, encerradaNaFonte: false, confirmadaPeloPrograma: false, rotulo: '', link: `https://m/${x.id}`, vistaEm: x.inicio, curadoria: null, ...x,
});
const hist = historicoParaStored({ geradoEm: '2026-12-17', campanhas: [
  { id: 'a', t: 'transfer_bonus', o: 'nubank', d: 'latampass', p: 30, pk: 'bonus', i: '2026-06-01', f: '2026-06-05', s: [['pp', 'https://h/a', '2026-06-01']] },
  { id: 'b', t: 'transfer_bonus', o: 'nubank', d: 'latampass', p: 40, pk: 'bonus', i: '2022-03-01', f: null, s: [['mm', 'https://h/b', '2022-03-01']] },
  { id: 'dup', t: 'transfer_bonus', o: 'nubank', d: 'latampass', p: 35, pk: 'bonus', i: '2026-12-13', f: '2026-12-20', s: [['pp', 'https://h/dup', '2026-12-13']] },
  { id: 't', t: 'transfer_bonus', o: null, d: 'latampass', tod: true, p: 25, pk: 'bonus', i: '2026-09-01', f: null, s: [['ppv', 'https://h/t', '2026-09-01']] },
] }, AGORA.toISOString());

describe('contexto da campanha desde 2022', () => {
  it('soma motor, histórico e "todos os parceiros", sem duplicar a mesma campanha', () => {
    const alvo = motor({ id: 'x', inicio: '2026-12-14T12:00:00Z' });
    const x = contextoDaCombinacao(alvo, [alvo], hist, AGORA)!;
    expect(x.total).toBe(4);
    expect(x.desde.slice(0, 7)).toBe('2022-03');
    expect(x.anteriores.map((a) => a.link)).toEqual(['https://h/t', 'https://h/a', 'https://h/b']);
    expect(x).toMatchObject({ n12m: 3, media12m: 30, mediaTotal: 32.5, maiorTotal: 40, posicao: 'acima' });
  });

  it('totais do par saem das campanhas da tabela', () => {
    expect(totaisDoPar([{ bonusPct: 100, firstSeenAt: '2023-01-01' }, { bonusPct: null, firstSeenAt: '2022-02-01' }, { bonusPct: 80, firstSeenAt: '2024-01-01' }]))
      .toEqual({ campanhasTotal: 3, mediaTotal: 90, maximoTotal: 100, desde: '2022-02-01' });
  });
});

describe('previsaoDaChave usa a mesma base de /indicadores', () => {
  const agora = new Date('2026-12-21T15:00:00Z');
  const motor = (id: string, chave: string, dia: string) => ({ id, chave, tipo: 'transfer_bonus', origem: 'livelo', destino: 'smiles', bonus: 80, inicio: `${dia}T12:00:00Z`, fim: `${dia}T23:00:00Z`, vistaEm: `${dia}T12:00:00Z`, encerradaNaFonte: true, curadoria: null }) as unknown as Parameters<typeof previsaoDaChave>[0][number];
  const hist = (id: string, chave: string, dia: string) => ({ id, pairKey: chave, firstSeenAt: `${dia}T12:00:00Z`, validTo: `${dia}T23:00:00Z`, status: 'encerrada' }) as unknown as StoredCampaign;
  const K = 'transfer_bonus|livelo|smiles', T = 'transfer_bonus|*|smiles';
  it('soma histórico e "todos os parceiros", sem contar a mesma campanha duas vezes', () => {
    const p = previsaoDaChave([motor('a', K, '2026-12-01')], K, agora, [
      hist('h1', K, '2026-11-29'), // a mesma do motor (até 4 dias)
      hist('h2', K, '2026-11-11'), hist('h3', T, '2026-11-01'), hist('h4', T, '2026-11-12'), hist('h5', K, '2026-10-22'), hist('h6', 'transfer_bonus|livelo|azul', '2026-10-01'),
    ]);
    expect(p.n).toBe(4);
    expect(p.mediana).toBe(10);
  });
});

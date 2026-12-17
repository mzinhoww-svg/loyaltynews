import { describe, expect, it } from 'vitest';
import {
  type ArquivoPro, type RegistroPro, carregarPro, cobertura, doMes, faixasDoMes, filtrarPro, hrefPro, lerFiltrosPro,
  mesesDisponiveis, montar, tituloPro,
} from './campanhas-pro';

const programas: ArquivoPro['programas'] = {
  livelo: { nome: 'Livelo', papel: 'origem', grupo: null },
  smiles: { nome: 'Smiles', papel: 'destino', grupo: 'gol' },
  latampass: { nome: 'LATAM Pass', papel: 'destino', grupo: 'latam' },
};
const reg = (x: Partial<RegistroPro> & Pick<RegistroPro, 'id' | 'i'>): RegistroPro => ({
  t: 'transfer_bonus', o: 'livelo', d: 'smiles', p: 100, pk: 'bonus', if: 'pub', f: null, s: [['pp', 'https://x/1', x.i]], ...x,
});
const arq: ArquivoPro = {
  versao: 't', geradoEm: '2026-12-17', metodo: 't', fontes: {} as ArquivoPro['fontes'], programas,
  campanhas: [
    reg({ id: 'a', i: '2024-10-28', f: '2024-11-03' }),
    reg({ id: 'b', i: '2024-11-10', f: '2024-11-12', d: 'latampass', p: 90, ca: { g: 'c', pr: 0.8, h: 5 } }),
    reg({ id: 'c', i: '2024-11-10', f: '2024-11-11', p: 80 }),
    reg({ id: 'd', i: '2024-12-01', t: 'club', o: null, p: null, pk: null }),
  ],
};

describe('Campanhas Pro: dados', () => {
  it('título LN a partir dos campos, sem texto de blog', () => {
    expect(tituloPro(arq, arq.campanhas[0]!)).toBe('Livelo → Smiles: até 100% de bônus na transferência');
    expect(tituloPro(arq, arq.campanhas[3]!)).toBe('Clube Smiles: assinatura com vantagem extra');
  });

  it('liga contra-ataque ao gatilho nos dois sentidos', () => {
    const { porId } = montar(arq);
    expect(porId.get('b')!.gatilho?.id).toBe('c');
    expect(porId.get('c')!.respostas.map((r) => r.id)).toEqual(['b']);
  });

  it('mês pega quem começa antes e atravessa; sem fim, desenha só o dia de início', () => {
    const { lista } = montar(arq);
    expect(doMes(lista, '2024-11').map((c) => c.id).sort()).toEqual(['a', 'b', 'c']);
    expect(doMes(lista, '2024-12').map((c) => c.id)).toEqual(['d']);
    const smiles = faixasDoMes(lista, '2024-11').find((f) => f.programa === 'smiles')!;
    expect(smiles.linhas.flat().find((b) => b.c.id === 'a')).toMatchObject({ de: 1, ate: 3, cortaAntes: true, cortaDepois: false });
  });

  it('filtros: programa vale origem ou destino; contra pega gatilho e resposta', () => {
    const { lista } = montar(arq);
    expect(filtrarPro(lista, { programa: 'livelo', tipo: null, contra: false })).toHaveLength(3);
    expect(filtrarPro(lista, { programa: null, tipo: null, contra: true }).map((c) => c.id).sort()).toEqual(['b', 'c']);
  });

  it('URL saneada: mês fora do histórico cai no atual, tipo inválido some', () => {
    const f = lerFiltrosPro({ mes: '2019-01', tipo: 'xss<', programa: 'Smiles!', contra: '1' }, '2026-12-17');
    expect(f).toEqual({ mes: '2026-12', programa: null, tipo: null, contra: true });
    expect(hrefPro({ mes: '2024-11', contra: true })).toBe('/campanhas/pro?mes=2024-11&contra=1');
  });

  it('histórico desde jan/2022, mês a mês, sem buraco', () => {
    const m = mesesDisponiveis('2026-12-17');
    expect(m[0]).toBe('2022-01');
    expect(m).toHaveLength(60);
    expect(cobertura(montar(arq).lista, '2026-12-17').meses.find((x) => x.mes === '2024-11')).toMatchObject({ total: 2, contra: 1 });
  });

  it('arquivo real: todo registro tem fonte https de um dos 3 blogs e início dentro do histórico', async () => {
    const { arq: real, lista } = await carregarPro();
    expect(lista.length).toBeGreaterThan(5000);
    for (const c of real.campanhas) {
      expect(c.s.length, c.id).toBeGreaterThan(0);
      for (const [blog, url] of c.s) {
        expect(['pp', 'ppv', 'mm'], c.id).toContain(blog);
        expect(url, c.id).toMatch(/^https:\/\/(www\.)?(passageirodeprimeira\.com|pontospravoar\.com|mestredasmilhas\.com)\//);
      }
      expect(c.i >= '2022-01-01', c.id).toBe(true);
      if (c.f) expect(c.f >= c.i, c.id).toBe(true);
    }
  });
});

import { describe, expect, it } from 'vitest';
import {
  type AoVivo, type ArquivoPro, type RegistroPro, carregarPro, cobertura, doMes, faixasDoMes, filtrarPro, comAoVivo, hrefPro, lerFiltrosPro,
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

describe('campanhas ao vivo somadas ao arquivo', () => {
  const P = { livelo: { nome: 'Livelo', papel: 'hub', grupo: null }, smiles: { nome: 'Smiles', papel: 'airline', grupo: 'gol' }, azul: { nome: 'Azul Fidelidade', papel: 'airline', grupo: 'azul' } } as const;
  const base = () => montar({
    versao: 'x', geradoEm: '2026-12-17T04:00:00Z', metodo: '', fontes: { pp: { nome: 'Passageiro de Primeira', url: 'https://passageirodeprimeira.com' } }, programas: { ...P },
    campanhas: [
      { id: 'a1', t: 'transfer_bonus', o: null, d: 'azul', p: 100, pk: 'bonus', i: '2026-12-16', if: 'pub', f: '2026-12-18', tod: true, s: [['pp', 'https://passageirodeprimeira.com/azul-100', '2026-12-16T09:02']] },
      { id: 'a2', t: 'club', o: null, d: 'smiles', p: null, pk: null, i: '2026-12-01', if: 'pub', f: '2026-12-31', s: [['pp', 'https://passageirodeprimeira.com/clube', '2026-12-01T09:00']] },
    ],
  });
  const viva = (slug: string, x: Partial<AoVivo>): AoVivo => ({ slug, tipo: 'transfer_bonus', origem: null, destino: { id: 'smiles', nome: 'Smiles' }, bonus: 90, todosOsParceiros: true, relampago: false, inicio: '2026-12-17T13:36:00Z', fim: '2026-12-21T02:59:00Z', fonte: { url: 'https://www.melhorescartoes.com.br/smiles-80' }, vistaEm: '2026-12-17T13:36:00Z', ...x });

  it('entra de qualquer fonte, com dia de Brasília e contra-ataque pelo mesmo motor', () => {
    const r = comAoVivo(base(), { campanhas: [viva('smiles-17', {})] });
    const c = r.porId.get('v-smiles-17')!;
    expect(c).toMatchObject({ i: '2026-12-17', f: '2026-12-20', s: [['melhorescartoes', 'https://www.melhorescartoes.com.br/smiles-80', '2026-12-17T10:36']] });
    expect(r.arq.fontes.melhorescartoes!.nome).toBe('Melhores Cartões');
    expect(c.gatilho?.id).toBe('a1');
    expect(c.ca!.pr).toBeGreaterThanOrEqual(60);
  });

  it('não repete a que já está no arquivo; clube novo depois da carga entra mesmo com o antigo aberto', () => {
    const r = comAoVivo(base(), { campanhas: [
      viva('azul-16', { destino: { id: 'azul', nome: 'Azul' }, bonus: 100, inicio: '2026-12-16T12:10:00Z', vistaEm: '2026-12-16T12:10:00Z' }),
      viva('mesmo-link', { fonte: { url: 'https://www.passageirodeprimeira.com/azul-100/' } }),
      viva('clube-19', { tipo: 'club', bonus: null, todosOsParceiros: false, inicio: '2026-12-19T12:50:00Z', vistaEm: '2026-12-19T12:50:00Z' }),
      viva('antiga', { inicio: '2026-07-01T12:00:00Z' }),
    ] });
    expect(r.lista.filter((c) => c.id.startsWith('v-')).map((c) => c.id)).toEqual(['v-clube-19']);
  });
});

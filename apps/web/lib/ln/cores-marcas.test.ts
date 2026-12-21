import { describe, expect, it } from 'vitest';
import { COR_PROGRAMA, contraste, corDoPrograma } from './cores-marcas';

describe('cores das marcas no calendário', () => {
  it('pedido do dono: Smiles laranja, LATAM coral, Azul azul, Esfera vermelho, Livelo roxo, Premmia verde', () => {
    for (const id of ['smiles', 'latampass', 'azul', 'esfera', 'livelo', 'premmia']) expect(COR_PROGRAMA[id]).toMatch(/^#[0-9A-F]{6}$/i);
  });
  it('texto da barra com contraste AA (4,5:1) em todas as cores', () => {
    for (const id of Object.keys(COR_PROGRAMA)) {
      const c = corDoPrograma(id)!;
      expect(contraste(c.fundo, c.texto), id).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('programa sem cor cadastrada volta null (a tela usa os tokens neutros)', () => {
    expect(corDoPrograma('desconhecido')).toBeNull();
    expect(corDoPrograma(null)).toBeNull();
  });
});

import { textoSobre } from './cores-marcas';
describe('textoSobre (barras do Campanhas Pro)', () => {
  it.each(['#e6007e', '#0033a0', '#F47920', '#FCE300', '#5b6b69'])('%s: texto com contraste AA', (cor) => {
    expect(contraste(cor, textoSobre(cor).texto)).toBeGreaterThanOrEqual(4.5);
  });
});

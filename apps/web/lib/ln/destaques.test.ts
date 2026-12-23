import { describe, expect, it } from 'vitest';
import { distanciaDaMedia, emDestaque, noArPorBonus } from './destaques';

const c = (slug: string, x: Record<string, unknown> = {}) => ({ slug, status: 'ativa', prazoDias: null, inicio: '2026-12-20T12:00:00Z', tipo: 'club', origem: null, destino: { id: slug, nome: slug }, ...x }) as never as Parameters<typeof emDestaque>[0][number];
const p = (chave: string, bonus: number | null | undefined, media: number | null = null) => ({ chave, mediaBonus12m: media, vigente: bonus === undefined ? null : { bonus } }) as never as Parameters<typeof noArPorBonus>[0][number];

describe('destaques', () => {
  it('campanhas: prazo mais curto primeiro, sem fim depois (a mais nova antes) e só ativas', () => {
    const r = emDestaque([c('velha', { inicio: '2026-12-01T12:00:00Z' }), c('nova'), c('longe', { prazoDias: 20 }), c('hoje', { prazoDias: 0 }), c('fora', { status: 'encerrada', prazoDias: 0 })], 4);
    expect(r.map((x) => x.slug)).toEqual(['hoje', 'longe', 'nova', 'velha']);
  });
  it('campanhas: um programa aparece uma vez e a transferência só completa', () => {
    const latam = { id: 'latam', nome: 'LATAM Pass' };
    const r = emDestaque([c('transf', { tipo: 'transfer_bonus', prazoDias: 0 }), c('a', { destino: latam, prazoDias: 2 }), c('b', { destino: latam, prazoDias: 5 })], 3);
    expect(r.map((x) => x.slug)).toEqual(['a', 'transf']);
  });
  it('pares: do maior bônus para o menor, empate pela folga sobre a média, sem percentual fica fora', () => {
    expect(noArPorBonus([p('x', 30, 30), p('y', 30, 20), p('z', 80), p('sem', null), p('parado', undefined)]).map((x) => x.chave)).toEqual(['z', 'y', 'x']);
  });
});

describe('distanciaDaMedia', () => {
  it('diz a distância com sinal em palavras e cala quando não há média ou diferença', () => {
    expect(distanciaDaMedia(35, 28.3)).toBe('6,7 pontos acima da média');
    expect(distanciaDaMedia(30, 31.5)).toBe('1,5 ponto abaixo da média');
    expect(distanciaDaMedia(30, 30.04)).toBeNull();
    expect(distanciaDaMedia(30, null)).toBeNull();
  });
});

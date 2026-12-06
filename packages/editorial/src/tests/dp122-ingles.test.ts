// DP-122: blogs e imprensa estrangeiros (secundários da editoria global) saem da coleta; fonte primária oficial em inglês continua.
import { describe, expect, it } from 'vitest';
import { isRetiredEnglishSecondary } from '../factory/collect';
import { SEED_SOURCES } from '../sources/seed';

describe('DP-122', () => {
  it('retira os secundários internacionais e mantém os brasileiros e as primárias', () => {
    const byId = (id: string) => SEED_SOURCES.find((s) => s.id === id)!;
    for (const id of ['the-points-guy', 'simple-flying', 'view-from-the-wing', 'travel-codex', 'point-hacks']) expect(isRetiredEnglishSecondary(byId(id)), id).toBe(true);
    for (const id of ['passageiro-de-primeira', 'melhores-destinos', 'consumidor-moderno', 'infomoney', 'iata', 'latam-ir']) expect(isRetiredEnglishSecondary(byId(id)), id).toBe(false);
  });
  it('nenhuma fonte secundária brasileira (.br ou dos blogs autorizados) cai no filtro', () => {
    const br = SEED_SOURCES.filter((s) => s.host.endsWith('.br'));
    expect(br.filter(isRetiredEnglishSecondary)).toEqual([]);
  });
});

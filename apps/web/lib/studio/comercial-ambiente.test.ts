import { describe, expect, it } from 'vitest';
import { vendaLiberadaNoAmbiente } from './comercial';

describe('DP-43 por ambiente no Studio (venda, aprovação e ativação)', () => {
  it('staging (DP-43) e produção (DP-118) liberam; ambiente desconhecido, local, CI ou ausente desligam', () => {
    expect(vendaLiberadaNoAmbiente('staging')).toBe(true);
    expect(vendaLiberadaNoAmbiente(' Staging ')).toBe(true);
    expect(vendaLiberadaNoAmbiente('production')).toBe(true);
    expect(vendaLiberadaNoAmbiente('producao')).toBe(true);
    expect(vendaLiberadaNoAmbiente(undefined)).toBe(false);
    expect(vendaLiberadaNoAmbiente('')).toBe(false);
    expect(vendaLiberadaNoAmbiente('local')).toBe(false);
    expect(vendaLiberadaNoAmbiente('ci')).toBe(false);
    expect(vendaLiberadaNoAmbiente('prod')).toBe(false);
  });
});

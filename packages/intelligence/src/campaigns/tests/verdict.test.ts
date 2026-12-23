import { describe, expect, it } from 'vitest';
import { pairKeyFromSlug, pairSlug, pairVerdict, timeLeft } from '../verdict';

const base = { count12m: 6, mean12m: 80, max12m: 100 };
const cur = (bonusPct: number | null) => ({ current: { bonusPct, vsMean: null, score: null } as never });

describe('veredito do par', () => {
  it('poucas campanhas: aprendendo, sem comparar', () => {
    expect(pairVerdict({ count12m: 2, mean12m: 90, max12m: 100, current: null }).state).toBe('aprendendo');
  });
  it('compara o bônus de agora com média e recorde', () => {
    expect(pairVerdict({ ...base, ...cur(120) }).state).toBe('recorde');
    expect(pairVerdict({ ...base, ...cur(95) }).state).toBe('bom');
    expect(pairVerdict({ ...base, ...cur(80) }).state).toBe('media');
    expect(pairVerdict({ ...base, ...cur(60) }).state).toBe('esperar');
    expect(pairVerdict({ ...base, ...cur(null) }).sentence).toMatch(/não foi informado/);
  });
  it('sem campanha: diz o intervalo típico', () => {
    const v = pairVerdict({ ...base, current: null, typicalGapDays: 30, daysSinceLast: 12 });
    expect(v.state).toBe('sem_campanha');
    expect(v.sentence).toMatch(/a cada 30 dias/);
  });
  it('sem campanha: depois de mais de 3 intervalos, só o fato', () => {
    const v = (daysSinceLast: number) => pairVerdict({ ...base, current: null, typicalGapDays: 30, daysSinceLast }).sentence;
    expect(v(90)).toMatch(/costuma ter bônus a cada 30 dias/);
    expect(v(91)).toBe('Sem campanha neste par agora. O último bônus começou há 91 dias.');
  });
});

describe('endereço legível e prazo', () => {
  it('ida e volta do slug; par sem origem ou destino não tem slug', () => {
    expect(pairSlug('transfer_bonus|livelo|smiles')).toBe('livelo-smiles');
    expect(pairSlug('transfer_bonus|*|smiles')).toBe('todos-smiles');
    expect(pairSlug('transfer_bonus|?|smiles')).toBeNull();
    expect(pairKeyFromSlug('livelo-smiles')).toBe('transfer_bonus|livelo|smiles');
    expect(pairKeyFromSlug('x')).toBeNull();
  });
  it('contagem regressiva', () => {
    expect(timeLeft('2026-12-10T04:00:00Z', '2026-12-09T00:00:00Z')).toBe('termina em 1 dia e 4 h');
    expect(timeLeft('2026-12-08T00:00:00Z', '2026-12-09T00:00:00Z')).toBeNull();
  });
});

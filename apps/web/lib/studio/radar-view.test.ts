import { describe, expect, it } from 'vitest';
import type { CalendarBar } from '@ln/intelligence';
import { dataHora, diaDaSemana, leituraBrier, linhasDaFaixa, mesVizinho, nomeDoMes } from './radar-view';

const days = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const bar = (id: string, s: number, e: number): CalendarBar => ({
  campaignId: id, label: id, lane: 'SMILES', startDay: days[s - 1]!, endDay: days[e - 1]!, endEstimated: false, firstSeen: `${days[s - 1]}T12:00:00Z`,
  firstSeenTime: null, bonusPct: null, tactical: null, officialConfirmed: false, sources: 1,
});

describe('radar-view', () => {
  it('empacota barras sem sobreposição na mesma linha e toda linha soma os dias do mês', () => {
    const rows = linhasDaFaixa([bar('a', 1, 5), bar('b', 7, 10), bar('c', 3, 8)], days, () => 1);
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.reduce((s, c) => s + (c.tipo === 'barra' ? c.span : 1), 0)).toBe(31);
    expect(rows[0]!.filter((c) => c.tipo === 'barra').map((c) => (c.tipo === 'barra' ? c.barra.campaignId : ''))).toEqual(['a', 'b']);
  });
  it('datas em hora de Brasília, dia da semana e mês', () => {
    expect(dataHora('2026-12-07T16:00:00Z')).toBe('07/12 13:00');
    expect(dataHora('2026-12-08T02:00:00Z', false)).toBe('07/12');
    expect(diaDaSemana('2026-12-07')).toBe('S');
    expect(mesVizinho('2026-12', 1)).toBe('2027-01');
    expect(mesVizinho('2026-01', -1)).toBe('2025-12');
    expect(nomeDoMes('2026-12')).toBe('dezembro de 2026');
  });
  it('Brier em palavras', () => {
    expect(leituraBrier(null)).toMatch(/sem gatilhos/);
    expect(leituraBrier(0.05)).toBe('muito bom');
    expect(leituraBrier(0.3)).toMatch(/não melhor/);
  });
});

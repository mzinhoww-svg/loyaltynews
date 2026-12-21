import { describe, expect, it } from 'vitest';
import { cartoesGa4, type LinhaMetrica } from './ga4';

const agora = new Date('2026-12-21T12:00:00Z');
const linha = (o: Partial<LinhaMetrica>): LinhaMetrica => ({
  origem: 'ga4_report', metrica: 'sessions_30d', valor: '1234', status: 'available',
  periodoInicio: new Date('2026-11-21T00:00:00Z'), periodoFim: new Date('2026-12-20T23:59:59Z'), coletadoEm: new Date('2026-12-21T11:30:00Z'),
  versaoMetodologia: 'ga4-1', ...o,
});

describe('cartoesGa4', () => {
  it('sem coleta: só cartões do GA4, todos indisponíveis (nunca zero)', () => {
    const c = cartoesGa4([], agora);
    expect(c.map((m) => m.label)).toEqual([
      'Usuários ativos agora (últimos 30 min)', 'Sessões (30 dias)', 'Usuários ativos (30 dias)', 'Visualizações de página (30 dias)',
    ]);
    expect(c.every((m) => m.value === null && m.state === 'unavailable')).toBe(true);
  });

  it('mostra o valor gravado com janela e horário, e ignora outras origens', () => {
    const c = cartoesGa4([linha({}), linha({ origem: 'linkedin', metrica: 'followers' })], agora);
    const s = c.find((m) => m.label === 'Sessões (30 dias)')!;
    expect(s.value).toBe((1234).toLocaleString('pt-BR'));
    expect(s.state).toBe('ok');
    expect(s.collectedAt).toBe('2026-12-21T11:30:00.000Z');
    expect(c.some((m) => m.source.includes('LinkedIn'))).toBe(false);
  });

  it('tempo real velho fica desatualizado; linha sem horário é ignorada', () => {
    const c = cartoesGa4([
      linha({ origem: 'ga4_realtime', metrica: 'active_users_30min', valor: 3, coletadoEm: new Date('2026-12-21T10:00:00Z') }),
      linha({ metrica: 'page_views_30d', coletadoEm: null }),
    ], agora);
    expect(c[0]!.state).toBe('stale');
    expect(c.find((m) => m.label.startsWith('Visualizações'))!.state).toBe('unavailable');
  });
});

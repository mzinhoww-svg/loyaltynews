// Regra única da saúde da Fábrica (L-11): vigia do worker e GET /api/status/fabrica.
import { describe, expect, it } from 'vitest';
import { APPROVED_ACTION, BLOCKED_STREAK_ALERT, factoryHealth, FACTORY_STALE_AFTER_MS, httpStatusOf, parseRun, parseSkip, PUBLISHED_ACTION, RUN_ACTION, runDetail, SKIP_ACTION, skipDetail, type FactoryEvent } from './factory-health';

const NOW = new Date('2026-12-06T15:00:00Z');
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const run = (min: number, c: Partial<Parameters<typeof runDetail>[0]> = {}, halted: string | null = null): FactoryEvent => ({
  action: RUN_ACTION, at: ago(min), detail: runDetail({ articles: 1, approved: 1, published: 1, blocked: 0, halted: halted !== null, ...c }, halted),
});
const blocked = (min: number) => run(min, { articles: 2, approved: 0, published: 0, blocked: 2 });
const skip = (min: number, r: Parameters<typeof skipDetail>[0]): FactoryEvent => ({ action: SKIP_ACTION, at: ago(min), detail: skipDetail(r) });
const CAP = 50_000_000;

describe('formato dos registros', () => {
  it('runDetail ↔ parseRun; motivo só em [a-z_]; registro antigo = null; pulo só com motivo conhecido', () => {
    const d = runDetail({ articles: 3, approved: 1, published: 1, blocked: 2, halted: true, reason: 'daily_cap' }, 'orçamento: hard_cap');
    expect(parseRun(d)).toEqual({ articles: 3, approved: 1, published: 1, blocked: 2, halted: true, reason: 'daily_cap' });
    expect(runDetail({ articles: 0, approved: 0, published: 0, blocked: 0, halted: false, reason: 'x; injeção' }, null)).not.toMatch(/motivo=/);
    expect(parseRun('1 matéria(s); publicadas: 1; parada: não')).toBeNull();
    expect(parseSkip(skipDetail('falha'))).toBe('falha');
    expect(parseSkip('pulo motivo=qualquer')).toBeNull();
  });
});

describe('factoryHealth', () => {
  it('nunca rodou: nunca (503); rodada recente: ok (200)', () => {
    expect(factoryHealth([], NOW, null)).toMatchObject({ estado: 'nunca', ultimaRodadaEm: null });
    expect(httpStatusOf('nunca')).toBe(424);
    const h = factoryHealth([run(30)], NOW, { usedMicro: 10_000_000, capMicro: CAP });
    expect(h).toEqual({ estado: 'ok', motivos: [], ultimaRodadaEm: ago(30), ultimaRodadaOkEm: ago(30), rodadasSeguidasTodasBloqueadas: 0, ultimaPublicacaoEm: null, orcamento: { usadoPct: 20, situacao: 'ok' } });
    expect(httpStatusOf('ok')).toBe(200);
  });

  it(`atrasada: última rodada boa há mais de ${FACTORY_STALE_AFTER_MS / 3_600_000} h (rodada interrompida não conta como boa)`, () => {
    expect(factoryHealth([run(5 * 60 + 1)], NOW, null).estado).toBe('atrasada');
    expect(factoryHealth([run(5 * 60 - 1)], NOW, null).estado).toBe('ok');
    const h = factoryHealth([run(10, {}, 'orçamento'), run(6 * 60)], NOW, null);
    expect(h).toMatchObject({ estado: 'atrasada', motivos: ['atrasada', 'rodada_interrompida'], ultimaRodadaEm: ago(10), ultimaRodadaOkEm: ago(360) });
    expect(httpStatusOf('atrasada')).toBe(424);
  });

  it(`tudo bloqueado em ${BLOCKED_STREAK_ALERT} rodadas seguidas: alerta (424); rodada sem matéria é neutra; uma aprovada zera`, () => {
    expect(factoryHealth([blocked(10), blocked(130)], NOW, null).estado).toBe('ok');
    const h = factoryHealth([blocked(10), run(70, { articles: 0, approved: 0, published: 0 }), blocked(130), blocked(250)], NOW, null);
    expect(h).toMatchObject({ estado: 'alerta', motivos: ['tudo_bloqueado'], rodadasSeguidasTodasBloqueadas: 3 });
    expect(httpStatusOf('alerta')).toBe(424);
    expect(factoryHealth([blocked(10), blocked(130), run(250), blocked(370)], NOW, null).rodadasSeguidasTodasBloqueadas).toBe(2);
  });

  it('matérias barradas na triagem (fora das editorias, sem âncora) não contam: rodada só de filtro é neutra', () => {
    const filtro = (min: number) => run(min, { articles: 15, approved: 0, published: 0, blocked: 15, filtered: 15 });
    expect(factoryHealth([filtro(10), filtro(70), filtro(130), filtro(190)], NOW, null)).toMatchObject({ estado: 'ok', rodadasSeguidasTodasBloqueadas: 0 });
    // uma redigida e bloqueada entre as filtradas conta
    const mista = (min: number) => run(min, { articles: 5, approved: 0, published: 0, blocked: 5, filtered: 4 });
    expect(factoryHealth([mista(10), filtro(70), mista(130), mista(190)], NOW, null)).toMatchObject({ estado: 'alerta', rodadasSeguidasTodasBloqueadas: 3 });
    expect(parseRun(runDetail({ articles: 5, approved: 0, published: 0, blocked: 5, filtered: 4, halted: false }, null))).toMatchObject({ filtered: 4 });
  });

  it('orçamento do teto único: 80% alerta, 100% esgotado; sem leitura = null (não inventa)', () => {
    expect(factoryHealth([run(5)], NOW, { usedMicro: 40_000_000, capMicro: CAP })).toMatchObject({ estado: 'alerta', motivos: ['orcamento_alerta'], orcamento: { usadoPct: 80, situacao: 'alerta' } });
    expect(factoryHealth([run(5)], NOW, { usedMicro: 50_000_000, capMicro: CAP })).toMatchObject({ estado: 'alerta', motivos: ['orcamento_esgotado'], orcamento: { usadoPct: 100, situacao: 'esgotado' } });
    expect(factoryHealth([run(5)], NOW, null).orcamento).toBeNull();
  });

  it('pulo mais novo que a última rodada: pausada (200) ou alerta com o código (falha, configuração, portal); sem modelo também alerta', () => {
    expect(factoryHealth([skip(1, 'pausada'), run(30)], NOW, null)).toMatchObject({ estado: 'pausada', motivos: ['pausada'] });
    expect(httpStatusOf('pausada')).toBe(200);
    expect(factoryHealth([skip(1, 'falha'), run(30)], NOW, null)).toMatchObject({ estado: 'alerta', motivos: ['falha'] });
    expect(factoryHealth([run(1), skip(30, 'falha')], NOW, null).estado).toBe('ok'); // rodou depois do pulo
    expect(factoryHealth([run(1, { articles: 0, approved: 0, published: 0, reason: 'no_provider' })], NOW, null)).toMatchObject({ estado: 'alerta', motivos: ['sem_modelo'] });
    expect(httpStatusOf('indisponivel')).toBe(424);
  });

  it('publicação é sinal de vida: 21/12/2026 a sonda dizia atrasada e tudo_bloqueado com matérias no ar', () => {
    const pub = (min: number): FactoryEvent => ({ action: PUBLISHED_ACTION, at: ago(min), detail: 'no ar' });
    // rodadas interrompidas por verba há dias, e a rodada em curso publicando
    const paradas = [6, 8, 10].map((h) => run(h * 60, { articles: 2, approved: 0, published: 0, blocked: 2 }, 'budget_step_blocked'));
    expect(factoryHealth([...paradas, pub(5)], NOW, null)).toMatchObject({ rodadasSeguidasTodasBloqueadas: 0, ultimaPublicacaoEm: ago(5) });
    expect(factoryHealth([...paradas, pub(5)], NOW, null).motivos).not.toContain('atrasada');
    // publicou depois das rodadas bloqueadas: a sequência acabou
    expect(factoryHealth([blocked(10), blocked(70), blocked(130), pub(5)], NOW, null)).toMatchObject({ estado: 'ok', rodadasSeguidasTodasBloqueadas: 0 });
    // publicação antiga não esconde a Fábrica parada, nem bloqueio posterior a ela
    expect(factoryHealth([run(8 * 60), pub(6 * 60)], NOW, null).estado).toBe('atrasada');
    expect(factoryHealth([blocked(10), blocked(70), blocked(130), pub(200)], NOW, null).motivos).toEqual(['tudo_bloqueado']);
    // só aprovar não é publicar
    expect(factoryHealth([run(8 * 60), { action: APPROVED_ACTION, at: ago(1), detail: 'x' }], NOW, null).estado).toBe('atrasada');
  });

  it('só ações da Fábrica contam; datas inválidas são ignoradas', () => {
    expect(factoryHealth([{ action: 'collector.round', at: ago(1), detail: 'rodada boa; x' }, { action: RUN_ACTION, at: 'lixo', detail: runDetail({ articles: 0, approved: 0, published: 0, blocked: 0, halted: false }, null) }], NOW, null).estado).toBe('nunca');
  });
});

describe('isTriageBlock', () => {
  it('só not_relevant/unanchored contam como triagem', async () => {
    const { isTriageBlock } = await import('./editorial-autopilot');
    expect(isTriageBlock('bloqueio:not_relevant motivo=triagem título="x"')).toBe(true);
    expect(isTriageBlock('bloqueio:unanchored')).toBe(true);
    expect(isTriageBlock('bloqueio:unsupported_claim')).toBe(false);
    expect(isTriageBlock('bloqueio:unanchored,invalid_model_output')).toBe(false);
    expect(isTriageBlock(undefined)).toBe(false);
  });
});

describe('prazo do atrasada configurável (incidente de 10/12/2026)', () => {
  it('LN_FACTORY_STALE_AFTER_MIN muda o prazo; valor fora de 30 a 1440 ou vazio fica no padrão', async () => {
    const { staleAfterFromEnv } = await import('./factory-health');
    expect(staleAfterFromEnv({ LN_FACTORY_STALE_AFTER_MIN: '150' })).toBe(150 * 60_000);
    expect(staleAfterFromEnv({})).toBe(FACTORY_STALE_AFTER_MS);
    expect(staleAfterFromEnv({ LN_FACTORY_STALE_AFTER_MIN: '5' })).toBe(FACTORY_STALE_AFTER_MS);
    expect(staleAfterFromEnv({ LN_FACTORY_STALE_AFTER_MIN: 'x' })).toBe(FACTORY_STALE_AFTER_MS);
  });
  it('3 h sem rodada boa: ok no padrão de 5 h, atrasada com prazo de 150 min', () => {
    expect(factoryHealth([run(180)], NOW, null).estado).toBe('ok');
    expect(factoryHealth([run(180)], NOW, null, 150 * 60_000).estado).toBe('atrasada');
  });
});

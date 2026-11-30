import { describe, expect, it } from 'vitest';
import { regraPara, regraValida, regrasDoEnvelope, rotaReservada, type RegraRedirect } from '../app/(portal)/_lib/redirects';

describe('P53: redirecionamentos salvos no Studio aplicados pelo portal', () => {
  const regra = (over: Partial<RegraRedirect> = {}): RegraRedirect => ({ origem: '/antigo', destino: '/noticia/nova', codigo: 301, ...over });

  it('regra válida: caminho interno ou URL http(s), código 301/302', () => {
    expect(regraValida(regra())).toBe(true);
    expect(regraValida(regra({ destino: 'https://exemplo.example/x' }))).toBe(true);
    expect(regraValida(regra({ codigo: 302 }))).toBe(true);
  });

  it('descarta destino inseguro, laço, item malformado e rota reservada', () => {
    expect(regraValida(regra({ destino: 'javascript:alert(1)' }))).toBe(false);
    expect(regraValida(regra({ destino: 'pagina-relativa' }))).toBe(false);
    expect(regraValida(regra({ destino: '/antigo' }))).toBe(false);
    expect(regraValida(regra({ codigo: 307 as unknown as 301 }))).toBe(false);
    expect(regraValida(regra({ origem: '/studio/x' }))).toBe(false);
    expect(regraValida(regra({ origem: 'antigo' }))).toBe(false);
    expect(regraValida(null)).toBe(false);
  });

  it('aplica a regra do caminho; consulta exata tem prioridade; reservado nunca é interceptado', () => {
    const regras = [regra(), regra({ origem: '/antigo?de=news', destino: '/noticia/news' })];
    expect(regraPara({ pathname: '/antigo', search: '' }, regras)?.destino).toBe('/noticia/nova');
    expect(regraPara({ pathname: '/antigo', search: '?de=news' }, regras)?.destino).toBe('/noticia/news');
    expect(regraPara({ pathname: '/studio/antigo', search: '' }, regras)).toBeUndefined();
    expect(regraPara({ pathname: '/outra', search: '' }, regras)).toBeUndefined();
  });

  it('rota reservada e a própria consulta de redirects não passam pelo proxy (evita laço)', () => {
    expect(rotaReservada('/api/publico/site/redirects')).toBe(true);
    expect(rotaReservada('/_next/static/a.js')).toBe(true);
    expect(rotaReservada('/studio/agenda')).toBe(true);
    expect(rotaReservada('/agenda')).toBe(false);
  });

  it('ciclo entre duas (ou três) regras válidas não é aplicado: o navegador não gira', () => {
    const ciclo = [regra({ origem: '/a', destino: '/b' }), regra({ origem: '/b', destino: '/a' })];
    expect(regraPara({ pathname: '/a', search: '' }, ciclo)).toBeUndefined();
    expect(regraPara({ pathname: '/b', search: '' }, ciclo)).toBeUndefined();
    const tres = [regra({ origem: '/x', destino: '/y' }), regra({ origem: '/y', destino: '/z' }), regra({ origem: '/z', destino: '/x' })];
    expect(regraPara({ pathname: '/x', search: '' }, tres)).toBeUndefined();
    // cadeia sem ciclo continua valendo
    const cadeia = [regra({ origem: '/um', destino: '/dois' }), regra({ origem: '/dois', destino: '/tres' })];
    expect(regraPara({ pathname: '/um', search: '' }, cadeia)?.destino).toBe('/dois');
  });

  it('envelope público: só lista, e item malformado não derruba os demais', () => {
    expect(
      regrasDoEnvelope({ data: [regra(), { origem: '/x' }, null, regra({ origem: '/b', destino: '/c', codigo: 302 })] }).map((r) => r.origem),
    ).toEqual(['/antigo', '/b']);
    expect(regrasDoEnvelope({ data: 'nada' })).toEqual([]);
    expect(regrasDoEnvelope(null)).toEqual([]);
  });
});

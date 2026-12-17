import { describe, expect, it } from 'vitest';
import { casaFiltro, cidadeDoLocal, facetas, hrefFiltro, lerFiltro, lerLocal, mesDe } from '../app/(portal)/_lib/agenda-filtros';
import type { EventItem } from '../app/(portal)/_lib/types';

const ev = (over: Partial<EventItem>): EventItem => ({
  slug: 'e',
  title: 'E',
  startsAt: '2026-12-04',
  status: 'validado',
  ...over,
});

describe('P31: modalidade e cidade lidas do local publicado', () => {
  it('controle positivo: o local publicado define a classificação', () => {
    expect(lerLocal('São Paulo (MOCK)')).toEqual({ modalidade: 'presencial', cidade: 'São Paulo' });
    expect(lerLocal('São Paulo, SP')).toEqual({ modalidade: 'presencial', cidade: 'São Paulo', pais: 'Brasil' });
    expect(lerLocal('Rio de Janeiro - RJ')).toEqual({ modalidade: 'presencial', cidade: 'Rio de Janeiro', pais: 'Brasil' });
    expect(lerLocal('Online')).toEqual({ modalidade: 'online', declarado: true });
    expect(lerLocal('Ao vivo pelo YouTube')).toEqual({ modalidade: 'online', declarado: true });
    expect(lerLocal('https://evento.example/sala')).toEqual({ modalidade: 'online', declarado: true });
  });

  it('dado ausente não vira palpite: sem local, modalidade e cidade ficam indefinidas', () => {
    expect(lerLocal(undefined)).toEqual({});
    expect(lerLocal('   ')).toEqual({});
    expect(cidadeDoLocal('(só observação)')).toBeUndefined();
    expect(cidadeDoLocal('Sala 302, prédio A')).toBeUndefined();
  });

  it('local com o lugar antes da cidade: a cidade não é o primeiro trecho', () => {
    expect(cidadeDoLocal('Auditório, São Paulo')).toBe('São Paulo');
    expect(cidadeDoLocal('Hotel Fasano, Rio de Janeiro - RJ')).toBe('Rio de Janeiro');
    expect(cidadeDoLocal('São Paulo, SP')).toBe('São Paulo');
  });
});

describe('17/12: cidade e país dos locais reais da agenda (lugar do evento não vira cidade)', () => {
  it('cidade é o trecho antes do país ou da UF', () => {
    expect(lerLocal('Pro Magno Centro de Eventos, São Paulo, SP')).toEqual({ modalidade: 'presencial', cidade: 'São Paulo', pais: 'Brasil' });
    expect(lerLocal('Distrito Anhembi, São Paulo, SP')).toMatchObject({ cidade: 'São Paulo', pais: 'Brasil' });
    expect(lerLocal('RAI, Amsterdã, Holanda')).toMatchObject({ cidade: 'Amsterdã', pais: 'Holanda' });
    expect(lerLocal('Porte Versailles, Paris, França')).toMatchObject({ cidade: 'Paris', pais: 'França' });
    expect(lerLocal('Orlando, FL, Estados Unidos')).toMatchObject({ cidade: 'Orlando', pais: 'Estados Unidos' });
    expect(lerLocal('Nova York, Estados Unidos')).toMatchObject({ cidade: 'Nova York', pais: 'Estados Unidos' });
  });
  it('cidade-estado e complexos conhecidos', () => {
    expect(lerLocal('Marina Bay Sands, Cingapura')).toMatchObject({ cidade: 'Singapura', pais: 'Singapura' });
    expect(lerLocal('Singapura, Singapura')).toMatchObject({ cidade: 'Singapura', pais: 'Singapura' });
    expect(lerLocal('Baha Mar, Bahamas')).toMatchObject({ cidade: 'Nassau', pais: 'Bahamas' });
  });
  it('sem país nem UF, o país fica ausente (não é palpite)', () => {
    expect(lerLocal('Auditório, São Paulo')).toEqual({ modalidade: 'presencial', cidade: 'São Paulo' });
  });
  it('região: Brasil x exterior pelo país; sem país, só em "Todos"', () => {
    const l = [ev({ slug: 'br', country: 'Brasil' }), ev({ slug: 'us', country: 'Estados Unidos' }), ev({ slug: 'x' })];
    expect(l.filter((e) => casaFiltro(e, { regiao: 'brasil' })).map((e) => e.slug)).toEqual(['br']);
    expect(l.filter((e) => casaFiltro(e, { regiao: 'exterior' })).map((e) => e.slug)).toEqual(['us']);
    expect(facetas(l).regioes).toEqual(['brasil', 'exterior']);
    expect(hrefFiltro({}, { regiao: 'exterior' })).toBe('/agenda?regiao=exterior');
  });
});

describe('P31: filtro combina modalidade, cidade, mês e segmento', () => {
  const lista = [
    ev({ slug: 'sp', city: 'São Paulo', online: false, segments: ['mercado'], startsAt: '2026-12-04' }),
    ev({ slug: 'rj', city: 'Rio de Janeiro', online: false, segments: ['bancos'], startsAt: '2027-01-20' }),
    ev({ slug: 'web', online: true, segments: ['tech'], startsAt: '2026-12-11' }),
    ev({ slug: 'sem-dado', startsAt: '2026-11-30' }),
  ];

  it('cada filtro isola o que o dado declara; dado ausente fica só em "Todos"', () => {
    expect(lista.filter((e) => casaFiltro(e, {})).map((e) => e.slug)).toEqual(['sp', 'rj', 'web', 'sem-dado']);
    expect(lista.filter((e) => casaFiltro(e, { modalidade: 'online' })).map((e) => e.slug)).toEqual(['web']);
    expect(lista.filter((e) => casaFiltro(e, { modalidade: 'presencial' })).map((e) => e.slug)).toEqual(['sp', 'rj']);
    expect(lista.filter((e) => casaFiltro(e, { cidade: 'São Paulo' })).map((e) => e.slug)).toEqual(['sp']);
    expect(lista.filter((e) => casaFiltro(e, { mes: '2026-12' })).map((e) => e.slug)).toEqual(['sp', 'web']);
    expect(lista.filter((e) => casaFiltro(e, { segmento: 'bancos' })).map((e) => e.slug)).toEqual(['rj']);
    expect(lista.filter((e) => casaFiltro(e, { modalidade: 'presencial', mes: '2027-01' })).map((e) => e.slug)).toEqual(['rj']);
  });

  it('opções saem do dado existente, sem repetir', () => {
    const f = facetas(lista);
    expect(f.modalidades).toEqual(['presencial', 'online']);
    expect(f.cidades).toEqual(['Rio de Janeiro', 'São Paulo']);
    expect(f.meses).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(f.segmentos).toEqual(['bancos', 'mercado', 'tech']);
  });

  it('parâmetro desconhecido na URL é ignorado (não vira filtro arbitrário)', () => {
    const f = facetas(lista);
    expect(lerFiltro({ filtro: 'qualquer', cidade: 'Curitiba', mes: '2020-01', segmento: 'x' }, f)).toEqual({});
    expect(lerFiltro({ filtro: 'online', cidade: 'São Paulo' }, f)).toEqual({ modalidade: 'online', cidade: 'São Paulo' });
  });

  it('href troca um filtro e mantém os outros; vazio volta para /agenda', () => {
    expect(hrefFiltro({ modalidade: 'online' }, { cidade: 'São Paulo' })).toBe('/agenda?filtro=online&cidade=S%C3%A3o+Paulo');
    expect(hrefFiltro({ modalidade: 'online', cidade: 'São Paulo' }, { cidade: undefined })).toBe('/agenda?filtro=online');
    expect(hrefFiltro({ modalidade: 'online' }, { modalidade: undefined })).toBe('/agenda');
  });

  it('mês é o mês de início publicado, inclusive em ISO com hora', () => {
    expect(mesDe('2026-12-04')).toBe('2026-12');
    expect(mesDe('2026-01-31T22:00:00-03:00')).toBe('2026-01');
    expect(mesDe('sem data')).toBeUndefined();
  });
});

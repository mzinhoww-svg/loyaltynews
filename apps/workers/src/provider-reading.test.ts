import { describe, expect, it } from 'vitest';
import { providerReading } from './editorial-autopilot';

describe('DP-127: leitura via provedor no worker', () => {
  it('sem chave: nada é ligado', () => { expect(providerReading({})).toEqual({}); });
  it('com chave: TavilyReader e uma descoberta a cada 12 h por padrão', () => {
    const r = providerReading({ LN_TAVILY_API_KEY: 'tvly-teste' });
    expect(r.reader?.name).toBe('tavily');
    expect(r.collectorOptions).toEqual({ dp31DiscoverEveryMs: 12 * 3_600_000 });
  });
  it('LN_PROVEDOR_DESCOBERTA_H muda o intervalo; valor inválido volta a 12 h', () => {
    expect(providerReading({ LN_TAVILY_API_KEY: 'k', LN_PROVEDOR_DESCOBERTA_H: '24' }).collectorOptions?.dp31DiscoverEveryMs).toBe(24 * 3_600_000);
    expect(providerReading({ LN_TAVILY_API_KEY: 'k', LN_PROVEDOR_DESCOBERTA_H: 'x' }).collectorOptions?.dp31DiscoverEveryMs).toBe(12 * 3_600_000);
  });
});

import { describe, expect, it } from 'vitest';
import { providerChainFromEnv, providerChainLine } from './provider-reader';

describe('DP-127: cadeia de provedores do worker', () => {
  it('sem chave: nada', () => { expect(providerChainFromEnv({})).toBeUndefined(); expect(providerChainLine({})).toMatch(/desligada/); });
  it('só Tavily, só Firecrawl, ou os dois em cadeia (Tavily primeiro)', () => {
    expect(providerChainFromEnv({ LN_TAVILY_API_KEY: 't' })?.name).toBe('tavily');
    expect(providerChainFromEnv({ LN_FIRECRAWL_API_KEY: 'f' })?.name).toBe('firecrawl');
    expect(providerChainFromEnv({ LN_TAVILY_API_KEY: 't', LN_FIRECRAWL_API_KEY: 'f' })?.name).toBe('tavily>firecrawl');
    expect(providerChainLine({ LN_TAVILY_API_KEY: 't', LN_FIRECRAWL_API_KEY: 'f' })).toMatch(/Tavily > Firecrawl/);
    expect(providerChainFromEnv({ LN_TAVILY_API_KEY: 't', LN_FIRECRAWL_API_KEY: 'f', LN_EXA_API_KEY: 'e' })?.name).toBe('tavily>firecrawl>exa');
    expect(providerChainLine({ LN_TAVILY_API_KEY: 't', LN_FIRECRAWL_API_KEY: 'f', LN_EXA_API_KEY: 'e' })).toMatch(/Tavily > Firecrawl > Exa/);
  });
});

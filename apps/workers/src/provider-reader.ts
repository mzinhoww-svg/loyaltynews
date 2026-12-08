// DP-127 (proprietário, 07/12/2026): cadeia de serviços de leitura para páginas públicas que o coletor direto não alcança.
// Ordem: Tavily (LN_TAVILY_API_KEYS / LN_TAVILY_API_KEY), reserva Firecrawl (LN_FIRECRAWL_API_KEY), segunda reserva Exa (LN_EXA_API_KEY). Quando um serviço fica sem
// crédito (402/432/433) ou com a chave recusada, a cadeia passa para o próximo. Chaves só no ambiente do worker, nunca no repositório.
import { ChainedReader, ExaReader, FirecrawlReader, TavilyReader, parseExaKey, parseFirecrawlKey, parseTavilyKeys, type ReaderPort } from '@ln/editorial';

type Env = Record<string, string | undefined>;

export function providerChainFromEnv(env: Env): ReaderPort | undefined {
  const chain: ReaderPort[] = [];
  const tavily = parseTavilyKeys(env);
  if (tavily.length) chain.push(new TavilyReader({ apiKeys: tavily }));
  const firecrawl = parseFirecrawlKey(env);
  if (firecrawl) chain.push(new FirecrawlReader({ apiKey: firecrawl }));
  const exa = parseExaKey(env);
  if (exa) chain.push(new ExaReader({ apiKey: exa }));
  if (!chain.length) return undefined;
  return chain.length === 1 ? chain[0] : new ChainedReader(chain);
}

/** Linha de log da subida: quais serviços estão na cadeia (nunca as chaves). */
export function providerChainLine(env: Env): string {
  const names = [parseTavilyKeys(env).length ? 'Tavily' : '', parseFirecrawlKey(env) ? 'Firecrawl' : '', parseExaKey(env) ? 'Exa' : ''].filter(Boolean);
  return names.length ? `ligada (${names.join(' > ')}), descoberta a cada ${env.LN_PROVEDOR_DESCOBERTA_H ?? '12'} h por fonte` : 'desligada (sem chave de serviço no ambiente)';
}

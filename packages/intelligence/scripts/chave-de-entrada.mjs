/**
 * Chave de provedor para os scripts de leitura: SÓ por variável de ambiente definida por quem roda (parecer Security 112). Nenhum caminho
 * padrão, nenhum arquivo de chave lido. Sem a variável, o script para.
 */
export const NOMES_DE_CHAVE = Object.freeze({
  brightdata: 'LN_BRIGHTDATA_API_KEY', apify: 'LN_APIFY_API_TOKEN', scrapfly: 'LN_SCRAPFLY_API_KEY', zyte: 'LN_ZYTE_API_KEY', exa: 'LN_EXA_API_KEY',
});

/** Valor da variável (sem espaços); `undefined` quando não definida ou vazia. */
export function chaveDeEntrada(nome, env = process.env) {
  const v = typeof env[nome] === 'string' ? env[nome].trim() : '';
  return v || undefined;
}

/** Nomes pedidos que não vieram na entrada. */
export const chavesAusentes = (nomes, env = process.env) => [...new Set(nomes)].filter((n) => chaveDeEntrada(n, env) === undefined);

export const avisoDeChave = (nomes) => `defina ${nomes.join(', ')} no ambiente: a chave é recebida por entrada, o script não lê cofre nem arquivo de chave`;

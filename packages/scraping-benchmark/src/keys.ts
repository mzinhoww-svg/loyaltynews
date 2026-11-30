/**
 * Parecer 112 da Security (28/11/2026): nenhum script lê o cofre de agente nem tem caminho padrão para chave. A chave entra só por variável de ambiente
 * explícita, com os mesmos nomes do live-shadow-env: LN_<PROVEDOR>_API_KEY (Apify: LN_APIFY_API_TOKEN).
 */
export const keyEnvName = (secretRef: string): string => `LN_${secretRef.replace(/_\d+$/, '')}`;

export interface KeyOptions {
  /** Basta uma das chaves pedidas (scripts que pulam o provedor sem chave). Padrão: todas. */
  anyOf?: boolean;
  env?: Record<string, string | undefined>;
}

/**
 * Devolve o resolvedor de chaves. Sem a configuração pedida, lança ANTES de o script escrever ou chamar a rede.
 * Só responde pelas chaves pedidas; a mensagem leva nomes de variáveis, nunca valores.
 */
export function keysFromEnv(required: readonly string[], opts: KeyOptions = {}): (secretRef: string) => string | undefined {
  const env = opts.env ?? process.env;
  const secret = (ref: string): string | undefined => (required.includes(ref) ? env[keyEnvName(ref)]?.trim() || undefined : undefined);
  const missing = required.filter((ref) => !secret(ref));
  if (required.length && (opts.anyOf ? missing.length === required.length : missing.length > 0)) {
    throw new Error(`defina ${opts.anyOf ? 'ao menos uma de ' : ''}${missing.map(keyEnvName).join(', ')} no ambiente: o script não lê cofre nem arquivo de chave`);
  }
  return secret;
}

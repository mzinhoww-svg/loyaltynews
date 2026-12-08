// Erro e opções do transporte MCP por HTTP (públicos; o núcleo do transporte é interno: mcp-http-core.internal.ts).

export class McpHttpError extends Error {
  constructor(readonly reason: 'config_invalida' | 'http' | 'protocolo' | 'ferramenta_recusou' | 'resposta_nao_json' | 'tempo_esgotado') {
    super(`mcp-http: ${reason}`);
    this.name = 'McpHttpError';
  }
}

export interface McpHttpOptions {
  /** Endpoint do servidor MCP (HTTPS). */
  url: string;
  /** Token de acesso (Bearer). Segredo: vem do cofre; nunca logado. */
  token: string;
  fetchImpl?: typeof fetch;
  /** Prazo de cada requisição HTTP. Padrão 20 s. */
  timeoutMs?: number;
  protocolVersion?: string;
}

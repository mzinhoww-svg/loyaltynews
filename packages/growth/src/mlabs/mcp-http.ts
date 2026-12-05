import { readOnlyTransport, type McpTransport } from './live';
import { buildMcpHttpTransport } from './mcp-http-core.internal';
import type { McpHttpOptions } from './mcp-http-types';

export * from './mcp-http-types';

// Transporte MCP por HTTP (Streamable HTTP) SOMENTE LEITURA, para o servidor web ler as métricas do mLabs sem passar pelo OpenBot.
// Por construção só entrega ferramentas da lista de leitura (`readOnlyTransport` por fora): `prepare_media_upload`, `create_post` e
// qualquer escrita lançam ANTES de tocar a rede. A credencial entra por parâmetro (vinda do cofre/ambiente por quem chama), fica em
// campo privado e nunca aparece em erro, log ou retorno.
// NÃO VERIFICADO (nenhuma chamada foi feita a partir do servidor): se o mLabs aceita token estático no cabeçalho Authorization (a conexão
// do OpenBot usa login interativo), a versão do protocolo MCP que ele aceita e o formato de cada resposta. O protocolo implementado é o
// público: `initialize` → `notifications/initialized` → `tools/call`, resposta em JSON ou em SSE, resultado como texto JSON.

/**
 * Transporte MCP por HTTP que SÓ deixa passar ferramentas de leitura. Lança `McpHttpError('config_invalida')` se a URL não for HTTPS
 * (sem credencial embutida) ou se faltar o token.
 */
export function createReadOnlyMlabsMcpTransport(o: McpHttpOptions): McpTransport {
  return readOnlyTransport(buildMcpHttpTransport(o));
}

// G11: a decisão `remover_pessoa` da fila do titular (DP-38) aplica a supressão do domínio, e não só oculta a pessoa nas rotas públicas.
// `suppressPerson` marca a pessoa, apaga dados ampliados, rejeita alertas pendentes, tira das listas e grava as marcas (hashes) que
// bloqueiam nova ingestão. Roda no cliente da MESMA transação da decisão: se a supressão falha, a decisão não fica registrada.
import { openSubjectRequest, suppressPerson, type Db as IntelDb } from '@ln/intelligence';
import type { Db } from '@ln/auth';

/** `sem_alvo`: o pedido não aponta uma pessoa existente (nada foi suprimido; o Studio trata à mão). */
export type Supressao = 'aplicada' | 'sem_alvo';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O cliente da transação não é público na API do drizzle: o acesso é explícito e falha fechada (mesmo padrão do worker). */
function intelDbDaTransacao(tx: Db): IntelDb {
  const client = (tx as unknown as { session?: { client?: { query?: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> } } })
    .session?.client;
  if (!client || typeof client.query !== 'function') throw new Error('transação sem cliente PostgreSQL: a supressão precisa rodar na mesma transação');
  return { query: async <T,>(text: string, params?: unknown[]) => ({ rows: (await client.query!(text, params)).rows as T[] }) };
}

export async function suprimirPessoaDoPedido(tx: Db, pedido: { protocolo: string; alvoTipo: string | null; alvoId: string | null }, ator: string): Promise<Supressao> {
  const id = pedido.alvoId;
  if (pedido.alvoTipo !== 'pessoa' || !id || !UUID.test(id)) return 'sem_alvo';
  const db = intelDbDaTransacao(tx);
  const existe = await db.query('SELECT 1 FROM intelligence.person WHERE id = $1', [id]);
  if (!existe.rows[0]) return 'sem_alvo';
  const requestId = await openSubjectRequest(db, id, 'suppression', `fila do titular ${pedido.protocolo}`);
  await suppressPerson(db, requestId, id, ator);
  return 'aplicada';
}

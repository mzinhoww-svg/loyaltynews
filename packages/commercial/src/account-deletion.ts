// Exclusão de conta de anunciante. Só sai conta SEM vínculo: nada é apagado em cascata e nada é solto para a conta poder sair.
import { count, eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';

/** Tudo o que aponta para a conta. O teste confere esta lista contra as chaves estrangeiras do banco. */
export const ACCOUNT_LINKS = [
  { kind: 'contacts', table: schema.crmContacts, column: schema.crmContacts.contaId },
  { kind: 'leads', table: schema.crmLeads, column: schema.crmLeads.contaId },
  { kind: 'opportunities', table: schema.crmOpportunities, column: schema.crmOpportunities.contaId },
  { kind: 'campaigns', table: schema.campaigns, column: schema.campaigns.contaId },
  { kind: 'reservations', table: schema.adReservations, column: schema.adReservations.contaId },
  { kind: 'takeovers', table: schema.adTakeovers, column: schema.adTakeovers.contaId },
] as const;
export type AccountLink = (typeof ACCOUNT_LINKS)[number]['kind'];

export type AccountDeletion =
  | { result: 'deleted' }
  | { result: 'not_found' }
  /** Quantos registros de cada tipo seguram a conta (só os que existem; sem id nem dado deles). */
  | { result: 'linked'; links: Partial<Record<AccountLink, number>> };

/** Apaga UMA conta dentro da transação recebida. Reserva ou campanha cancelada também é vínculo (é histórico). */
export async function deleteAccountById(tx: Db, accountId: string): Promise<AccountDeletion> {
  // trava a linha: quem tentar criar um vínculo agora espera o fim desta transação
  const [account] = await tx.select({ id: schema.crmAccounts.id }).from(schema.crmAccounts).where(eq(schema.crmAccounts.id, accountId)).for('update');
  if (!account) return { result: 'not_found' };
  const links: Partial<Record<AccountLink, number>> = {};
  for (const l of ACCOUNT_LINKS) {
    const [row] = await tx.select({ n: count() }).from(l.table).where(eq(l.column, accountId));
    if (row?.n) links[l.kind] = row.n;
  }
  if (Object.keys(links).length) return { result: 'linked', links };
  await tx.delete(schema.crmAccounts).where(eq(schema.crmAccounts.id, accountId));
  return { result: 'deleted' };
}

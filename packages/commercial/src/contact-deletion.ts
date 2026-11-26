// Exclusão de contato direto de uma conta (LGPD). O contato é só a pessoa: a conta, as oportunidades e as campanhas ficam.
import { eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';

/** Apaga UM contato dentro da transação recebida. false quando não existe (nada muda). */
export async function deleteContactById(tx: Db, contactId: string): Promise<boolean> {
  const rows = await tx.delete(schema.crmContacts).where(eq(schema.crmContacts.id, contactId)).returning({ id: schema.crmContacts.id });
  return rows.length === 1;
}

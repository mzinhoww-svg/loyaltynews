// Sessões e aparelhos confiáveis em volta do 2º fator (M-2FA; pareceres 145 e 146, A1 e A2).
// A guarda decide `mfa` pelo USUÁRIO (two_factor_enabled), não pela sessão, e o Better Auth só troca a sessão que ativou: toda outra sessão aberta antes (só com a senha)
// passaria a valer como sessão com 2º fator, renovada a cada uso. Sem migração: o servidor apaga as linhas de auth_session (sem cookie cache, vale na requisição seguinte).
// "Aparelho confiável" (entrar sem código por 30 dias) não é recurso do produto: o handler recusa o pedido, ignora o cookie e apaga os registros.
import { and, eq, like, ne } from 'drizzle-orm';
import { schema } from '@ln/db';
import type { Auth } from './server';
import type { Db } from './types';

export async function twoFactorIsOn(db: Db, userId: string): Promise<boolean> {
  const [u] = await db.select({ on: schema.user.twoFactorEnabled }).from(schema.user).where(eq(schema.user.id, userId));
  return u?.on === true;
}

/** Apaga as sessões do usuário, menos a do token informado (null: apaga todas). Um só DELETE, sem limite de linhas. Devolve quantas caíram. */
export async function endSessions(db: Db, userId: string, keepToken: string | null): Promise<number> {
  const rows = await db
    .delete(schema.session)
    .where(and(eq(schema.session.userId, userId), keepToken ? ne(schema.session.token, keepToken) : undefined))
    .returning({ id: schema.session.id });
  return rows.length;
}

/** Apaga os registros `trust-device-*` da conta. Usar também em reset do 2º fator, recuperação, banimento, troca de papel e de senha. */
export async function forgetTrustedDevices(db: Db, userId: string): Promise<number> {
  const rows = await db
    .delete(schema.verification)
    .where(and(eq(schema.verification.value, userId), like(schema.verification.identifier, 'trust-device-%')))
    .returning({ id: schema.verification.id });
  return rows.length;
}

/** Desfaz uma ativação cuja limpeza falhou (falha fechada): sem 2º fator, nenhuma sessão vale como verificada; a pessoa ativa de novo. */
export async function undoEnrollment(db: Db, userId: string): Promise<void> {
  await db.update(schema.user).set({ twoFactorEnabled: false }).where(eq(schema.user.id, userId));
  await db.delete(schema.twoFactor).where(eq(schema.twoFactor.userId, userId));
}

/** true só se a sessão ainda existe e o dono NÃO tem 2º fator: a única situação em que a entrada pode entregar sessão só com a senha. */
export async function passwordOnlySessionHolds(db: Db, token: string): Promise<boolean> {
  const [row] = await db
    .select({ on: schema.user.twoFactorEnabled })
    .from(schema.session)
    .innerJoin(schema.user, eq(schema.session.userId, schema.user.id))
    .where(eq(schema.session.token, token));
  return row !== undefined && row.on !== true;
}

export async function dropSession(db: Db, token: string): Promise<void> {
  await db.delete(schema.session).where(eq(schema.session.token, token));
}

/** Token da sessão que a resposta entrega (o último Set-Cookie do cookie de sessão vence, como no navegador). Sem ele: null. */
export async function issuedSessionToken(auth: Auth, res: Response): Promise<string | null> {
  const name = (await auth.$context).authCookies.sessionToken.name;
  const raw = res.headers.getSetCookie().filter((c) => c.startsWith(`${name}=`)).at(-1)?.slice(name.length + 1).split(';')[0];
  return raw ? decodeURIComponent(raw).split('.')[0] || null : null;
}

/** A mesma requisição sem o cookie de "aparelho confiável": um registro antigo nunca dispensa o código. */
export async function withoutTrustedDeviceCookie(auth: Auth, request: Request): Promise<Request> {
  const name = (await auth.$context).createAuthCookie('trust_device').name;
  const parts = (request.headers.get('cookie') ?? '').split(';');
  const kept = parts.filter((c) => c.split('=')[0]!.trim() !== name);
  if (kept.length === parts.length) return request;
  const headers = new Headers(request.headers);
  headers.set('cookie', kept.join(';'));
  return new Request(request.url, { method: request.method, headers, body: await request.clone().text() });
}

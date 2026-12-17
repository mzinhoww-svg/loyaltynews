// Sessão persistente do Studio (17/12, pedido do dono: "o login precisa persistir"). Antes: cookie de 12 h contadas da ENTRADA, porque o Studio
// só lia a sessão no servidor (Set-Cookie descartado) e essa leitura gastava a renovação; o navegador apagava o cookie e pedia senha + código de novo.
// Agora: sessão de 30 dias que desliza com o uso. A leitura no servidor NÃO renova; quem renova é o GET /api/auth/get-session do navegador,
// que devolve o cookie com validade nova. Revogação continua imediata (sem cookie cache).
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';
import { schema } from '@ln/db';
import { createTestDb } from '@ln/db/testing';
import { createAuth, createAuthHandler, createStaffUser, sessionFromHeaders, SESSAO_SEGUNDOS, SESSAO_RENOVA_SEGUNDOS, type Db } from './index';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'senha-longa-de-teste-1';
let t: Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let auth: ReturnType<typeof createAuth>;
let handle: (r: Request) => Promise<Response>;

beforeAll(async () => {
  t = await createTestDb();
  db = t.db as unknown as Db;
  auth = createAuth({ db, secret: 'x'.repeat(40), baseURL: ORIGIN });
  handle = createAuthHandler({ auth, db, trustedProxyHops: 0 });
});
afterAll(async () => {
  await t.close();
});

const post = (path: string, body: unknown, cookie?: string) =>
  handle(new Request(`${ORIGIN}/api/auth${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }));
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c && !c.endsWith('=')).join('; ');
const sessionCookieHeader = (r: Response) => r.headers.getSetCookie().find((c) => c.startsWith('better-auth.session_token=') && !c.startsWith('better-auth.session_token=;'));
const maxAge = (setCookie: string | undefined) => Number(/Max-Age=(\d+)/i.exec(setCookie ?? '')?.[1] ?? NaN);

async function totp(raw: Uint8Array, cookie: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  try {
    return await post('/two-factor/verify-totp', { code: await createOTP(raw).totp() }, cookie);
  } finally {
    vi.useRealTimers();
  }
}

/** Entrada completa (senha + código), como o dono faz. Devolve a resposta do código e o cookie. */
async function entrarCom2fa() {
  const { id } = await createStaffUser(auth, { email: 'persiste@ln.test', name: 'Persiste', password: PASSWORD, role: 'admin' });
  const c0 = cookieOf(await post('/sign-in/email', { email: 'persiste@ln.test', password: PASSWORD }));
  const en = await post('/two-factor/enable', { password: PASSWORD }, c0);
  const raw = base32.decode(new URL(((await en.json()) as { totpURI: string }).totpURI).searchParams.get('secret')!.toUpperCase());
  expect((await totp(raw, c0)).status).toBe(200);
  // entrada de novo, agora com o 2º fator já ativo (o caso do dia a dia)
  const s = await post('/sign-in/email', { email: 'persiste@ln.test', password: PASSWORD });
  expect(((await s.json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBe(true);
  const r = await totp(raw, cookieOf(s));
  expect(r.status).toBe(200);
  return { id, r, cookie: cookieOf(r) };
}

/** Linha da sessão do cookie (o usuário tem outras: a da ativação do 2º fator). */
const linha = async (cookie: string) => {
  const token = decodeURIComponent(cookie.split('better-auth.session_token=')[1]!.split(';')[0]!).split('.')[0]!;
  return (await t.db.select().from(schema.session).where(eq(schema.session.token, token)))[0]!;
};

describe('sessão persistente do Studio', () => {
  it('a sessão vale 30 dias e renova a cada 1 dia de uso', () => {
    expect(SESSAO_SEGUNDOS).toBe(30 * 86_400);
    expect(SESSAO_RENOVA_SEGUNDOS).toBe(86_400);
  });

  it('entrada com o código entrega cookie de 30 dias (não some ao fechar o navegador nem em 12 h)', async () => {
    const { id, r, cookie } = await entrarCom2fa();
    expect(maxAge(sessionCookieHeader(r))).toBe(SESSAO_SEGUNDOS);
    const s = await linha(cookie);
    expect(s.expiresAt.getTime() - Date.now()).toBeGreaterThan(SESSAO_SEGUNDOS * 1000 - 60_000);

    // sessão com 1 dia e pouco de uso: está na hora de renovar
    const velho = new Date(Date.now() + (SESSAO_SEGUNDOS - SESSAO_RENOVA_SEGUNDOS - 60) * 1000);
    await t.db.update(schema.session).set({ expiresAt: velho }).where(eq(schema.session.id, s.id));

    // leitura no servidor (páginas e APIs do Studio): vale, mas NÃO gasta a renovação (o Set-Cookie dela se perderia)
    expect(await sessionFromHeaders(auth, new Headers({ cookie }))).toMatchObject({ userId: id, mfa: true });
    expect((await linha(cookie)).expiresAt.getTime()).toBe(velho.getTime());

    // o navegador chama /get-session: renova no banco e devolve o cookie com 30 dias de novo
    const g = await handle(new Request(`${ORIGIN}/api/auth/get-session`, { headers: { cookie, origin: ORIGIN } }));
    expect(g.status).toBe(200);
    expect(maxAge(sessionCookieHeader(g))).toBe(SESSAO_SEGUNDOS);
    expect((await linha(cookie)).expiresAt.getTime() - Date.now()).toBeGreaterThan(SESSAO_SEGUNDOS * 1000 - 60_000);
  });

  it('revogação continua valendo na hora (sem cookie cache)', async () => {
    const [s] = await t.db.select().from(schema.session);
    const cookieHdr = `better-auth.session_token=${encodeURIComponent(s!.token)}`;
    await t.db.delete(schema.session).where(eq(schema.session.id, s!.id));
    expect(await sessionFromHeaders(auth, new Headers({ cookie: cookieHdr }))).toBeNull();
  });
});

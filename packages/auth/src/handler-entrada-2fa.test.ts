// Junção M-2FA × correção da entrada (M-COMP2): na rota de entrada valem as duas proteções ao mesmo tempo — o pedido que chega à biblioteca é o
// remontado do que o app leu E vai sem o cookie de "aparelho confiável". Interno: o motivo está no parecer da Security.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';
import { eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import { createTestDb } from '@ln/db/testing';
import { createAuth, createAuthHandler, createStaffUser, sessionFromHeaders, type Db } from './index';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'senha-longa-de-teste-1';
const ERRADA = 'senha-errada-bem-longa-9';
let t: Awaited<ReturnType<typeof createTestDb>>;
let auth: ReturnType<typeof createAuth>;
let handle: (r: Request) => Promise<Response>;
let seq = 0;

beforeAll(async () => {
  t = await createTestDb();
  const db = t.db as unknown as Db;
  auth = createAuth({ db, secret: 'x'.repeat(40), baseURL: ORIGIN });
  handle = createAuthHandler({ auth, db, trustedProxyHops: 0 });
});
afterAll(async () => {
  await t.close();
});

type Envio = (r: Request) => Promise<Response>;
const pedir = (path: string, body: string, contentType: string, cookie?: string, h: Envio = handle) =>
  h(new Request(`${ORIGIN}/api/auth${path}`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': contentType, ...(cookie ? { cookie } : {}) }, body }));
const json = (path: string, body: unknown, cookie?: string, h: Envio = handle) => pedir(path, JSON.stringify(body), 'application/json', cookie, h);
const cookies = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]!).filter((c) => !c.endsWith('='));
const sessoes = async (userId: string) => (await t.db.select().from(schema.session).where(eq(schema.session.userId, userId))).length;
const pede2fa = async (r: Response) => ((await r.clone().json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect;

/** Conta com 2º fator ativo e um cookie de aparelho confiável válido, criado direto na biblioteca (como um pedido antigo criaria). */
async function comAparelhoConfiavel() {
  const email = `juncao-${++seq}@ln.test`;
  const { id } = await createStaffUser(auth, { email, name: `Junção ${seq}`, password: PASSWORD, role: 'admin' });
  const c0 = cookies(await json('/sign-in/email', { email, password: PASSWORD })).join('; ');
  const en = await json('/two-factor/enable', { password: PASSWORD }, c0);
  const raw = base32.decode(new URL(((await en.json()) as { totpURI: string }).totpURI).searchParams.get('secret')!.toUpperCase());
  const comRelogio = async (cookie: string, extra: Record<string, unknown>, h: Envio) => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    try {
      return await json('/two-factor/verify-totp', { code: await createOTP(raw).totp(), ...extra }, cookie, h);
    } finally {
      vi.useRealTimers();
    }
  };
  expect((await comRelogio(c0, {}, handle)).status).toBe(200);
  const desafio = cookies(await json('/sign-in/email', { email, password: PASSWORD })).join('; ');
  const marcado = await comRelogio(desafio, { trustDevice: true }, (r) => auth.handler(r));
  expect(marcado.status).toBe(200);
  const confianca = cookies(marcado).filter((c) => c.includes('trust_device')).join('; ');
  expect(confianca).not.toBe('');
  return { id, email, confianca };
}

describe('M-COMP2: entrada com pedido remontado e sem aparelho confiável', () => {
  it('controle: direto na biblioteca, o cookie dispensa o código', async () => {
    const u = await comAparelhoConfiavel();
    const r = await json('/sign-in/email', { email: u.email, password: PASSWORD }, u.confianca, (q) => auth.handler(q));
    expect(await pede2fa(r)).toBeUndefined();
  });

  it('pela rota do app, JSON com charset e o cookie: o código continua sendo pedido e não há sessão', async () => {
    const u = await comAparelhoConfiavel();
    const antes = await sessoes(u.id);
    const r = await pedir('/sign-in/email', JSON.stringify({ email: u.email, password: PASSWORD }), 'application/json; charset=utf-8', u.confianca);
    expect(r.status).toBe(200);
    expect(await pede2fa(r)).toBe(true);
    expect(await sessionFromHeaders(auth, new Headers({ cookie: cookies(r).join('; ') }))).toBeNull();
    expect(await sessoes(u.id)).toBe(antes);
  });

  it('pela rota do app, com o cookie: a biblioteca confere o mesmo e-mail que o app leu e contou no limite', async () => {
    const u = await comAparelhoConfiavel();
    const antes = await sessoes(u.id);
    const corpo = JSON.stringify({ email: 'isca@ln.test', password: ERRADA, z: `&email=${encodeURIComponent(u.email)}&password=${encodeURIComponent(PASSWORD)}&fim=` });
    const r = await pedir('/sign-in/email', corpo, 'application/json; x=application/x-www-form-urlencoded', u.confianca);
    expect(r.status).toBe(401);
    expect(cookies(r)).toEqual([]);
    expect(await sessoes(u.id)).toBe(antes);
  });

  // Com a versão instalada da biblioteca as respostas não distinguem o pedido remontado do original: por isso confere-se o pedido ENTREGUE a ela.
  it('o pedido entregue à biblioteca é o remontado (tipo e corpo normalizados) e já sem o cookie de aparelho confiável', async () => {
    const u = await comAparelhoConfiavel();
    const entregues: Request[] = [];
    const espiao: Envio = (q) => {
      entregues.push(q.clone());
      return auth.handler(q);
    };
    const h = createAuthHandler({ auth: { ...auth, handler: espiao }, db: t.db as unknown as Db, trustedProxyHops: 0 });
    const enviado = JSON.stringify({ email: u.email, password: PASSWORD }, null, 2);
    const r = await pedir('/sign-in/email', enviado, 'Application/JSON; charset=utf-8', `${u.confianca}; outro=1`, h);
    expect(await pede2fa(r)).toBe(true);
    expect(entregues).toHaveLength(1);
    const q = entregues[0]!;
    expect(q.headers.get('content-type')).toBe('application/json');
    expect(await q.text()).toBe(JSON.stringify({ email: u.email, password: PASSWORD }));
    expect(q.headers.get('cookie')).toContain('outro=1');
    expect(q.headers.get('cookie')).not.toContain('trust_device');
  });

  it('falha fechada: outro formato com o cookie é recusado e conta bloqueada continua bloqueada', async () => {
    const u = await comAparelhoConfiavel();
    const antes = await sessoes(u.id);
    const outro = await pedir('/sign-in/email', new URLSearchParams({ email: u.email, password: PASSWORD }).toString(), 'application/x-www-form-urlencoded', u.confianca);
    expect(outro.status).toBe(415);
    for (let i = 0; i < 5; i++) expect((await json('/sign-in/email', { email: u.email, password: ERRADA }, u.confianca)).status).toBe(401);
    const bloqueada = await json('/sign-in/email', { email: u.email, password: PASSWORD }, u.confianca);
    expect(bloqueada.status).toBe(429);
    expect(cookies(bloqueada)).toEqual([]);
    expect(await sessoes(u.id)).toBe(antes);
  });
});

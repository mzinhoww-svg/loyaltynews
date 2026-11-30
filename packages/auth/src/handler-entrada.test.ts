// Parecer 159 do Security, L1 e L4: o limite de tentativas tem de valer sobre o mesmo pedido que a biblioteca de autenticação lê.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';
import { schema } from '@ln/db';
import { createTestDb } from '@ln/db/testing';
import { createAuth, createAuthHandler, createStaffUser } from './index';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'senha-longa-de-teste-1';
const ERRADA = 'senha-errada-bem-longa-9';
let t: Awaited<ReturnType<typeof createTestDb>>;
let auth: ReturnType<typeof createAuth>;
let handle: (r: Request) => Promise<Response>;
let seq = 0;

beforeAll(async () => {
  t = await createTestDb();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = t.db as any;
  auth = createAuth({ db, secret: 'x'.repeat(40), baseURL: ORIGIN });
  handle = createAuthHandler({ auth, db, trustedProxyHops: 0 });
});
afterAll(async () => {
  await t.close();
});

const post = (path: string, body: string, contentType: string | null, cookie?: string) => {
  const headers = new Headers({ origin: ORIGIN, ...(cookie ? { cookie } : {}) });
  if (contentType) headers.set('content-type', contentType);
  // corpo em bytes: sem content-type declarado, o Request não inventa um
  return handle(new Request(`${ORIGIN}/api/auth${path}`, { method: 'POST', headers, body: new TextEncoder().encode(body) }));
};
const json = (path: string, body: unknown, cookie?: string) => post(path, JSON.stringify(body), 'application/json', cookie);
const entrar = (email: string, password: string) => json('/sign-in/email', { email, password });
/** Corpo que é JSON para quem lê JSON e formulário para quem segue o content-type. */
const duplo = (email: string, password: string) => JSON.stringify({ z: `&email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}&fim=` });
const cookies = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]!).filter((c) => !c.endsWith('='));
const sessoes = async (userId: string) => (await t.db.select().from(schema.session).where(eq(schema.session.userId, userId))).length;

async function pessoa() {
  const email = `entrada-${++seq}@ln.test`;
  const { id } = await createStaffUser(auth, { email, name: `Entrada ${seq}`, password: PASSWORD, role: 'editor' });
  return { id, email };
}
async function bloqueada() {
  const u = await pessoa();
  for (let i = 0; i < 5; i++) expect((await entrar(u.email, ERRADA)).status).toBe(401);
  expect((await entrar(u.email, PASSWORD)).status).toBe(429);
  return u;
}
const comRelogioParado = async <T>(fn: () => Promise<T>): Promise<T> => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  try {
    return await fn();
  } finally {
    vi.useRealTimers();
  }
};
async function ativada() {
  const u = await pessoa();
  const sessao = cookies(await entrar(u.email, PASSWORD)).join('; ');
  const enable = await json('/two-factor/enable', { password: PASSWORD }, sessao);
  const raw = base32.decode(new URL(((await enable.json()) as { totpURI: string }).totpURI).searchParams.get('secret')!.toUpperCase());
  const verify = await comRelogioParado(async () => json('/two-factor/verify-totp', { code: await createOTP(raw).totp() }, sessao));
  expect(verify.status).toBe(200);
  return { ...u, raw };
}
/** Cookie do desafio emitido por uma entrada com a senha certa. */
async function desafio(email: string): Promise<string> {
  const c = cookies(await entrar(email, PASSWORD)).find((x) => x.includes('two_factor='));
  expect(c).toBeDefined();
  return c!;
}

describe('L1: login só em JSON, com o pedido remontado do que foi lido', () => {
  it('corpo com dois sentidos não passa do limite: 415 em todas, sem sessão', async () => {
    const u = await pessoa();
    const status: number[] = [];
    for (let i = 0; i < 8; i++) status.push((await post('/sign-in/email', duplo(u.email, `${ERRADA}-${i}`), 'application/x-www-form-urlencoded')).status);
    status.push((await post('/sign-in/email', duplo(u.email, PASSWORD), 'application/x-www-form-urlencoded')).status);
    expect(status).toEqual(Array(9).fill(415));
    expect(await sessoes(u.id)).toBe(0);
  });

  it('conta já bloqueada não entra por outro formato', async () => {
    const u = await bloqueada();
    const r = await post('/sign-in/email', duplo(u.email, PASSWORD), 'application/x-www-form-urlencoded');
    expect(r.status).toBe(415);
    expect(cookies(r)).toEqual([]);
    expect(await sessoes(u.id)).toBe(0);
  });

  it.each([
    'application/x-www-form-urlencoded',
    'multipart/form-data; boundary=x',
    'text/plain',
    'application/ld+json',
    'application/json, application/x-www-form-urlencoded',
    'text/plain; a=application/x-www-form-urlencoded',
    null,
  ])('content-type %s é recusado mesmo com JSON válido no corpo', async (tipo) => {
    const u = await pessoa();
    const r = await post('/sign-in/email', JSON.stringify({ email: u.email, password: PASSWORD }), tipo);
    expect(r.status).toBe(415);
    expect(await sessoes(u.id)).toBe(0);
  });

  it('parâmetro depois de application/json não muda o leitor: o corpo duplo conta como JSON, sem e-mail', async () => {
    const u = await pessoa();
    const r = await post('/sign-in/email', duplo(u.email, PASSWORD), 'application/json; x=application/x-www-form-urlencoded');
    expect(r.status).toBe(400);
    expect(await sessoes(u.id)).toBe(0);
  });

  it.each([[null], [[]], ['texto'], [{}], [{ email: 'a@ln.test' }], [{ password: PASSWORD }], [{ email: ['a@ln.test'], password: PASSWORD }], [{ email: 'a@ln.test', password: 123 }]])(
    'corpo %j: 400 sem chegar à biblioteca',
    async (corpo) => {
      const r = await json('/sign-in/email', corpo);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { error?: { code?: string } }).error?.code).toBe('INVALID_REQUEST');
    },
  );

  it('controle: JSON (com charset) entra e a conta continua limitada a 5 erros', async () => {
    const u = await pessoa();
    const ok = await post('/sign-in/email', JSON.stringify({ email: u.email, password: PASSWORD }), 'Application/JSON; charset=utf-8');
    expect(ok.status).toBe(200);
    expect(await sessoes(u.id)).toBe(1);
    await bloqueada();
  });
});

describe('L4: o limite do código do 2º fator lê o cookie como a biblioteca', () => {
  const formas: Array<[string, (c: string) => string]> = [
    ['normal (controle)', (c) => c],
    ['valor entre aspas', (c) => `${c.slice(0, c.indexOf('='))}="${c.slice(c.indexOf('=') + 1)}"`],
    ['espaço antes do =', (c) => `${c.slice(0, c.indexOf('='))} =${c.slice(c.indexOf('=') + 1)}`],
    ['tabulação e outro cookie na frente', (c) => `outro=1;\t${c.slice(0, c.indexOf('='))}\t=\t${c.slice(c.indexOf('=') + 1)}`],
  ];

  it.each(formas)('%s: 5 códigos errados e o 6º é barrado, mesmo trocando de desafio', async (_nome, forma) => {
    const u = await ativada();
    const status: number[] = [];
    for (let i = 0; i < 5; i++) status.push((await json('/two-factor/verify-totp', { code: '000000' }, forma(await desafio(u.email)))).status);
    const sexto = await desafio(u.email);
    const antes = await sessoes(u.id);
    const certo = await comRelogioParado(async () => json('/two-factor/verify-totp', { code: await createOTP(u.raw).totp() }, forma(sexto)));
    // 000000 pode coincidir com o código do momento uma vez em um milhão; o que importa é o 6º
    expect(status).toEqual(Array(5).fill(401));
    expect(certo.status).toBe(429);
    expect(await sessoes(u.id)).toBe(antes);
  });

  it('controle: com aspas, o código certo antes do limite continua entrando', async () => {
    const u = await ativada();
    const c = formas[1]![1](await desafio(u.email));
    const r = await comRelogioParado(async () => json('/two-factor/verify-totp', { code: await createOTP(u.raw).totp() }, c));
    expect(r.status).toBe(200);
  });
});

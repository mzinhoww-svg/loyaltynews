// M-2FA (pareceres 145 e 146): a guarda decide `mfa` pelo USUÁRIO (two_factor_enabled). Sem limpeza no servidor, uma sessão aberta só com a senha, antes do 2º fator,
// passava a valer como sessão com 2º fator (lia o Studio e desligava o próprio 2º fator), e um "aparelho confiável" entrava sem código. Tudo aqui passa pela API.
import { randomUUID } from 'node:crypto';
import { and, eq, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';
import { schema } from '@ln/db';
import { createTestDb } from '@ln/db/testing';
import { authorize, changeOwnPassword, createAuth, createAuthHandler, createStaffUser, sessionFromHeaders, type Db } from './index';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'senha-longa-de-teste-1';
let t: Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let auth: ReturnType<typeof createAuth>;
let handle: (r: Request) => Promise<Response>;
let seq = 0;

beforeAll(async () => {
  t = await createTestDb();
  db = t.db as unknown as Db;
  auth = createAuth({ db, secret: 'x'.repeat(40), baseURL: ORIGIN });
  handle = createAuthHandler({ auth, db, trustedProxyHops: 0 });
});
afterAll(async () => {
  await t.close();
});

const req = (path: string, body: unknown, cookie?: string) =>
  new Request(`${ORIGIN}/api/auth${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c && !c.endsWith('=')).join('; ');
const cab = (cookie: string) => new Headers({ cookie });
const sessoes = async (userId: string) => (await t.db.select().from(schema.session).where(eq(schema.session.userId, userId))).length;
const doisFatores = async (userId: string) => (await t.db.select().from(schema.user).where(eq(schema.user.id, userId)))[0]!.twoFactorEnabled === true;
const confiaveis = async (userId: string) =>
  (await t.db.select().from(schema.verification).where(and(eq(schema.verification.value, userId), like(schema.verification.identifier, 'trust-device-%')))).length;
const trilha = async (action: string, userId?: string) =>
  (await t.db.select().from(schema.auditLog)).filter((a) => a.action === action && (!userId || a.resourceId === userId));
const semDono = (userId: string) => ({ id: randomUUID(), userId, token: randomUUID(), createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000) });
const registroConfiavel = (userId: string) => ({ id: randomUUID(), identifier: `trust-device-${randomUUID()}`, value: userId, expiresAt: new Date(Date.now() + 3_600_000) });

async function usuario() {
  const email = `s2fa-${++seq}@ln.test`;
  const { id } = await createStaffUser(auth, { email, name: `Sessão ${seq}`, password: PASSWORD, role: 'admin' });
  return { id, email };
}
const senha = (email: string, cookie?: string, h = handle) => h(req('/sign-in/email', { email, password: PASSWORD }, cookie));
async function entrar(email: string) {
  const r = await senha(email);
  expect(r.status).toBe(200);
  return cookieOf(r);
}
/** Começa a ativação pela sessão dada e devolve o segredo bruto. */
async function iniciarAtivacao(cookie: string) {
  const en = await handle(req('/two-factor/enable', { password: PASSWORD }, cookie));
  expect(en.status).toBe(200);
  const { totpURI } = (await en.json()) as { totpURI: string };
  return base32.decode(new URL(totpURI).searchParams.get('secret')!.toUpperCase());
}
/** Gera e verifica o código com o relógio (só Date) parado: nunca cai na virada da janela de 30 s. */
async function verificar(raw: Uint8Array, cookie: string, opts: { errado?: boolean; extra?: Record<string, unknown>; h?: (r: Request) => Promise<Response> } = {}) {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  try {
    const certo = await createOTP(raw).totp();
    const code = opts.errado ? (certo === '000000' ? '111111' : '000000') : certo;
    return await (opts.h ?? handle)(req('/two-factor/verify-totp', { code, ...opts.extra }, cookie));
  } finally {
    vi.useRealTimers();
  }
}
/** Usuário com 2º fator ativo e uma sessão completa. */
async function ativado() {
  const u = await usuario();
  const c0 = await entrar(u.email);
  const raw = await iniciarAtivacao(c0);
  const r = await verificar(raw, c0);
  expect(r.status).toBe(200);
  return { ...u, raw, cookie: cookieOf(r) };
}

describe('M-2FA: ativação encerra as sessões anteriores, no servidor', () => {
  it('sessão antiga não lê o Studio nem desliga o 2º fator; só vale a sessão que a ativação emitiu', async () => {
    const u = await usuario();
    const antiga = await entrar(u.email);
    const ativadora = await entrar(u.email);
    const r = await verificar(await iniciarAtivacao(ativadora), ativadora);
    expect(r.status).toBe(200);

    expect(await sessionFromHeaders(auth, cab(antiga))).toBeNull();
    await expect(authorize(auth, cab(antiga), 'materias', 'read')).rejects.toMatchObject({ reason: 'NO_SESSION' });
    expect((await handle(req('/two-factor/disable', { password: PASSWORD }, antiga))).status).toBe(401);
    expect(await doisFatores(u.id)).toBe(true);
    expect(await sessionFromHeaders(auth, cab(ativadora))).toBeNull();

    await expect(authorize(auth, cab(cookieOf(r)), 'materias', 'read')).resolves.toMatchObject({ userId: u.id, mfa: true });
    expect(await sessoes(u.id)).toBe(1);
    const linhas = await trilha('sessao.revogada_na_ativacao_2fa', u.id);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.detalhe).toEqual({ usuario: u.id, ativado: true, encerradas: 1 });
  });

  it('todas as sessões antigas caem, mesmo acima de 100, e os aparelhos confiáveis também; os de outra pessoa ficam', async () => {
    const u = await usuario();
    const outra = await usuario();
    const daOutra = await entrar(outra.email);
    const ativadora = await entrar(u.email);
    await t.db.insert(schema.session).values(Array.from({ length: 150 }, () => semDono(u.id)));
    await t.db.insert(schema.verification).values([registroConfiavel(u.id), registroConfiavel(outra.id)]);
    const r = await verificar(await iniciarAtivacao(ativadora), ativadora);
    expect(r.status).toBe(200);
    expect(await sessoes(u.id)).toBe(1);
    expect(await confiaveis(u.id)).toBe(0);
    expect(await confiaveis(outra.id)).toBe(1);
    expect(await sessionFromHeaders(auth, cab(cookieOf(r)))).toMatchObject({ userId: u.id, mfa: true });
    expect(await sessionFromHeaders(auth, cab(daOutra))).toMatchObject({ userId: outra.id });
  });

  it('código errado não ativa; as outras sessões só de senha caem antes da conferência (falha fechada) e a que está ativando continua', async () => {
    const u = await usuario();
    const antiga = await entrar(u.email);
    const ativadora = await entrar(u.email);
    const raw = await iniciarAtivacao(ativadora);
    const r = await verificar(raw, ativadora, { errado: true });
    expect(r.ok).toBe(false);
    expect(await doisFatores(u.id)).toBe(false);
    expect(await sessionFromHeaders(auth, cab(antiga))).toBeNull();
    expect(await sessionFromHeaders(auth, cab(ativadora))).toMatchObject({ userId: u.id, mfa: false });
    expect((await verificar(raw, ativadora)).status).toBe(200);
  });

  it('entrada normal com o 2º fator ativo não derruba o outro aparelho, e repetir o código numa sessão completa também não', async () => {
    const u = await ativado();
    const desafio = await senha(u.email);
    const segundo = await verificar(u.raw, cookieOf(desafio));
    expect(segundo.status).toBe(200);
    expect(await sessionFromHeaders(auth, cab(u.cookie))).toMatchObject({ mfa: true });
    expect(await sessionFromHeaders(auth, cab(cookieOf(segundo)))).toMatchObject({ mfa: true });
    expect((await verificar(u.raw, u.cookie)).status).toBe(200);
    expect(await sessionFromHeaders(auth, cab(cookieOf(segundo)))).toMatchObject({ mfa: true });
  });

  it('reativação depois de um reset, concluída por um desafio pendente (sem sessão): as sessões só de senha caem do mesmo jeito', async () => {
    const u = await ativado();
    const desafio = cookieOf(await senha(u.email));
    // reset do 2º fator por fora da API (o que um administrador ou a recuperação fazem)
    await t.db.update(schema.user).set({ twoFactorEnabled: false }).where(eq(schema.user.id, u.id));
    await t.db.delete(schema.twoFactor).where(eq(schema.twoFactor.userId, u.id));
    await t.db.delete(schema.session).where(eq(schema.session.userId, u.id));
    const antiga = await entrar(u.email);
    const ativadora = await entrar(u.email);
    const raw = await iniciarAtivacao(ativadora);
    const r = await verificar(raw, desafio);
    if (await doisFatores(u.id)) {
      expect(await sessionFromHeaders(auth, cab(antiga))).toBeNull();
      expect(await sessionFromHeaders(auth, cab(ativadora))).toBeNull();
      expect(await sessoes(u.id)).toBeLessThanOrEqual(1);
    } else {
      expect(r.ok).toBe(false);
      expect(await sessionFromHeaders(auth, cab(antiga))).toMatchObject({ mfa: false });
    }
  });

  it('desligar o 2º fator encerra as outras sessões e apaga os aparelhos confiáveis; senha errada não encerra nada', async () => {
    const u = await ativado();
    const outro = cookieOf(await verificar(u.raw, cookieOf(await senha(u.email))));
    await t.db.insert(schema.verification).values(registroConfiavel(u.id));
    expect((await handle(req('/two-factor/disable', { password: 'senha-errada-123' }, u.cookie))).status).toBe(400);
    expect(await sessionFromHeaders(auth, cab(outro))).toMatchObject({ mfa: true });
    expect(await confiaveis(u.id)).toBe(1);
    const r = await handle(req('/two-factor/disable', { password: PASSWORD }, u.cookie));
    expect(r.status).toBe(200);
    expect(await sessionFromHeaders(auth, cab(outro))).toBeNull();
    expect(await sessoes(u.id)).toBe(1);
    expect(await sessionFromHeaders(auth, cab(cookieOf(r)))).toMatchObject({ mfa: false });
    expect(await confiaveis(u.id)).toBe(0);
    expect(await trilha('sessao.revogada_na_desativacao_2fa', u.id)).toHaveLength(1);
  });
});

describe('M-2FA: aparelho confiável não existe', () => {
  it('trustDevice é recusado na verificação por código e por código de recuperação, sem criar sessão nem registro', async () => {
    const u = await ativado();
    for (const extra of [{ trustDevice: true }, { trustDevice: 'true' }, { trustDevice: 1 }]) {
      const r = await verificar(u.raw, cookieOf(await senha(u.email)), { extra });
      expect(r.status, JSON.stringify(extra)).toBe(400);
      expect(cookieOf(r)).toBe('');
    }
    const backup = await handle(req('/two-factor/verify-backup-code', { code: 'aaaa-bbbb', trustDevice: true }, cookieOf(await senha(u.email))));
    expect(backup.status).toBe(400);
    expect(((await backup.json()) as { error?: { code?: string } }).error?.code).toBe('TRUST_DEVICE_NOT_ALLOWED');
    const formulario = await handle(
      new Request(`${ORIGIN}/api/auth/two-factor/verify-totp`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: ORIGIN, cookie: cookieOf(await senha(u.email)) }, body: 'code=000000&trustDevice=true' }),
    );
    expect(formulario.status).toBe(400);
    expect(await confiaveis(u.id)).toBe(0);
    const falso = await verificar(u.raw, cookieOf(await senha(u.email)), { extra: { trustDevice: false } });
    expect(falso.status).toBe(200);
  });

  it('um registro de aparelho confiável que já exista não dispensa o código (controle: sem o handler do app, dispensa)', async () => {
    const u = await ativado();
    // cria o registro como um pedido antigo criaria: direto no Better Auth, sem o handler do app
    const desafio = cookieOf(await senha(u.email));
    const marcado = await verificar(u.raw, desafio, { extra: { trustDevice: true }, h: (r) => auth.handler(r) });
    expect(marcado.status).toBe(200);
    const confianca = cookieOf(marcado).split('; ').filter((c) => c.includes('trust_device')).join('; ');
    expect(confianca).not.toBe('');
    const controle = await senha(u.email, confianca, (r) => auth.handler(r));
    expect(((await controle.clone().json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBeUndefined();
    const renovado = cookieOf(controle).split('; ').filter((c) => c.includes('trust_device')).join('; ') || confianca;

    const pelaApi = await senha(u.email, renovado);
    expect(pelaApi.status).toBe(200);
    expect(((await pelaApi.clone().json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBe(true);
    expect(await sessionFromHeaders(auth, cab(cookieOf(pelaApi)))).toBeNull();
  });

  it('trocar a senha apaga os aparelhos confiáveis', async () => {
    const u = await ativado();
    await t.db.insert(schema.verification).values(registroConfiavel(u.id));
    const nova = 'outra-senha-longa-de-teste-2';
    const r = await changeOwnPassword({ auth, db, headers: new Headers({ cookie: u.cookie, origin: ORIGIN }), ip: null }, { atual: PASSWORD, nova, confirmacao: nova });
    expect(r.status).toBe(200);
    expect(await confiaveis(u.id)).toBe(0);
  });
});

describe('M-2FA: corrida entre entrada e ativação', () => {
  /** Handler do app cujo Better Auth roda `no meio` depois de criar a sessão da entrada e antes de o app devolvê-la. */
  const comPausa = (noMeio: () => Promise<void>) => {
    let usado = false;
    const lento = new Proxy(auth, {
      get(alvo, p) {
        if (p !== 'handler') return Reflect.get(alvo, p) as unknown;
        return async (r: Request) => {
          const res = await alvo.handler(r);
          if (!usado) {
            usado = true;
            await noMeio();
          }
          return res;
        };
      },
    });
    return createAuthHandler({ auth: lento, db, trustedProxyHops: 0 });
  };

  it('a ativação termina enquanto a entrada responde: a sessão da entrada não é entregue nem fica no banco', async () => {
    const u = await usuario();
    const ativadora = await entrar(u.email);
    const raw = await iniciarAtivacao(ativadora);
    let ativacao = 0;
    const r = await senha(u.email, undefined, comPausa(async () => void (ativacao = (await verificar(raw, ativadora)).status)));
    expect(ativacao).toBe(200);
    expect(r.status).toBe(409);
    expect(r.headers.getSetCookie()).toEqual([]);
    expect(await sessoes(u.id)).toBe(1);
  });

  it('a sessão gravada DEPOIS da limpeza (o 2º fator já aparece ativo) é apagada e recusada', async () => {
    const u = await usuario();
    const h = comPausa(async () => void (await t.db.update(schema.user).set({ twoFactorEnabled: true }).where(eq(schema.user.id, u.id))));
    const r = await senha(u.email, undefined, h);
    expect(r.status).toBe(409);
    expect(r.headers.getSetCookie()).toEqual([]);
    expect(await sessoes(u.id)).toBe(0);
    expect(await trilha('login.recusado_2fa_mudou')).not.toHaveLength(0);
  });
});

describe('M-2FA: falha fechada', () => {
  /** Banco que falha na n-ésima remoção de auth_session. */
  const bancoQueFalha = (naRemocao: number) => {
    let n = 0;
    return new Proxy(db, {
      get(alvo, p) {
        const v = Reflect.get(alvo, p) as unknown;
        if (p === 'delete') {
          return (tabela: unknown) => {
            if (tabela === schema.session && ++n === naRemocao) throw new Error('falha injetada na limpeza');
            return (v as (x: unknown) => unknown).call(alvo, tabela);
          };
        }
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(alvo) : v;
      },
    });
  };

  it('limpeza falha ANTES da verificação: nada é ativado', async () => {
    const u = await usuario();
    const antiga = await entrar(u.email);
    const ativadora = await entrar(u.email);
    const raw = await iniciarAtivacao(ativadora);
    await expect(verificar(raw, ativadora, { h: createAuthHandler({ auth, db: bancoQueFalha(1), trustedProxyHops: 0 }) })).rejects.toThrow('falha injetada');
    expect(await doisFatores(u.id)).toBe(false);
    expect(await sessionFromHeaders(auth, cab(antiga))).toMatchObject({ mfa: false });
  });

  it('limpeza falha DEPOIS da ativação: a ativação é desfeita, nenhuma sessão vale como verificada e dá para ativar de novo', async () => {
    const u = await usuario();
    const ativadora = await entrar(u.email);
    const raw = await iniciarAtivacao(ativadora);
    // sessão que nasce entre a limpeza de antes e a de depois
    await t.db.insert(schema.session).values(semDono(u.id));
    const h = createAuthHandler({ auth, db: bancoQueFalha(2), trustedProxyHops: 0 });
    await expect(verificar(raw, ativadora, { h })).rejects.toThrow('falha injetada');
    expect(await doisFatores(u.id)).toBe(false);
    expect(await t.db.select().from(schema.twoFactor).where(eq(schema.twoFactor.userId, u.id))).toHaveLength(0);
    const denovo = await entrar(u.email);
    expect(await sessionFromHeaders(auth, cab(denovo))).toMatchObject({ mfa: false });
    expect((await verificar(await iniciarAtivacao(denovo), denovo)).status).toBe(200);
  });
});

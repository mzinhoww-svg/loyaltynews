// LN 2027, Fase 3: tokens, senha e assinatura do descadastro da Conta LN. Só no servidor (usa node:crypto).
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Newsletter } from './conta';

export const novoToken = (): string => randomBytes(32).toString('base64url');
export const hashToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');
export const tokenValido = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{40,60}$/.test(t);

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 } as const;
export function hashSenha(senha: string): string {
  const sal = randomBytes(16);
  const dk = scryptSync(senha, sal, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${sal.toString('base64url')}$${dk.toString('base64url')}`;
}
export function confereSenha(senha: string, guardado: string | null | undefined): boolean {
  const p = (guardado ?? '').split('$');
  if (p.length !== 6 || p[0] !== 'scrypt') return false;
  const [N, r, pp] = [Number(p[1]), Number(p[2]), Number(p[3])];
  const sal = Buffer.from(p[4]!, 'base64url');
  const esperado = Buffer.from(p[5]!, 'base64url');
  const dk = scryptSync(senha, sal, esperado.length, { N, r, p: pp });
  return dk.length === esperado.length && timingSafeEqual(dk, esperado);
}

function segredo(env: Record<string, string | undefined>): string {
  const s = env.LN_CONTA_SEGREDO || env.BETTER_AUTH_SECRET || '';
  if (s.length < 32) throw new Error('segredo da Conta LN ausente (LN_CONTA_SEGREDO ou BETTER_AUTH_SECRET)');
  return s;
}

/** Token de descadastro em um clique: leitor + newsletter (ou "alertas") assinados. Não expira (o link vai em todo e-mail). */
export type AlvoDescadastro = Newsletter | 'alertas';
export function tokenDescadastro(leitorId: string, alvo: AlvoDescadastro, env: Record<string, string | undefined> = process.env): string {
  const corpo = `${leitorId}.${alvo}`;
  const mac = createHmac('sha256', segredo(env)).update(`descadastro\0${corpo}`).digest('base64url');
  return `${Buffer.from(corpo).toString('base64url')}.${mac}`;
}
export function lerTokenDescadastro(t: unknown, env: Record<string, string | undefined> = process.env): { leitorId: string; alvo: AlvoDescadastro } | null {
  if (typeof t !== 'string' || t.length > 300) return null;
  const [c, mac] = t.split('.');
  if (!c || !mac) return null;
  const corpo = Buffer.from(c, 'base64url').toString('utf8');
  const esperado = createHmac('sha256', segredo(env)).update(`descadastro\0${corpo}`).digest('base64url');
  const a = Buffer.from(mac), b = Buffer.from(esperado);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const m = /^([0-9a-f-]{36})\.(the_loyal|the_loyal_pro|alertas)$/.exec(corpo);
  return m ? { leitorId: m[1]!, alvo: m[2] as AlvoDescadastro } : null;
}

/** Código de entrada de 6 dígitos (WhatsApp). */
export const novoCodigo = (): string => String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, '0');
/** Hash do código ligado ao telefone (HMAC com o segredo da conta): o mesmo código para outro telefone não confere. */
export function hashCodigo(telefone: string, codigo: string, env: Record<string, string | undefined> = process.env): string {
  return createHmac('sha256', segredo(env)).update(`codigo\0${telefone}\0${codigo}`).digest('hex');
}
export function confereCodigo(telefone: string, codigo: string, guardado: string, env: Record<string, string | undefined> = process.env): boolean {
  const a = Buffer.from(hashCodigo(telefone, codigo, env)), b = Buffer.from(guardado);
  return a.length === b.length && timingSafeEqual(a, b);
}

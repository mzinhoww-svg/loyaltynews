// Alertas do Market Data (UX, fase A): o leitor pede aviso quando um par de transferência voltar. Só registra o pedido; NADA é enviado
// (a entrega de e-mail segue desligada; a primeira mensagem futura será a confirmação). Atrás de portalFormularios, como a The Loyal:
// público e sem sessão, limite por IP, honeypot `site`, resposta sempre igual (202), e-mail e par/limiar como únicos dados.
//   POST /api/publico/alertas          { email, par?, minimo?, consentimento: true }  par = endereço (livelo-smiles) ou "todos"
//   POST /api/publico/alertas/cancelar { email }                                      apaga todos os alertas do e-mail
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { acquireAttempt } from '@ln/auth';
import { schema } from '@ln/db';
import { pairKeyFromSlug } from '@ln/intelligence';
import { formulariosAtivos } from '@/lib/portal-formularios';
import { HttpError, json, newId, readBody, type RouteCtx, type RouteFn } from './http';

export const CONSENTIMENTO_ALERTAS = 'alertas-v1-2026-12-08';

const Email = z.string().trim().toLowerCase().email().max(320);
const Pedido = z.object({
  email: Email,
  par: z.string().trim().max(60).optional(),
  minimo: z.number().int().min(1).max(500).optional(),
  consentimento: z.literal(true),
  site: z.string().max(200).optional(),
}).strict();
const Cancelamento = z.object({ email: Email, site: z.string().max(200).optional() }).strict();

async function portao(c: RouteCtx, chave: string): Promise<void> {
  if (!formulariosAtivos()) throw new HttpError(404, 'NOT_FOUND', 'Recurso não encontrado.');
  if (c.ip) {
    const gate = await acquireAttempt(c.deps.db, 'form', `${chave}:${c.ip}`, c.deps.now());
    if (!gate.allowed) throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Tente novamente mais tarde.');
  }
}

export const criarAlerta: RouteFn = async (req, c) => {
  await portao(c, 'alertas');
  const b = await readBody(req, Pedido);
  if (b.site) return json({ status: 'recebido' }, 202);
  const par = !b.par || b.par === 'todos' ? '*' : pairKeyFromSlug(b.par);
  if (!par) throw new HttpError(400, 'BAD_REQUEST', 'Par inválido.');
  const now = c.deps.now();
  const t = schema.marketAlerts;
  await c.deps.db.insert(t)
    .values({ id: newId(), email: b.email, pairKey: par, minBonus: b.minimo ?? null, consentimentoEm: now, consentimentoVersao: CONSENTIMENTO_ALERTAS, criadoEm: now })
    .onConflictDoUpdate({ target: [t.email, t.pairKey], set: { minBonus: b.minimo ?? null, consentimentoEm: now, consentimentoVersao: CONSENTIMENTO_ALERTAS } });
  return json({ status: 'recebido' }, 202);
};

export const cancelarAlertas: RouteFn = async (req, c) => {
  await portao(c, 'alertas-cancelar');
  const b = await readBody(req, Cancelamento);
  if (b.site) return json({ status: 'recebido' }, 202);
  await c.deps.db.delete(schema.marketAlerts).where(eq(schema.marketAlerts.email, b.email));
  return json({ status: 'recebido' }, 202);
};

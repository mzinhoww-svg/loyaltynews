// Inscrição na The Loyal (DP-132): o leitor assina no portal e NADA é enviado ainda (a entrega, flag theLoyal, segue desligada).
// Atrás de portalFormularios (formulários públicos, DP-57): desligada, as rotas respondem 404. Público e sem sessão: limite por IP,
// honeypot `site` e resposta sempre igual (202 "recebido"), para a rota não revelar se um e-mail já está inscrito.
//   POST /api/publico/the-loyal           { email, nome?, consentimento: true }  grava ou renova o consentimento
//   POST /api/publico/the-loyal/cancelar  { email }                              apaga a inscrição (descadastro)
// Minimização (LGPD): só e-mail e nome opcional; sem IP nem navegador gravados. Quando a entrega ligar, cada inscrição recebe antes
// um e-mail de confirmação (dupla confirmação).
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { acquireAttempt } from '@ln/auth';
import { schema } from '@ln/db';
import { formulariosAtivos } from '@/lib/portal-formularios';
import { HttpError, json, newId, readBody, type RouteCtx, type RouteFn } from './http';

/** Versão do texto de consentimento mostrado no formulário (muda quando o texto mudar). */
export const CONSENTIMENTO_THE_LOYAL = 'the-loyal-v1-2026-12-08';

const Email = z.string().trim().toLowerCase().email().max(320);
const Inscricao = z.object({
  email: Email,
  nome: z.string().trim().max(120).optional(),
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

export const inscreverTheLoyal: RouteFn = async (req, c) => {
  await portao(c, 'the-loyal');
  const b = await readBody(req, Inscricao);
  if (b.site) return json({ status: 'recebido' }, 202); // honeypot: finge sucesso, descarta
  const now = c.deps.now();
  const t = schema.newsletterSubscribers;
  const nome = b.nome || null;
  await c.deps.db
    .insert(t)
    .values({ id: newId(), email: b.email, nome, consentimentoEm: now, consentimentoVersao: CONSENTIMENTO_THE_LOYAL, criadoEm: now })
    .onConflictDoUpdate({ target: t.email, set: { nome, consentimentoEm: now, consentimentoVersao: CONSENTIMENTO_THE_LOYAL } });
  return json({ status: 'recebido' }, 202);
};

export const cancelarTheLoyal: RouteFn = async (req, c) => {
  await portao(c, 'the-loyal-cancelar');
  const b = await readBody(req, Cancelamento);
  if (b.site) return json({ status: 'recebido' }, 202);
  await c.deps.db.delete(schema.newsletterSubscribers).where(eq(schema.newsletterSubscribers.email, b.email));
  return json({ status: 'recebido' }, 202);
};

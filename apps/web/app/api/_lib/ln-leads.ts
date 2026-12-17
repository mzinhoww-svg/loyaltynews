// LN 2027, Fases 4 e 5: peças comuns de webinars, estudos, fornecedores e Pro.
// - Lead: um registro por origem + alvo + e-mail (repetir atualiza e soma "vezes"); funciona sem a Conta LN e leva o leitor
//   quando há sessão. O consentimento ao patrocinador guarda o texto e a versão exibidos.
// - Exportação: CSV; para o patrocinador SÓ quem consentiu; toda exportação fica registrada (ln_lead_exportacoes, só cresce).
// - Acesso Pro: decisão do dono (17/12) é dar grátis para formar base. Com planosPagos desligada, qualquer leitor da Conta LN
//   tem acesso Pro; ligada, só quem tem assinatura ativa (por leitor ou e-mail). Sempre conferido no servidor.
import { and, desc, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { acquireAttempt, type Db } from '@ln/auth';
import { schema } from '@ln/db';
import { textoPatrocinador } from '@/lib/ln/conta';
import { HttpError, newId, type RouteCtx } from './http';
import { leitorDaSessao, tokenDoCookie, type Leitor } from './ln-conta';

const LD = schema.lnLeads;
const EX = schema.lnLeadExportacoes;
const AS = schema.lnAssinaturas;
const B = schema.lnBrands;

export const ORIGENS_LEAD = ['webinar', 'estudo', 'fornecedor', 'pro_interesse'] as const;
export type OrigemLead = (typeof ORIGENS_LEAD)[number];

/** Campos comuns dos formulários (validação do servidor). `site` é a armadilha de robô (campo escondido). */
export const CamposLead = z.object({
  nome: z.string().trim().min(2, 'Informe seu nome.').max(120),
  email: z.string().trim().toLowerCase().email('Confira o e-mail. Ele precisa ter o formato nome@dominio.com.').max(320),
  empresa: z.string().trim().max(120).optional().transform((v) => v || null),
  cargo: z.string().trim().max(120).optional().transform((v) => v || null),
  telefone: z.string().trim().max(40).optional().transform((v) => v || null),
  consentimento_patrocinador: z.boolean().optional().default(false),
  site: z.string().max(200).optional(),
});
export type CamposLead = z.infer<typeof CamposLead>;

/** Limite de formulário por IP e por e-mail (10 tentativas na janela do acquireAttempt). */
export async function limiteFormulario(c: RouteCtx, chave: string, sujeito: string | null): Promise<void> {
  if (!sujeito) return;
  const g = await acquireAttempt(c.deps.db, 'form', `${chave}:${sujeito}`, c.deps.now(), 10);
  if (!g.allowed) throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Tente novamente mais tarde.');
}

/** Leitor da sessão, se houver (sem exigir). Nunca derruba o formulário. */
export async function leitorOpcional(req: Request, c: RouteCtx): Promise<Leitor | null> {
  try {
    return await leitorDaSessao(c.deps.db, tokenDoCookie(req.headers.get('cookie')), c.deps.now());
  } catch {
    return null;
  }
}

/** Nome da marca patrocinadora (para o texto do consentimento) ou null. */
export async function nomePatrocinador(db: Db, brandId: string | null | undefined): Promise<string | null> {
  if (!brandId) return null;
  const [m] = await db.select({ nome: B.officialName }).from(B).where(eq(B.id, brandId)).limit(1);
  return m?.nome ?? null;
}

/**
 * Grava (ou atualiza) o lead. Se o alvo tem patrocinador e a pessoa marcou o consentimento, guarda o texto exibido
 * (textoPatrocinador com o nome da marca) e a versão. Sem patrocinador, o consentimento é ignorado.
 */
export async function registrarLead(
  db: Db,
  dados: { origem: OrigemLead; alvoId?: string; leitorId?: string | null; patrocinadorBrandId?: string | null; mensagem?: string | null; interesses?: string[] } & Omit<CamposLead, 'site'>,
  agora: Date,
): Promise<{ id: string; novo: boolean; consentiu: boolean }> {
  const alvoId = dados.origem === 'pro_interesse' ? '' : (dados.alvoId ?? '');
  if (dados.origem !== 'pro_interesse' && !alvoId) throw new Error('lead sem alvo');
  const patrocinador = await nomePatrocinador(db, dados.patrocinadorBrandId);
  const consentiu = Boolean(dados.consentimento_patrocinador && patrocinador);
  const termo = consentiu ? textoPatrocinador(patrocinador!) : null;
  const valores = {
    leitorId: dados.leitorId ?? null, nome: dados.nome, empresa: dados.empresa ?? null, cargo: dados.cargo ?? null, telefone: dados.telefone ?? null,
    mensagem: dados.mensagem ?? null, interesses: dados.interesses ?? [],
    patrocinadorBrandId: patrocinador ? dados.patrocinadorBrandId! : null,
    consentimentoPatrocinador: consentiu, consentimentoTexto: termo?.texto ?? null, consentimentoVersao: termo?.versao ?? null,
  };
  const [r] = await db.insert(LD)
    .values({ id: newId(), origem: dados.origem, alvoId, email: dados.email, ...valores, criadoEm: agora, atualizadoEm: agora })
    .onConflictDoUpdate({
      target: [LD.origem, LD.alvoId, LD.email],
      set: { ...valores, leitorId: sql`coalesce(excluded.leitor_id, ${LD.leitorId})`, vezes: sql`${LD.vezes} + 1`, atualizadoEm: agora, excluidoEm: null },
    })
    .returning({ id: LD.id, vezes: LD.vezes });
  return { id: r!.id, novo: r!.vezes === 1, consentiu };
}

export type LinhaLead = typeof LD.$inferSelect;

/** Leads de um alvo (mais recentes primeiro), sem os anonimizados. */
export async function leadsDoAlvo(db: Db, origem: OrigemLead, alvoId: string): Promise<LinhaLead[]> {
  return db.select().from(LD).where(and(eq(LD.origem, origem), eq(LD.alvoId, origem === 'pro_interesse' ? '' : alvoId), isNull(LD.excluidoEm))).orderBy(desc(LD.criadoEm));
}

/** Totais por alvo: inscritos e quantos consentiram ao patrocinador (para os relatórios do Studio). */
export async function totaisDoAlvo(db: Db, origem: OrigemLead, alvoId: string): Promise<{ total: number; comConsentimento: number }> {
  const [r] = await db.select({
    total: sql<number>`count(*)::int`,
    comConsentimento: sql<number>`count(*) filter (where ${LD.consentimentoPatrocinador})::int`,
  }).from(LD).where(and(eq(LD.origem, origem), eq(LD.alvoId, origem === 'pro_interesse' ? '' : alvoId), isNull(LD.excluidoEm)));
  return { total: r?.total ?? 0, comConsentimento: r?.comConsentimento ?? 0 };
}

const cel = (v: unknown): string => {
  const s = v == null ? '' : v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.join('; ') : String(v);
  // Evita fórmula no Excel (CSV injection) e escapa aspas.
  const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",;\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};

/**
 * CSV dos leads do alvo. paraPatrocinador = true filtra SÓ quem consentiu (e nunca inclui telefone nem mensagem interna).
 * Registra a exportação (ator, quantidade, destino) antes de devolver.
 */
export async function exportarLeads(
  db: Db,
  args: { origem: OrigemLead; alvoId: string; atorId: string; paraPatrocinador: boolean },
  agora: Date,
): Promise<{ csv: string; quantidade: number }> {
  const todos = await leadsDoAlvo(db, args.origem, args.alvoId);
  const linhas = args.paraPatrocinador ? todos.filter((l) => l.consentimentoPatrocinador) : todos;
  const cab = args.paraPatrocinador
    ? ['nome', 'email', 'empresa', 'cargo', 'consentiu_em', 'texto_do_consentimento']
    : ['nome', 'email', 'empresa', 'cargo', 'telefone', 'mensagem', 'interesses', 'consentiu_patrocinador', 'vezes', 'criado_em', 'atualizado_em'];
  const corpo = linhas.map((l) => (args.paraPatrocinador
    ? [l.nome, l.email, l.empresa, l.cargo, l.atualizadoEm, l.consentimentoTexto]
    : [l.nome, l.email, l.empresa, l.cargo, l.telefone, l.mensagem, l.interesses, l.consentimentoPatrocinador ? 'sim' : 'não', l.vezes, l.criadoEm, l.atualizadoEm]
  ).map(cel).join(','));
  await db.insert(EX).values({ id: newId(), origem: args.origem, alvoId: args.origem === 'pro_interesse' ? '' : args.alvoId, atorId: args.atorId, paraPatrocinador: args.paraPatrocinador, quantidade: linhas.length, criadoEm: agora });
  return { csv: '\uFEFF' + [cab.join(','), ...corpo].join('\r\n') + '\r\n', quantidade: linhas.length };
}

/** Resposta de download do CSV (no-store). */
export function respostaCsv(csv: string, nome: string): Response {
  return new Response(csv, {
    status: 200,
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${nome.replace(/[^a-z0-9._-]/gi, '-')}"`, 'cache-control': 'no-store' },
  });
}

/** Cobrança ligada? Por decisão do dono (17/12) fica desligada: tudo grátis para formar base. */
export const cobrancaLigada = (c: Pick<RouteCtx, 'deps'>) => c.deps.flags.planosPagos === true;

/**
 * Acesso Pro do leitor (sempre no servidor). Cobrança desligada: qualquer leitor ativo da Conta LN tem acesso (grátis).
 * Ligada: precisa de assinatura ativa e vigente, pelo leitor ou pelo e-mail dele.
 */
export async function temAcessoPro(db: Db, leitor: Leitor | null, agora: Date, cobranca: boolean): Promise<boolean> {
  if (!leitor || leitor.excluidoEm) return false;
  if (!cobranca) return true;
  const alvo = leitor.email ? or(eq(AS.leitorId, leitor.id), eq(AS.email, leitor.email)) : eq(AS.leitorId, leitor.id);
  const [a] = await db.select({ id: AS.id }).from(AS)
    .where(and(alvo, eq(AS.status, 'ativa'), sql`${AS.inicio} <= ${agora}`, or(isNull(AS.fim), gt(AS.fim, agora)))).limit(1);
  return Boolean(a);
}

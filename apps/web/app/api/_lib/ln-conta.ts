// LN 2027, Fase 3 (DP-139): API da Conta LN do leitor. Flag lnConta desligada = 404 em tudo.
// Sessão do leitor SEPARADA da do Studio: cookie ln_leitor (httpOnly, SameSite=Lax), tabela ln_leitor_sessoes. A sessão do Studio
// (Better Auth) não abre a conta e a do leitor não abre o Studio. Escritas exigem o próprio site (Origin) e JSON, menos o descadastro
// em um clique (List-Unsubscribe-Post chega do provedor de e-mail, sem Origin; vale pelo token assinado).
// NADA é enviado: o e-mail do link mágico fica retido (ln_email_saida, sem token). Fora de produção a resposta traz o link para teste.
// Dado pessoal nunca vai a log: erros saem só com código.
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { acquireAttempt, releaseAttempt, type Db } from '@ln/auth';
import { schema } from '@ln/db';
import {
  AREAS, COOKIE_LEITOR, FINALIDADES, FINALIDADE_DA_NEWSLETTER, LINK_MINUTOS, NEWSLETTERS, PERFIS, SESSAO_DIAS, TEXTOS_CONSENTIMENTO,
  aceitou, consentimentosVigentes, destinoSeguro, proximaEtapa,
  type Finalidade, type OrigemConsentimento, type Perfil,
} from '@/lib/ln/conta';
import { confereCodigo, confereSenha, hashCodigo, hashSenha, hashToken, lerTokenDescadastro, novoCodigo, novoToken, tokenValido } from '@/lib/ln/conta-segredos';
import { digitosDoTelefone, formasNoWhatsapp, formatarTelefone, normalizarTelefone } from '@/lib/ln/telefone';
import { gatewayAtual } from './whatsapp-gateway';
import { TIPOS_CAMPANHA } from '@/lib/ln/campanhas';
import { HttpError, exigirEscritaDoProprioSite, json, newId, readBody, type RouteCtx, type RouteFn } from './http';

const L = schema.lnLeitores;
const S = schema.lnLeitorSessoes;
const K = schema.lnLeitorLinks;
const F = schema.lnFavoritos;
const A = schema.lnAlertas;
const C = schema.lnConsentimentos;
const P = schema.lnPrograms;
const E = schema.lnEmailSaida;
const Q = schema.lnLeitorCodigos;
const W = schema.lnWhatsappSaida;
const CODIGO_MINUTOS = 10;
const CODIGO_TENTATIVAS = 5;

export const contaAtiva = (c: RouteCtx) => c.deps.flags.lnConta === true;
const naoEncontrado = () => new HttpError(404, 'NOT_FOUND', 'Recurso não encontrado.');
const naoAutenticado = () => new HttpError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');

const Email = z.string().trim().toLowerCase().email().max(320);
const Senha = z.string().min(12).max(128);
/** Texto opcional: vazio vira null (apaga); AUSENTE continua undefined (não mexe no que já está salvo). */
const TextoOpc = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => (v === undefined ? undefined : v ? v : null));

function portao(req: Request, c: RouteCtx, escrita = true): void {
  if (!contaAtiva(c)) throw naoEncontrado();
  if (escrita) exigirEscritaDoProprioSite(req);
}

async function limite(c: RouteCtx, chave: string, sujeito: string | null): Promise<void> {
  if (!sujeito) return;
  const g = await acquireAttempt(c.deps.db, 'form', `${chave}:${sujeito}`, c.deps.now(), 10);
  if (!g.allowed) throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Tente novamente mais tarde.');
}

/** Só fora da produção (APP_ENV diferente de production): o link volta na resposta para teste, já que nada é enviado. */
export const mostraLinkDeTeste = (env: Record<string, string | undefined> = process.env) => env.APP_ENV !== 'production';

function cookieSessao(token: string | null, agora: Date): string {
  const seguro = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  if (!token) return `${COOKIE_LEITOR}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${seguro}`;
  const exp = new Date(agora.getTime() + SESSAO_DIAS * 86_400_000);
  return `${COOKIE_LEITOR}=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${exp.toUTCString()}; Max-Age=${SESSAO_DIAS * 86_400}${seguro}`;
}

export function tokenDoCookie(cabecalho: string | null): string | null {
  for (const parte of (cabecalho ?? '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === COOKIE_LEITOR) { const t = v.join('='); return tokenValido(t) ? t : null; }
  }
  return null;
}

export type Leitor = typeof L.$inferSelect;

/** Leitor da sessão (cookie ln_leitor) ou null. Usado também pelas páginas do portal. */
export async function leitorDaSessao(db: Db, token: string | null, agora: Date): Promise<Leitor | null> {
  if (!token) return null;
  const [r] = await db.select({ l: L }).from(S).innerJoin(L, eq(L.id, S.leitorId))
    .where(and(eq(S.tokenHash, hashToken(token)), isNull(S.revogadaEm), gt(S.expiraEm, agora), isNull(L.excluidoEm))).limit(1);
  return r?.l ?? null;
}

async function exigirLeitor(req: Request, c: RouteCtx): Promise<Leitor> {
  const l = await leitorDaSessao(c.deps.db, tokenDoCookie(req.headers.get('cookie')), c.deps.now());
  if (!l) throw naoAutenticado();
  return l;
}

async function abrirSessao(db: Db, leitorId: string, agora: Date): Promise<string> {
  const token = novoToken();
  await db.insert(S).values({ id: newId(), leitorId, tokenHash: hashToken(token), criadaEm: agora, expiraEm: new Date(agora.getTime() + SESSAO_DIAS * 86_400_000) });
  return token;
}

async function registrarSaida(db: Db, leitorId: string | null, modelo: typeof E.$inferInsert['modelo'], agora: Date): Promise<void> {
  await db.insert(E).values({ id: newId(), leitorId, modelo, estado: 'retido', criadoEm: agora });
}

// ---------------------------------------------------------------- entrar

const PedidoLink = z.object({ email: Email, destino: z.string().max(300).optional(), site: z.string().max(200).optional() }).strict();

/** POST /api/publico/conta/entrar — pede o link mágico. Resposta igual exista ou não a conta (não revela cadastro). */
export const pedirLink: RouteFn = async (req, c) => {
  portao(req, c);
  await limite(c, 'conta-link-ip', c.ip);
  const b = await readBody(req, PedidoLink);
  if (b.site) return json({ status: 'recebido' }, 202);
  await limite(c, 'conta-link-email', b.email);
  const agora = c.deps.now();
  const db = c.deps.db;
  let [l] = await db.select().from(L).where(eq(L.email, b.email)).limit(1);
  if (!l) [l] = await db.insert(L).values({ id: newId(), email: b.email, etapa: 1, criadoEm: agora, atualizadoEm: agora }).returning();
  const token = novoToken();
  await db.insert(K).values({ tokenHash: hashToken(token), leitorId: l!.id, destino: destinoSeguro(b.destino), criadoEm: agora, expiraEm: new Date(agora.getTime() + LINK_MINUTOS * 60_000) });
  await registrarSaida(db, l!.id, 'link_magico', agora);
  const corpo: Record<string, string> = { status: 'recebido' };
  if (mostraLinkDeTeste()) corpo.link_de_teste = `/conta/entrar/link?t=${token}`;
  return json(corpo, 202);
};

const Consumo = z.object({ token: z.string().max(100) }).strict();

/** POST /api/publico/conta/link — usa o link (15 min, uso único), abre a sessão. GET do link só mostra um botão (robôs de e-mail não gastam). */
export const usarLink: RouteFn = async (req, c) => {
  portao(req, c);
  await limite(c, 'conta-usar-ip', c.ip);
  const b = await readBody(req, Consumo);
  if (!tokenValido(b.token)) throw new HttpError(400, 'LINK_INVALIDO', 'Este link não vale mais. Peça um novo.');
  const agora = c.deps.now();
  const db = c.deps.db;
  const [k] = await db.update(K).set({ usadoEm: agora })
    .where(and(eq(K.tokenHash, hashToken(b.token)), isNull(K.usadoEm), gt(K.expiraEm, agora))).returning();
  if (!k) throw new HttpError(400, 'LINK_INVALIDO', 'Este link não vale mais. Peça um novo.');
  const [l] = await db.update(L).set({ confirmadoEm: agora, atualizadoEm: agora }).where(and(eq(L.id, k.leitorId), isNull(L.excluidoEm))).returning();
  if (!l) throw new HttpError(400, 'LINK_INVALIDO', 'Este link não vale mais. Peça um novo.');
  const token = await abrirSessao(db, l.id, agora);
  const destino = l.etapa < 5 ? `/conta/cadastro${k.destino ? `?destino=${encodeURIComponent(k.destino)}` : ''}` : (k.destino ?? '/conta');
  return json({ destino }, 200, { 'set-cookie': cookieSessao(token, agora) });
};

// ---------------------------------------------------------------- entrar pelo WhatsApp (dono, 17/12/2026)
// O celular é a entrada da conta; o e-mail fica só para a newsletter. O código de 6 dígitos vai pelo wa-gateway ao telefone
// DIGITADO (nunca a quem mandou a mensagem de opt-in): quem digita o número de outra pessoa não recebe o código dela.

const Telefone = z.string().max(40).transform((v, ctx) => {
  const t = normalizarTelefone(v);
  if (!t) { ctx.addIssue({ code: 'custom', message: 'Confira o celular. Use DDD e número, por exemplo (11) 9 9999-8888.' }); return z.NEVER; }
  return t;
});
const PedidoCodigo = z.object({ telefone: Telefone, destino: z.string().max(300).optional(), site: z.string().max(200).optional() }).strict();

const textoDoCodigo = (codigo: string) => `Seu código de acesso à LoyaltyNews é ${codigo}. Ele vale por ${CODIGO_MINUTOS} minutos. Se não foi você, ignore esta mensagem.`;
const RESPOSTA_OPTIN = 'Pronto! Volte ao site da LoyaltyNews e toque em "Já mandei, receber código".';

/**
 * POST /api/publico/conta/entrar/whatsapp — pede o código. Respostas:
 *  - enviado: o código saiu pelo WhatsApp;
 *  - confirmar_whatsapp: o número ainda não falou com a LN; wa_link abre o WhatsApp com a mensagem pronta (opt-in). Depois a tela pede de novo;
 *  - recebido: o envio está desligado (gateway não configurado); o código fica retido.
 * Fora da produção a resposta traz o código para teste. A conta só é criada quando o código confere.
 */
export const pedirCodigo: RouteFn = async (req, c) => {
  portao(req, c);
  await limite(c, 'conta-codigo-ip', c.ip);
  const b = await readBody(req, PedidoCodigo);
  if (b.site) return json({ status: 'recebido' }, 202);
  await limite(c, 'conta-codigo-tel', b.telefone);
  const agora = c.deps.now();
  const db = c.deps.db;
  // só o código mais recente vale: os anteriores ainda abertos vencem agora
  await db.update(Q).set({ expiraEm: agora }).where(and(eq(Q.telefone, b.telefone), isNull(Q.usadoEm), gt(Q.expiraEm, agora)));
  const codigo = novoCodigo();
  const id = newId();
  await db.insert(Q).values({ id, telefone: b.telefone, codigoHash: hashCodigo(b.telefone, codigo), destino: destinoSeguro(b.destino), criadoEm: agora, expiraEm: new Date(agora.getTime() + CODIGO_MINUTOS * 60_000) });
  const [l] = await db.select({ id: L.id }).from(L).where(and(eq(L.telefone, b.telefone), isNull(L.excluidoEm))).limit(1);
  const gw = gatewayAtual();
  let corpo: Record<string, string>;
  if (!gw) {
    await db.insert(W).values({ id: newId(), leitorId: l?.id ?? null, modelo: 'codigo_entrada', estado: 'retido', criadoEm: agora });
    corpo = { status: 'recebido' };
  } else {
    // tenta o número digitado e, se o WhatsApp registrou a conta sem o 9, a mesma linha sem ele
    let r: Awaited<ReturnType<typeof gw.enviar>> = 'sem_optin';
    for (const forma of formasNoWhatsapp(digitosDoTelefone(b.telefone))) {
      r = await gw.enviar(forma, textoDoCodigo(codigo));
      if (r !== 'sem_optin') break;
    }
    if (r === 'enviado') {
      await db.insert(W).values({ id: newId(), leitorId: l?.id ?? null, modelo: 'codigo_entrada', estado: 'enviado', criadoEm: agora });
      corpo = { status: 'enviado' };
    } else if (r === 'sem_optin') {
      // 424 e não 503: a borda da hospedagem troca o corpo de 502-504 pela página dela e a pessoa perdia a explicação (21/12/2026)
      const link = await gw.linkOptin(id, RESPOSTA_OPTIN);
      if (!link) throw new HttpError(424, 'WHATSAPP_INDISPONIVEL', 'O WhatsApp da LN está fora do ar agora. Tente de novo em alguns minutos.');
      corpo = { status: 'confirmar_whatsapp', wa_link: link };
    } else {
      throw new HttpError(424, 'WHATSAPP_INDISPONIVEL', 'O WhatsApp da LN está fora do ar agora. Tente de novo em alguns minutos.');
    }
  }
  corpo.telefone = formatarTelefone(b.telefone);
  if (mostraLinkDeTeste() && corpo.status !== 'confirmar_whatsapp') corpo.codigo_de_teste = codigo;
  return json(corpo, 202);
};

const UsoCodigo = z.object({ telefone: Telefone, codigo: z.string().trim().regex(/^\d{6}$/, 'O código tem 6 números.') }).strict();
const codigoInvalido = () => new HttpError(400, 'CODIGO_INVALIDO', 'Código errado ou vencido. Confira ou peça um novo.');

/** POST /api/publico/conta/entrar/codigo — confere o código (10 min, uso único, 5 tentativas), cria a conta se for a primeira vez e abre a sessão. */
export const usarCodigo: RouteFn = async (req, c) => {
  portao(req, c);
  await limite(c, 'conta-usar-ip', c.ip);
  const b = await readBody(req, UsoCodigo);
  const agora = c.deps.now();
  const db = c.deps.db;
  const [q] = await db.select().from(Q).where(and(eq(Q.telefone, b.telefone), isNull(Q.usadoEm), gt(Q.expiraEm, agora))).orderBy(desc(Q.criadoEm)).limit(1);
  if (!q || q.tentativas >= CODIGO_TENTATIVAS) throw codigoInvalido();
  if (!confereCodigo(b.telefone, b.codigo, q.codigoHash)) {
    await db.update(Q).set({ tentativas: q.tentativas + 1 }).where(eq(Q.id, q.id));
    throw codigoInvalido();
  }
  const [usado] = await db.update(Q).set({ usadoEm: agora }).where(and(eq(Q.id, q.id), isNull(Q.usadoEm))).returning();
  if (!usado) throw codigoInvalido();
  let [l] = await db.select().from(L).where(and(eq(L.telefone, b.telefone), isNull(L.excluidoEm))).limit(1);
  if (!l) [l] = await db.insert(L).values({ id: newId(), telefone: b.telefone, etapa: 1, confirmadoEm: agora, criadoEm: agora, atualizadoEm: agora }).returning();
  else await db.update(L).set({ confirmadoEm: agora, atualizadoEm: agora }).where(eq(L.id, l.id));
  const token = await abrirSessao(db, l!.id, agora);
  const destino = l!.etapa < 5 ? `/conta/cadastro${q.destino ? `?destino=${encodeURIComponent(q.destino)}` : ''}` : (q.destino ?? '/conta');
  return json({ destino }, 200, { 'set-cookie': cookieSessao(token, agora) });
};

const EntradaSenha = z.object({ email: Email, senha: z.string().min(1).max(128), destino: z.string().max(300).optional() }).strict();

/** POST /api/publico/conta/entrar/senha — entrada com senha (opcional, definida na conta). Erro igual para e-mail ou senha errados. */
export const entrarComSenha: RouteFn = async (req, c) => {
  portao(req, c);
  await limite(c, 'conta-senha-ip', c.ip);
  const b = await readBody(req, EntradaSenha);
  const db = c.deps.db;
  const g = await acquireAttempt(db, 'conta', `leitor:${b.email}`, c.deps.now());
  if (!g.allowed) throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Tente novamente mais tarde.');
  const [l] = await db.select().from(L).where(and(eq(L.email, b.email), isNull(L.excluidoEm))).limit(1);
  if (!l || !confereSenha(b.senha, l.senhaHash)) throw new HttpError(401, 'CREDENCIAIS', 'E-mail ou senha não conferem.');
  await releaseAttempt(db, 'conta', `leitor:${b.email}`);
  const agora = c.deps.now();
  const token = await abrirSessao(db, l.id, agora);
  const destino = l.etapa < 5 ? '/conta/cadastro' : (destinoSeguro(b.destino) ?? '/conta');
  return json({ destino }, 200, { 'set-cookie': cookieSessao(token, agora) });
};

/** POST /api/publico/conta/sair */
export const sair: RouteFn = async (req, c) => {
  portao(req, c);
  const t = tokenDoCookie(req.headers.get('cookie'));
  const agora = c.deps.now();
  if (t) await c.deps.db.update(S).set({ revogadaEm: agora }).where(and(eq(S.tokenHash, hashToken(t)), isNull(S.revogadaEm)));
  return json({ status: 'ok' }, 200, { 'set-cookie': cookieSessao(null, agora) });
};

// ---------------------------------------------------------------- conta

export async function programasPublicados(db: Db, slugs?: string[]) {
  const cond = and(isNotNull(P.published), eq(P.example, false), slugs ? inArray(P.slug, slugs) : undefined);
  return db.select({ id: P.id, slug: P.slug, nome: P.name }).from(P).where(cond).orderBy(asc(P.name));
}

/** Programas publicados com o logo da marca aprovada (null sem marca aprovada), para os cards da etapa 4. */
export async function programasComLogo(db: Db) {
  const cond = and(isNotNull(P.published), eq(P.example, false));
  const M = schema.lnBrands;
  const rows = await db.select({ slug: P.slug, nome: P.name, status: M.status, logo: M.logoPath }).from(P).leftJoin(M, eq(M.id, P.brandId)).where(cond).orderBy(asc(P.name));
  return rows.map((r) => ({ slug: r.slug, nome: r.nome, logo: r.status === 'aprovado' ? r.logo : null }));
}

export async function resumoDaConta(db: Db, l: Leitor) {
  const [favs, alertas, consent] = await Promise.all([
    db.select({ slug: P.slug, nome: P.name }).from(F).innerJoin(P, eq(P.id, F.programId)).where(eq(F.leitorId, l.id)).orderBy(asc(P.name)),
    db.select({ id: A.id, ativo: A.ativo, tipo: A.tipo, programa: P.slug, programaNome: P.name, criadoEm: A.criadoEm })
      .from(A).leftJoin(P, eq(P.id, A.programId)).where(eq(A.leitorId, l.id)).orderBy(desc(A.criadoEm)),
    db.select().from(C).where(eq(C.leitorId, l.id)).orderBy(desc(C.criadoEm)),
  ]);
  const vig = consentimentosVigentes(consent);
  return {
    perfil: { email: l.email, telefone: formatarTelefone(l.telefone) || null, nome: l.nome, perfil: l.perfil, cargo: l.cargo, empresa: l.empresa, area: l.area, tem_senha: !!l.senhaHash, etapa: l.etapa },
    favoritos: favs,
    alertas: alertas.map((a) => ({ ...a, criadoEm: a.criadoEm.toISOString() })),
    newsletters: Object.fromEntries(NEWSLETTERS.map((n) => [n, vig.get(`${FINALIDADE_DA_NEWSLETTER[n]}|`)?.aceito === true])),
    alertas_consentidos: vig.get('alertas_campanhas|')?.aceito === true,
    consentimentos: consent.map((r) => ({ finalidade: r.finalidade, contexto: r.contextoId || null, aceito: r.aceito, versao: r.textoVersao, texto: r.textoExibido, origem: r.origem, em: r.criadoEm.toISOString() })),
  };
}

/** GET /api/publico/conta */
export const verConta: RouteFn = async (req, c) => {
  portao(req, c, false);
  const l = await exigirLeitor(req, c);
  return json(await resumoDaConta(c.deps.db, l), 200, { 'cache-control': 'private, no-store' });
};

const Perfil = z.object({
  nome: TextoOpc(120),
  perfil: z.enum(PERFIS).nullable().optional(),
  cargo: TextoOpc(120),
  empresa: TextoOpc(120),
  area: z.enum(AREAS).nullable().optional(),
  /** E-mail só para a newsletter (dono, 17/12): vazio apaga. */
  email: Email.nullable().optional().or(z.literal('').transform(() => null)),
  senha: Senha.optional(),
  /** Avança o cadastro: a etapa que o leitor acabou de concluir (1 a 4). */
  concluiu_etapa: z.number().int().min(1).max(4).optional(),
}).strict();

/** PATCH /api/publico/conta — edita o perfil e/ou avança o cadastro (progresso salvo a cada etapa). */
export const editarConta: RouteFn = async (req, c) => {
  portao(req, c);
  const l = await exigirLeitor(req, c);
  const b = await readBody(req, Perfil);
  const agora = c.deps.now();
  const set: Partial<typeof L.$inferInsert> = { atualizadoEm: agora };
  for (const k of ['nome', 'perfil', 'cargo', 'empresa', 'area'] as const) if (b[k] !== undefined) (set as Record<string, unknown>)[k] = b[k];
  const perfil = (b.perfil !== undefined ? b.perfil : l.perfil) as Perfil | null;
  if (perfil === 'consumidor') { set.cargo = null; set.empresa = null; set.area = null; } // dado de trabalho só para profissional (coleta mínima)
  if (b.senha) set.senhaHash = hashSenha(b.senha);
  if (b.email !== undefined && b.email !== l.email) {
    if (b.email) {
      const [outro] = await c.deps.db.select({ id: L.id }).from(L).where(eq(L.email, b.email)).limit(1);
      if (outro && outro.id !== l.id) throw new HttpError(409, 'EMAIL_EM_USO', 'Este e-mail já está em outra conta.');
    } else if (!l.telefone) {
      throw new HttpError(400, 'EMAIL_OBRIGATORIO', 'Esta conta entra pelo e-mail: ele não pode ficar vazio.');
    }
    set.email = b.email;
  }
  if (b.concluiu_etapa && b.concluiu_etapa >= l.etapa - (l.etapa === 4 && perfil === 'consumidor' ? 2 : 1)) set.etapa = Math.max(l.etapa, proximaEtapa(b.concluiu_etapa, perfil));
  const [n] = await c.deps.db.update(L).set(set).where(eq(L.id, l.id)).returning();
  return json({ etapa: n!.etapa });
};

/** DELETE /api/publico/conta — exclui: anonimiza na hora, sai de todas as listas, apaga sessões, favoritos e alertas. Consentimentos ficam como prova. */
export const excluirConta: RouteFn = async (req, c) => {
  portao(req, c);
  const l = await exigirLeitor(req, c);
  await readBody(req, z.object({ confirmacao: z.literal('EXCLUIR') }).strict());
  const agora = c.deps.now();
  await c.deps.db.transaction(async (tx) => {
    const atuais = await tx.select().from(C).where(eq(C.leitorId, l.id));
    const vig = consentimentosVigentes(atuais);
    const revogar = [...vig.values()].filter((r) => r.aceito);
    if (revogar.length) await tx.insert(C).values(revogar.map((r) => ({
      id: newId(), leitorId: l.id, finalidade: r.finalidade, contextoId: r.contextoId, aceito: false, textoVersao: r.textoVersao,
      textoExibido: r.textoExibido, origem: 'exclusao' as const, criadoEm: agora.getTime() > r.criadoEm.getTime() ? agora : new Date(r.criadoEm.getTime() + 1),
    })));
    await tx.delete(F).where(eq(F.leitorId, l.id));
    await tx.delete(A).where(eq(A.leitorId, l.id));
    await tx.delete(schema.lnAlertaEnvios).where(eq(schema.lnAlertaEnvios.leitorId, l.id));
    await tx.delete(K).where(eq(K.leitorId, l.id));
    if (l.telefone) await tx.delete(Q).where(eq(Q.telefone, l.telefone));
    await tx.delete(S).where(eq(S.leitorId, l.id));
    await tx.update(L).set({ email: null, telefone: null, nome: null, perfil: null, cargo: null, empresa: null, area: null, senhaHash: null, excluidoEm: agora, atualizadoEm: agora }).where(eq(L.id, l.id));
  });
  return json({ status: 'excluida' }, 200, { 'set-cookie': cookieSessao(null, agora) });
};

/** GET /api/publico/conta/dados — baixar meus dados (JSON). */
export const baixarDados: RouteFn = async (req, c) => {
  portao(req, c, false);
  const l = await exigirLeitor(req, c);
  const r = await resumoDaConta(c.deps.db, l);
  const corpo = { gerado_em: c.deps.now().toISOString(), conta: { ...r.perfil, criada_em: l.criadoEm.toISOString() }, favoritos: r.favoritos, alertas: r.alertas, consentimentos: r.consentimentos };
  return new Response(JSON.stringify(corpo, null, 2), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="meus-dados-loyalty-news.json"', 'cache-control': 'private, no-store' },
  });
};

// ---------------------------------------------------------------- consentimentos

const NovoConsentimento = z.object({
  finalidade: z.enum(FINALIDADES).refine((f) => f !== 'compartilhar_com_patrocinador', 'só no formulário do webinar'),
  aceito: z.boolean(),
  origem: z.enum(['cadastro', 'conta', 'bloco_newsletter']).default('conta'),
}).strict();

export async function registrarConsentimento(db: Db, leitorId: string, finalidade: Exclude<Finalidade, 'compartilhar_com_patrocinador'>, aceito: boolean, origem: OrigemConsentimento, agora: Date): Promise<boolean> {
  const atuais = await db.select().from(C).where(and(eq(C.leitorId, leitorId), eq(C.finalidade, finalidade), eq(C.contextoId, '')));
  if (aceitou(atuais, finalidade) === aceito) return false; // nada muda (inclui revogar o que nunca foi aceito): não grava registro repetido
  const t = TEXTOS_CONSENTIMENTO[finalidade];
  // o vigente é o mais recente: o registro novo nunca empata com o anterior no relógio
  const ultimo = Math.max(0, ...atuais.map((r) => r.criadoEm.getTime()));
  const em = agora.getTime() > ultimo ? agora : new Date(ultimo + 1);
  await db.insert(C).values({ id: newId(), leitorId, finalidade, contextoId: '', aceito, textoVersao: t.versao, textoExibido: t.texto, origem, criadoEm: em });
  return true;
}

/** POST /api/publico/conta/consentimentos — aceitar ou revogar uma finalidade (sempre um registro novo). */
export const mudarConsentimento: RouteFn = async (req, c) => {
  portao(req, c);
  const l = await exigirLeitor(req, c);
  const b = await readBody(req, NovoConsentimento);
  if (b.aceito && b.finalidade.startsWith('newsletter_') && !l.email) throw new HttpError(400, 'SEM_EMAIL', 'Informe um e-mail para receber a newsletter.');
  const mudou = await registrarConsentimento(c.deps.db, l.id, b.finalidade as Exclude<Finalidade, 'compartilhar_com_patrocinador'>, b.aceito, b.origem, c.deps.now());
  return json({ mudou });
};

// ---------------------------------------------------------------- favoritos e alertas

/** PUT|DELETE /api/publico/conta/favoritos/[programa] — seguir ou deixar de seguir. */
export const seguirPrograma: RouteFn = async (req, c) => {
  portao(req, c);
  const l = await exigirLeitor(req, c);
  const [p] = await programasPublicados(c.deps.db, [String(c.params.programa ?? '')]);
  if (!p) throw naoEncontrado();
  if (req.method === 'DELETE') await c.deps.db.delete(F).where(and(eq(F.leitorId, l.id), eq(F.programId, p.id)));
  else await c.deps.db.insert(F).values({ leitorId: l.id, programId: p.id, criadoEm: c.deps.now() }).onConflictDoNothing();
  return json({ programa: p.slug, seguindo: req.method !== 'DELETE' });
};

const Favoritos = z.object({ programas: z.array(z.string().max(60)).max(60) }).strict();

/** PUT /api/publico/conta/favoritos — troca a lista inteira (etapa 4 do cadastro). */
export const definirFavoritos: RouteFn = async (req, c) => {
  portao(req, c);
  const l = await exigirLeitor(req, c);
  const b = await readBody(req, Favoritos);
  const ps = b.programas.length ? await programasPublicados(c.deps.db, [...new Set(b.programas)]) : [];
  const agora = c.deps.now();
  await c.deps.db.transaction(async (tx) => {
    await tx.delete(F).where(eq(F.leitorId, l.id));
    if (ps.length) await tx.insert(F).values(ps.map((p) => ({ leitorId: l.id, programId: p.id, criadoEm: agora })));
  });
  return json({ programas: ps.map((p) => p.slug) });
};

/** GET /api/publico/conta/programas — programas publicados para a busca da etapa 4 (só nome e endereço). */
export const listarProgramas: RouteFn = async (req, c) => {
  portao(req, c, false);
  return json({ programas: (await programasPublicados(c.deps.db)).map((p) => ({ slug: p.slug, nome: p.nome })) });
};

const NovoAlerta = z.object({
  programa: z.string().max(60).nullable().optional(),
  tipo: z.enum(TIPOS_CAMPANHA).nullable().optional(),
}).strict().refine((v) => !!v.programa || !!v.tipo, 'escolha um programa ou um tipo');

/** POST /api/publico/conta/alertas — cria alerta (por programa e/ou tipo). Repetido não duplica. */
export const criarAlerta: RouteFn = async (req, c) => {
  portao(req, c);
  const l = await exigirLeitor(req, c);
  const b = await readBody(req, NovoAlerta);
  let programId: string | null = null;
  if (b.programa) {
    const [p] = await programasPublicados(c.deps.db, [b.programa]);
    if (!p) throw naoEncontrado();
    programId = p.id;
  }
  const tipo = b.tipo ?? null;
  const ja = (await c.deps.db.select().from(A).where(eq(A.leitorId, l.id))).find((a) => a.programId === programId && a.tipo === tipo);
  if (ja) {
    if (!ja.ativo) await c.deps.db.update(A).set({ ativo: true }).where(eq(A.id, ja.id));
    return json({ id: ja.id, criado: false });
  }
  const id = newId();
  await c.deps.db.insert(A).values({ id, leitorId: l.id, programId, tipo, ativo: true, criadoEm: c.deps.now() });
  return json({ id, criado: true }, 201);
};

/** PATCH|DELETE /api/publico/conta/alertas/[id] — pausar/retomar ou excluir. */
export const mudarAlerta: RouteFn = async (req, c) => {
  portao(req, c);
  const l = await exigirLeitor(req, c);
  const id = String(c.params.id ?? '');
  const alvo = and(eq(A.id, id), eq(A.leitorId, l.id));
  if (req.method === 'DELETE') {
    const r = await c.deps.db.delete(A).where(alvo).returning({ id: A.id });
    if (!r.length) throw naoEncontrado();
    return json({ id, excluido: true });
  }
  const b = await readBody(req, z.object({ ativo: z.boolean() }).strict());
  const r = await c.deps.db.update(A).set({ ativo: b.ativo }).where(alvo).returning({ id: A.id });
  if (!r.length) throw naoEncontrado();
  return json({ id, ativo: b.ativo });
};

// ---------------------------------------------------------------- descadastro em um clique

/**
 * POST /api/publico/conta/descadastro?t=... — um clique (RFC 8058: List-Unsubscribe-Post). Sem sessão e sem Origin: vale pelo token
 * assinado. Grava a revogação (registro novo aceito=false). Resposta igual para token conhecido ou já descadastrado.
 */
export const descadastrar: RouteFn = async (req, c) => {
  if (!contaAtiva(c)) throw naoEncontrado();
  await limite(c, 'conta-descadastro-ip', c.ip);
  const alvo = lerTokenDescadastro(c.url.searchParams.get('t'));
  if (!alvo) throw new HttpError(400, 'LINK_INVALIDO', 'Link de descadastro inválido.');
  const [l] = await c.deps.db.select({ id: L.id }).from(L).where(eq(L.id, alvo.leitorId)).limit(1);
  if (l) {
    const agora = c.deps.now();
    const fin = alvo.alvo === 'alertas' ? 'alertas_campanhas' : FINALIDADE_DA_NEWSLETTER[alvo.alvo];
    await registrarConsentimento(c.deps.db, l.id, fin, false, 'descadastro', agora);
    if (alvo.alvo === 'alertas') await c.deps.db.update(schema.lnAlertaEnvios).set({ estado: 'cancelado' })
      .where(and(eq(schema.lnAlertaEnvios.leitorId, l.id), eq(schema.lnAlertaEnvios.estado, 'retido')));
  }
  return json({ status: 'descadastrado', alvo: alvo.alvo });
};

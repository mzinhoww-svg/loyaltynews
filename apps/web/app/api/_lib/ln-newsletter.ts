// LN 2027, Fase 3 (LN-3.08, flags lnConta/lnNewsletterPro): Studio > Newsletter. Monta a edição da The Loyal (diária) e da The Loyal Pro
// (semanal) com blocos puxados da base (campanhas ativas, mudanças de programas, notícias e agenda), pré-visualiza no modelo de e-mail,
// "envia teste", agenda e mostra o histórico. NADA é enviado: teste e agendamento ficam registrados e o envio real espera o serviço de
// e-mail (LN-3.09). Bloco de patrocínio só o comercial edita; o resto, a redação (admin edita tudo).
// Também mostra o funil do cadastro por etapa, inscritos por newsletter e a fila de alertas do dia (contagens, sem dado pessoal).
import { and, count, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { consentimentosVigentes, diaSaoPaulo } from '@/lib/ln/conta';
import { emailEdicao, type BlocoEmail, type EmailPronto } from '@/lib/ln/emails';
import { slugEvento } from '@/lib/agenda-slug';
import { lerCampanhasPublicas } from './ln-campanhas';
import { alertasDoDia } from './ln-alertas';
import { HttpError, json, newId, readBody, type RouteCtx, type RouteFn } from './http';

const N = schema.lnNewsletterEdicoes;
const L = schema.lnLeitores;
const C = schema.lnConsentimentos;

export const NEWSLETTER_BASE = () => (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.loyaltynews.com.br').replace(/\/$/, '');

function portao(c: RouteCtx, newsletter?: string): void {
  if (c.deps.flags.lnConta !== true) throw new HttpError(404, 'NOT_FOUND', 'Recurso não encontrado.');
  if (newsletter === 'the_loyal_pro' && c.deps.flags.lnNewsletterPro !== true) throw new HttpError(404, 'NOT_FOUND', 'The Loyal Pro desligada.');
}

const Href = z.string().trim().max(500).refine((v) => (v.startsWith('/') && !v.startsWith('//')) || (/^https:\/\/[^\s]+$/.test(v) && !/^https:\/\/[^/]*@/.test(v)), 'link https ou do próprio site');
const Texto = (max: number) => z.string().trim().min(1).max(max);
const Item = z.object({ titulo: Texto(200), detalhe: z.string().trim().max(300).nullable().optional(), href: Href.nullable().optional() }).strict();
const Lista = (tipo: 'campanhas_ativas' | 'mudancas_programas' | 'noticias' | 'agenda' | 'guia') => z.object({ tipo: z.literal(tipo), itens: z.array(Item).max(20) }).strict();
export const Bloco = z.discriminatedUnion('tipo', [
  Lista('campanhas_ativas'), Lista('mudancas_programas'), Lista('noticias'), Lista('agenda'), Lista('guia'),
  z.object({ tipo: z.literal('dado_semana'), texto: Texto(600), fonte: z.object({ nome: Texto(120), url: Href }).strict() }).strict(),
  z.object({ tipo: z.literal('webinar'), titulo: Texto(200), detalhe: z.string().trim().max(400).nullable().optional(), href: Href }).strict(),
  z.object({ tipo: z.literal('patrocinio'), anunciante: Texto(120), texto: Texto(400), href: Href }).strict(),
  z.object({ tipo: z.literal('texto_livre'), titulo: z.string().trim().max(150).nullable().optional(), texto: Texto(3000) }).strict(),
]);

const dataCurta = (d: Date) => new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' }).format(d).replace('.', '');

/** Blocos puxados da base, no formato do modelo. The Loyal: campanhas, agenda, notícias. Pro: mudanças, notícias, agenda. */
export async function blocosDaBase(db: Db, newsletter: 'the_loyal' | 'the_loyal_pro', agora: Date): Promise<BlocoEmail[]> {
  const [camp, noticias, agenda, mudancas] = await Promise.all([
    lerCampanhasPublicas(db, agora).catch(() => null),
    db.select({ slug: schema.articles.slug, titulo: schema.articles.titulo, resumo: schema.articles.resumo }).from(schema.articles)
      .where(inArray(schema.articles.status, ['publicado', 'corrigido'])).orderBy(desc(schema.articles.publicadoEm)).limit(5),
    db.select({ id: schema.agendaEvents.id, titulo: schema.agendaEvents.titulo, inicio: schema.agendaEvents.inicio, local: schema.agendaEvents.local })
      .from(schema.agendaEvents).where(and(eq(schema.agendaEvents.moderacao, 'aprovado'), gte(schema.agendaEvents.inicio, diaSaoPaulo(agora))))
      .orderBy(schema.agendaEvents.inicio).limit(5),
    db.select({ resumo: schema.lnProgramChanges.summary, data: schema.lnProgramChanges.date, slug: schema.lnPrograms.slug, nome: schema.lnPrograms.name })
      .from(schema.lnProgramChanges).innerJoin(schema.lnPrograms, eq(schema.lnPrograms.id, schema.lnProgramChanges.programId))
      .where(eq(schema.lnProgramChanges.status, 'publicado')).orderBy(desc(schema.lnProgramChanges.date)).limit(5),
  ]);
  const campanhas: BlocoEmail = {
    tipo: 'campanhas_ativas',
    itens: (camp?.campanhas ?? []).filter((c) => c.status === 'ativa').slice(0, 6).map((c) => ({
      titulo: c.titulo, detalhe: [c.tipoRotulo, c.bonus != null ? `até ${c.bonus}%` : null, c.fim ? `até ${dataCurta(new Date(c.fim))}` : null].filter(Boolean).join(' · '), href: `/campanhas/${c.slug}`,
    })),
  };
  const nots: BlocoEmail = { tipo: 'noticias', itens: noticias.map((n) => ({ titulo: n.titulo, detalhe: n.resumo, href: `/noticia/${n.slug}` })) };
  const ag: BlocoEmail = { tipo: 'agenda', itens: agenda.map((e) => ({ titulo: e.titulo, detalhe: `${dataCurta(new Date(`${e.inicio}T12:00:00Z`))} · ${e.local}`, href: `/agenda/${slugEvento(e)}` })) };
  const mud: BlocoEmail = { tipo: 'mudancas_programas', itens: mudancas.map((m) => ({ titulo: `${m.nome}: ${m.resumo}`, detalhe: m.data.split('-').reverse().join('/'), href: `/programas/${m.slug}#historico` })) };
  return newsletter === 'the_loyal' ? [campanhas, ag, nots] : [mud, nots, ag];
}

type Edicao = typeof N.$inferSelect;
const paraApi = (e: Edicao) => ({
  id: e.id, newsletter: e.newsletter, assunto: e.assunto, preCabecalho: e.preCabecalho, blocos: e.blocos as BlocoEmail[], status: e.status,
  agendadaPara: e.agendadaPara?.toISOString() ?? null, enviadaEm: e.enviadaEm?.toISOString() ?? null, criadaEm: e.criadaEm.toISOString(), atualizadaEm: e.atualizadaEm.toISOString(),
});
export type EdicaoApi = ReturnType<typeof paraApi>;

export function previa(e: EdicaoApi): EmailPronto {
  return emailEdicao({
    base: NEWSLETTER_BASE(), newsletter: e.newsletter as 'the_loyal' | 'the_loyal_pro', assunto: e.assunto, preCabecalho: e.preCabecalho, blocos: e.blocos,
    descadastro: `${NEWSLETTER_BASE()}/conta/descadastro?t=exemplo`, data: dataCurta(e.agendadaPara ? new Date(e.agendadaPara) : new Date(e.atualizadaEm)),
  });
}

/** GET /api/studio/newsletter (newsletter:read): edições, funil do cadastro, inscritos e fila de alertas de hoje (só contagens). */
export const painelNewsletter: RouteFn = async (_req, c) => {
  portao(c);
  const db = c.deps.db;
  const agora = c.deps.now();
  const [edicoes, etapas, consent, saida] = await Promise.all([
    db.select().from(N).orderBy(desc(N.criadaEm)).limit(50),
    db.select({ etapa: L.etapa, n: count() }).from(L).where(isNull(L.excluidoEm)).groupBy(L.etapa),
    db.select({ leitorId: C.leitorId, finalidade: C.finalidade, contextoId: C.contextoId, aceito: C.aceito, criadoEm: C.criadoEm }).from(C)
      .innerJoin(L, eq(L.id, C.leitorId)).where(isNull(L.excluidoEm)),
    db.select({ modelo: schema.lnEmailSaida.modelo, n: count() }).from(schema.lnEmailSaida).groupBy(schema.lnEmailSaida.modelo),
  ]);
  const porLeitor = new Map<string, typeof consent>();
  for (const r of consent) porLeitor.set(r.leitorId, [...(porLeitor.get(r.leitorId) ?? []), r]);
  const inscritos = { the_loyal: 0, the_loyal_pro: 0, alertas_campanhas: 0 };
  for (const regs of porLeitor.values()) {
    const v = consentimentosVigentes(regs);
    if (v.get('newsletter_the_loyal|')?.aceito) inscritos.the_loyal++;
    if (v.get('newsletter_the_loyal_pro|')?.aceito) inscritos.the_loyal_pro++;
    if (v.get('alertas_campanhas|')?.aceito) inscritos.alertas_campanhas++;
  }
  const n = (e: number) => etapas.filter((x) => x.etapa >= e).reduce((s, x) => s + Number(x.n), 0);
  const funil = [1, 2, 3, 4, 5].map((e) => ({ etapa: e, chegaram: n(e) }));
  const alertasHoje = await alertasDoDia(db, diaSaoPaulo(agora), NEWSLETTER_BASE()).catch(() => []);
  return json({ data: {
    edicoes: edicoes.map(paraApi), funil, inscritos, alertasHoje: { pessoas: alertasHoje.length, campanhas: alertasHoje.reduce((s, a) => s + a.n, 0) },
    retidos: Object.fromEntries(saida.map((s) => [s.modelo, Number(s.n)])), proLigada: c.deps.flags.lnNewsletterPro === true,
  } });
};

const Nova = z.object({ newsletter: z.enum(['the_loyal', 'the_loyal_pro']) }).strict();

/** POST /api/studio/newsletter (newsletter:create): edição nova em rascunho, já com os blocos da base. */
export const criarEdicao: RouteFn = async (req, c) => {
  const b = await readBody(req, Nova);
  portao(c, b.newsletter);
  const agora = c.deps.now();
  const blocos = await blocosDaBase(c.deps.db, b.newsletter, agora);
  const assunto = b.newsletter === 'the_loyal' ? `The Loyal de ${dataCurta(agora)}: campanhas e agenda` : `The Loyal Pro: a semana do mercado de fidelidade`;
  const id = newId();
  await c.deps.db.insert(N).values({
    id, newsletter: b.newsletter, assunto, preCabecalho: '', blocos, status: 'rascunho', criadaPor: c.session!.userId, criadaEm: agora, atualizadaPor: c.session!.userId, atualizadaEm: agora,
  });
  return json({ data: { id } }, 201);
};

async function edicaoOu404(db: Db, id: string): Promise<Edicao> {
  const [e] = await db.select().from(N).where(eq(N.id, id)).limit(1);
  if (!e) throw new HttpError(404, 'NOT_FOUND', 'Edição não encontrada.');
  return e;
}

/** GET /api/studio/newsletter/[id] (newsletter:read): edição e prévia (HTML e texto). */
export const obterEdicao: RouteFn = async (_req, c) => {
  portao(c);
  const e = paraApi(await edicaoOu404(c.deps.db, c.params.id!));
  const p = previa(e);
  return json({ data: { edicao: e, previa: { html: p.html, texto: p.texto, cabecalhos: p.cabecalhos } } });
};

const Edicao = z.object({ assunto: Texto(150).optional(), preCabecalho: z.string().trim().max(200).optional(), blocos: z.array(Bloco).max(12).optional() }).strict();
/** JSON com chaves em ordem (o jsonb do banco reordena as chaves) e sem campos vazios. */
const canonico = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([, y]) => y !== undefined && y !== null).sort(([a], [b]) => a.localeCompare(b))) : x));
const soPatrocinio = (bs: unknown[]) => canonico(bs.filter((b) => (b as { tipo: string }).tipo === 'patrocinio'));
const semPatrocinio = (bs: unknown[]) => canonico(bs.filter((b) => (b as { tipo: string }).tipo !== 'patrocinio'));

/** PATCH /api/studio/newsletter/[id] (newsletter:update). Comercial mexe só no patrocínio; redação não mexe no patrocínio. */
export const editarEdicao: RouteFn = async (req, c) => {
  portao(c);
  const b = await readBody(req, Edicao);
  const e = await edicaoOu404(c.deps.db, c.params.id!);
  if (e.status === 'enviada' || e.status === 'cancelada') throw new HttpError(409, 'NAO_EDITAVEL', 'Edição enviada ou cancelada não muda.');
  const papel = c.session!.role;
  if (papel !== 'admin') {
    const novos = b.blocos ?? (e.blocos as unknown[]);
    if (papel === 'comercial') {
      if (b.assunto !== undefined || b.preCabecalho !== undefined || semPatrocinio(novos) !== semPatrocinio(e.blocos as unknown[])) {
        throw new HttpError(403, 'SO_PATROCINIO', 'O comercial edita só o bloco de patrocínio.');
      }
    } else if (soPatrocinio(novos) !== soPatrocinio(e.blocos as unknown[])) {
      throw new HttpError(403, 'PATROCINIO_DO_COMERCIAL', 'O bloco de patrocínio é editado pelo comercial.');
    }
  }
  const agora = c.deps.now();
  await c.deps.db.update(N).set({
    ...(b.assunto !== undefined ? { assunto: b.assunto } : {}), ...(b.preCabecalho !== undefined ? { preCabecalho: b.preCabecalho } : {}),
    ...(b.blocos !== undefined ? { blocos: b.blocos } : {}), atualizadaPor: c.session!.userId, atualizadaEm: agora,
  }).where(eq(N.id, e.id));
  return json({ data: { id: e.id } });
};

const Acao = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('teste') }).strict(),
  z.object({ acao: z.literal('agendar'), para: z.string().datetime({ offset: true }) }).strict(),
  z.object({ acao: z.literal('cancelar') }).strict(),
  z.object({ acao: z.literal('puxar') }).strict(),
]);

/** POST /api/studio/newsletter/[id]/acao (newsletter:transition): enviar teste (registrado, retido), agendar, cancelar, puxar da base de novo. */
export const acaoEdicao: RouteFn = async (req, c) => {
  portao(c);
  const b = await readBody(req, Acao);
  const e = await edicaoOu404(c.deps.db, c.params.id!);
  const agora = c.deps.now();
  const db = c.deps.db;
  if (e.status === 'enviada' || e.status === 'cancelada') throw new HttpError(409, 'NAO_EDITAVEL', 'Edição enviada ou cancelada não muda.');
  if (b.acao === 'teste') {
    await db.insert(schema.lnEmailSaida).values({ id: newId(), leitorId: null, modelo: 'teste_edicao', estado: 'retido', criadoEm: agora });
    return json({ data: { id: e.id, envio: 'retido' } });
  }
  if (b.acao === 'agendar') {
    const para = new Date(b.para);
    if (para.getTime() <= agora.getTime()) throw new HttpError(400, 'NO_PASSADO', 'Escolha uma data no futuro.');
    await db.update(N).set({ status: 'agendada', agendadaPara: para, atualizadaPor: c.session!.userId, atualizadaEm: agora }).where(eq(N.id, e.id));
    return json({ data: { id: e.id, status: 'agendada' } });
  }
  if (b.acao === 'cancelar') {
    await db.update(N).set({ status: 'cancelada', atualizadaPor: c.session!.userId, atualizadaEm: agora }).where(eq(N.id, e.id));
    return json({ data: { id: e.id, status: 'cancelada' } });
  }
  const daBase = await blocosDaBase(db, e.newsletter as 'the_loyal' | 'the_loyal_pro', agora);
  const auto = new Set(daBase.map((x) => x.tipo));
  const atuais = e.blocos as BlocoEmail[];
  const novos = [...daBase, ...atuais.filter((x) => !auto.has(x.tipo))];
  await db.update(N).set({ blocos: novos, atualizadaPor: c.session!.userId, atualizadaEm: agora }).where(eq(N.id, e.id));
  return json({ data: { id: e.id, blocos: novos.length } });
};


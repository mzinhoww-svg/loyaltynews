// LN 2027, Fase 3 (LN-3.06): fila de alertas de campanha. Ao VERIFICAR uma campanha no Studio (é quando ela "publica" no site),
// avisa quem segue o programa (origem ou destino) e/ou o tipo. Uma linha por leitor e campanha (dedupe: a mesma campanha nunca vai
// duas vezes) e um e-mail por pessoa por dia. Respeita alerta pausado, conta excluída e consentimento revogado.
// NADA é enviado: a fila fica "retida" até ligar o serviço de e-mail (LN-3.09); o Studio > Newsletter mostra o que sairia.
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { programName, programById } from '@ln/intelligence';
import { aceitou, diaSaoPaulo } from '@/lib/ln/conta';
import { tokenDescadastro } from '@/lib/ln/conta-segredos';
import { ROTULO_TIPO, type TipoCampanha } from '@/lib/ln/campanhas';
import { emailAlerta, type EmailPronto } from '@/lib/ln/emails';

const LC = schema.loyaltyCampaigns;
const CU = schema.lnCampaignCuration;
const P = schema.lnPrograms;
const A = schema.lnAlertas;
const L = schema.lnLeitores;
const C = schema.lnConsentimentos;
const Q = schema.lnAlertaEnvios;

/** Quem recebe alerta desta campanha: alertas ativos que batem (programa da origem ou do destino; tipo igual) e consentimento vigente. */
export async function enfileirarAlertasDaCampanha(db: Db, campaignId: string, agora: Date): Promise<number> {
  const [c] = await db.select().from(LC).where(eq(LC.id, campaignId)).limit(1);
  if (!c) return 0;
  const motores = [c.origin, c.destination].filter((x): x is string => !!x);
  const progs = motores.length ? await db.select({ id: P.id }).from(P).where(inArray(P.motorProgramId, motores)) : [];
  const ids = new Set(progs.map((p) => p.id));
  const alertas = await db.select({ leitorId: A.leitorId, programId: A.programId, tipo: A.tipo }).from(A)
    .innerJoin(L, eq(L.id, A.leitorId)).where(and(eq(A.ativo, true), isNull(L.excluidoEm)));
  const batem = alertas.filter((a) => (a.programId === null || ids.has(a.programId)) && (a.tipo === null || a.tipo === c.kind));
  const leitores = [...new Set(batem.map((a) => a.leitorId))];
  if (!leitores.length) return 0;
  const consent = await db.select().from(C).where(and(inArray(C.leitorId, leitores), eq(C.finalidade, 'alertas_campanhas')));
  const autorizados = leitores.filter((l) => aceitou(consent.filter((x) => x.leitorId === l), 'alertas_campanhas'));
  if (!autorizados.length) return 0;
  const dia = diaSaoPaulo(agora);
  const r = await db.insert(Q).values(autorizados.map((leitorId) => ({ leitorId, campaignId, dia, estado: 'retido' as const, criadoEm: agora })))
    .onConflictDoNothing().returning({ l: Q.leitorId });
  return r.length;
}

export interface PreviaAlerta { leitorId: string; email: EmailPronto; n: number }

/** O e-mail agrupado de cada pessoa no dia (o que SERIA enviado). Revogou depois de entrar na fila? Não entra. */
export async function alertasDoDia(db: Db, dia: string, base: string, env: Record<string, string | undefined> = process.env): Promise<PreviaAlerta[]> {
  const fila = await db.select({ leitorId: Q.leitorId, c: LC, slug: CU.slug }).from(Q).innerJoin(LC, eq(LC.id, Q.campaignId))
    .leftJoin(CU, eq(CU.campaignId, LC.id)).innerJoin(L, eq(L.id, Q.leitorId))
    .where(and(eq(Q.dia, dia), eq(Q.estado, 'retido'), isNull(L.excluidoEm)));
  const porLeitor = new Map<string, typeof fila>();
  for (const f of fila) porLeitor.set(f.leitorId, [...(porLeitor.get(f.leitorId) ?? []), f]);
  if (!porLeitor.size) return [];
  const consent = await db.select().from(C).where(and(inArray(C.leitorId, [...porLeitor.keys()]), eq(C.finalidade, 'alertas_campanhas')));
  const nome = (id: string | null) => (id && programById(id) ? programName(id) : id ?? '');
  const out: PreviaAlerta[] = [];
  for (const [leitorId, itens] of porLeitor) {
    if (!aceitou(consent.filter((x) => x.leitorId === leitorId), 'alertas_campanhas')) continue;
    const campanhas = itens.map(({ c, slug }) => ({
      titulo: [nome(c.origin), nome(c.destination)].filter(Boolean).join(' → ') || c.label,
      detalhe: [ROTULO_TIPO[c.kind as TipoCampanha] ?? c.kind, c.bonusPct != null ? `até ${c.bonusPct}%` : null].filter(Boolean).join(' · '),
      href: slug ? `/campanhas/${slug}` : '/campanhas',
    }));
    const descadastro = `${base.replace(/\/$/, '')}/api/publico/conta/descadastro?t=${tokenDescadastro(leitorId, 'alertas', env)}`;
    out.push({ leitorId, n: campanhas.length, email: emailAlerta({ base, campanhas, descadastro }) });
  }
  return out;
}

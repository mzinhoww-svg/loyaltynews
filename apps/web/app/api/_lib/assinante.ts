// Área do assinante do Intelligence: o cliente B2B lê o PRÓPRIO briefing semanal e os painéis trimestrais por um link com token gerado
// no Studio (POST /api/studio/radar/clientes/:id/acesso). Sem login: o token de 256 bits é a credencial; no banco fica só a impressão.
//   GET /api/assinante/:token
// Responde 404 uniforme quando a flag `intelligenceAssinantes` está desligada, o token não existe, foi revogado, venceu ou o cliente
// está pausado. Só saem fatos do radar com o link da fonte: nenhum identificador interno de fonte, nem o id do cliente.
import { and, desc, eq, isNull, lt, or } from 'drizzle-orm';
import { schema } from '@ln/db';
import { programName, type ClientBriefing, type QuarterPanel } from '@ln/intelligence';
import { HttpError, json, type RouteFn } from './http';
import { impressaoDoToken } from './radar-clientes';

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const HORA = 3_600_000;
/** Nunca em cache de navegador ou intermediário, nunca indexado. */
const CABECALHOS = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } as const;

export interface AssinanteDados {
  cliente: { nome: string; programas: string[]; concorrentes: string[] };
  acessoAte: string;
  briefing: {
    semana: string; calculadoEm: string; manchete: string;
    proprias: Array<{ rotulo: string; bonus: number | null; nota: number | null; vistaEm: string; link: string }>;
    concorrentes: Array<{ rotulo: string; bonus: number | null; nota: number | null; vistaEm: string; link: string; atencao: boolean }>;
    deOlho: Array<{ rotulo: string; chance: 'media' | 'alta'; bonusTipico: number | null }>;
    regras: Array<{ link: string; detectadaEm: string; assuntos: string[]; frasesNovas: number; frasesRetiradas: number }>;
    regulacao: Array<{ titulo: string; link: string; tipo: string; projeto: string | null; publicadoEm: string | null }>;
    milheiro: Array<{ programa: string; mediana30d: number | null; citacoes: number }>;
  } | null;
  paineis: Array<{
    trimestre: string;
    programas: Array<{ programa: string; proprio: boolean; campanhas: number; bonusMedio: number | null; maiorBonus: number | null; notaMedia: number | null; ofertasFortes: number; participacao: number }>;
  }>;
}

function indisponivel(): never {
  throw new HttpError(404, 'NOT_FOUND', 'Indisponível.');
}

export const getAssinante: RouteFn = async (_req, c) => {
  if (c.deps.flags.intelligenceAssinantes !== true) indisponivel();
  const token = c.params.token ?? '';
  if (!TOKEN.test(token)) indisponivel();
  const db = c.deps.db;
  const now = c.deps.now();
  const t = schema.clientAccessLinks;
  const [link] = await db.select().from(t).where(eq(t.tokenHash, impressaoDoToken(token))).limit(1);
  if (!link || link.revokedAt || link.expiresAt.getTime() <= now.getTime()) indisponivel();
  const [x] = await db.select().from(schema.intelClients).where(eq(schema.intelClients.id, link.clientId)).limit(1);
  if (!x || !x.active) indisponivel();
  // último uso: no máximo uma gravação por hora
  await db.update(t).set({ lastUsedAt: now }).where(and(eq(t.id, link.id), or(isNull(t.lastUsedAt), lt(t.lastUsedAt, new Date(now.getTime() - HORA)))));
  const reps = await db.select().from(schema.clientReports).where(eq(schema.clientReports.clientId, x.id)).orderBy(desc(schema.clientReports.period));
  const br = reps.find((r) => r.kind === 'briefing');
  const b = br ? (br.payload as ClientBriefing) : null;
  const data: AssinanteDados = {
    cliente: { nome: x.name, programas: x.ownPrograms.map(programName), concorrentes: x.competitors.map(programName) },
    acessoAte: link.expiresAt.toISOString(),
    briefing: b && br ? {
      semana: b.week, calculadoEm: br.computedAt.toISOString(), manchete: b.headline,
      proprias: b.own.map((o) => ({ rotulo: o.label, bonus: o.bonusPct, nota: o.score, vistaEm: o.firstSeenAt, link: o.url })),
      concorrentes: b.competitors.map((o) => ({ rotulo: o.label, bonus: o.bonusPct, nota: o.score, vistaEm: o.firstSeenAt, link: o.url, atencao: o.attention })),
      deOlho: b.watch.map((w) => ({ rotulo: w.label, chance: w.band, bonusTipico: w.typicalBonus })),
      regras: b.rules.map((r) => ({ link: r.url, detectadaEm: r.detectedAt, assuntos: r.topics, frasesNovas: r.added, frasesRetiradas: r.removed })),
      regulacao: (b.regulatory ?? []).map((r) => ({ titulo: r.title, link: r.url, tipo: r.kind, projeto: r.bill, publicadoEm: r.publishedAt })),
      milheiro: b.milheiro.map((m) => ({ programa: m.name, mediana30d: m.median30d, citacoes: m.quotes })),
    } : null,
    paineis: reps.filter((r) => r.kind === 'painel').slice(0, 4).map((r) => {
      const p = r.payload as QuarterPanel;
      return {
        trimestre: p.quarter,
        programas: p.programs.map((g) => ({
          programa: g.name, proprio: g.own, campanhas: g.campaigns, bonusMedio: g.meanBonus, maiorBonus: g.maxBonus, notaMedia: g.meanScore, ofertasFortes: g.strongOffers,
          participacao: p.shareOfVoice.find((s) => s.program === g.program)?.share ?? 0,
        })),
      };
    }),
  };
  return json({ data }, 200, CABECALHOS);
};

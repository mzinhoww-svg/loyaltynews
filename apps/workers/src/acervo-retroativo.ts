// Acervo retroativo (pedido do proprietário, 17/12/2026): publicar as barradas recuperáveis, sobretudo as recusadas só por serem antigas
// (mais de 7 dias), com a DATA ORIGINAL do fato, para povoar o site e os históricos. Parte da fila de reavaliação (PR 260), das de maior nota.
//  - Modelo barato: a redação usa o Haiku (LN_ACERVO_MODEL_DRAFT) e a checagem e a revisão usam o Sonnet (LN_ACERVO_MODEL_CHECK), um
//    modelo distinto do redator, como exige a DP-116. A triagem segue no modelo de triagem. Nenhuma regra afrouxa: gate determinístico,
//    anti-cópia, todos os claims "pass", termo proibido e recibo continuam no pipeline e no servidor.
//  - Data: o registro ganha `retroativa.dataOriginal` (data do fato na fonte) e o web grava esse valor em articles.publicado_em. Fato antigo
//    não disputa o topo da home e nunca vai ao LinkedIn (o gancho de redes não é chamado aqui).
//  - Orçamento: antes de cada lote o gasto do mês é lido no ledger; com o uso em LN_ACERVO_PARA_EM_PCT (padrão 82) ou mais, nada roda.
//    Assim a Fábrica do dia a dia (degrau de 84% para tarefas essenciais) nunca fica sem verba por causa do acervo. Subir o teto é do dono.
//    Além disso, o acervo tem verba própria no mês (US$ 30 em janeiro de 2027, US$ 2 nos demais; ver tetoDoMes): soma, no ledger, o gasto real das chamadas das
//    matérias que o acervo já processou no mês (a chave de idempotência começa pelo id da matéria).
//  - Seleção (sem modelo): decisão da régua 2.0 = PUBLICAR_IMEDIATAMENTE (PROMPT MASTER de 17/12: a régua decide, qualquer motivo original
//    menos duplicata; antes só "antiga" e "falha_tecnica"), nota >= LN_ACERVO_NOTA_MIN (padrão 60), data do fato conhecida,
//    fonte primária ou blog autorizado a ancorar, nenhuma decisão de pessoa (aprovar segue pela reentrada; recusar/monitorar ficam fora),
//    e sem o mesmo assunto de matéria já publicada (ou de outra do mesmo lote). A repetida recebe "recusar" do sistema, com o motivo.
//  - LN_ACERVO_DECISOES (21/12/2026, dono pediu para soltar as antigas): lista de decisões da régua aceitas, separadas por vírgula
//    (padrão só PUBLICAR_IMEDIATAMENTE). REJEITAR e MANTER_NO_RADAR nunca entram (fora do tema, duplicata, oferta vencida, nota baixa).
//    A contagem por decisão e faixa de nota sai no log da subida ("acervo retroativo: elegíveis ...").
//  - LN_ACERVO_RETROATIVO=off desliga; LN_ACERVO_POR_RODADA (padrão 5, máx. 20) limita o lote. Logs: só contagens e códigos.
import { agrupavel, mesmoAssunto, NOTA_VERSAO, type Evidence } from '@ln/editorial';
import { sql } from 'drizzle-orm';

export const ACERVO_AUTOR = 'sistema:acervo';
/** Decisão da régua vigente que habilita o acervo (as demais ficam para pessoa, atualização, referência ou radar). */
export const ACERVO_DECISAO = 'PUBLICAR_IMEDIATAMENTE';
/** Decisões que o dono pode liberar para o acervo (LN_ACERVO_DECISOES). REJEITAR e MANTER_NO_RADAR ficam fora por desenho. */
export const ACERVO_DECISOES_POSSIVEIS = ['PUBLICAR_IMEDIATAMENTE', 'PUBLICAR_APOS_ATUALIZACAO', 'CONTEUDO_DE_REFERENCIA', 'REVISAO_HUMANA'] as const;
export function decisoesDoAcervo(env: Env): string[] {
  const pedidas = (env['LN_ACERVO_DECISOES'] ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
  const validas = pedidas.filter((d) => (ACERVO_DECISOES_POSSIVEIS as readonly string[]).includes(d));
  return validas.length ? [...new Set(validas)] : [ACERVO_DECISAO];
}
export const ACERVO_MODEL_DRAFT = 'claude-haiku-5-5';
export const ACERVO_MODEL_CHECK = 'claude-sonnet-5-5';
/** Com LN_OPENCODE_API_KEY (OpenCode Go, assinatura do dono, 17/12/2026): DeepSeek Flash tria e redige, DeepSeek Pro checa e revisa (DP-116). */
export const ACERVO_OPENCODE_DRAFT = 'deepseek-v4.1-flash';
export const ACERVO_OPENCODE_CHECK = 'deepseek-v4-pro';
const ehClaude = (m: string): boolean => m.trim().toLowerCase().startsWith('claude-');

type Env = Record<string, string | undefined>;
type DrizzleLike = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };
const linhas = async <R>(db: DrizzleLike, q: ReturnType<typeof sql>): Promise<R[]> => ((await db.execute(q)) as { rows: R[] }).rows;

export interface AcervoConfig {
  ligado: boolean; porRodada: number; notaMin: number; decisoes: string[]; paraEmPct: number; tetoMesMicro: number; draftModel: string; checkModel: string; triageModel?: string;
  /** Todos os modelos no OpenCode Go: sem custo marginal, então a parada por uso do orçamento e a verba do mês não se aplicam. */
  gratis: boolean;
  /** Intervalo do lote próprio do acervo, fora da rodada da Fábrica (0 = só no fim da rodada e na subida). */
  intervaloMin: number;
}

/**
 * Verba do acervo por mês (US$). Decisão do proprietário (card de 17/12/2026): US$ 30 só em janeiro de 2027; nos demais meses, US$ 2.
 * `LN_ACERVO_TETO_MES_USD` troca o valor de todos os meses; `LN_ACERVO_TETO_MES_USD_AAAA_MM` troca o de um mês só.
 */
// 2026-12 = 12 (2 + 10): card do proprietário de 17/12/2026 14:18Z, "Somar US$ 10 em dezembro" para as 117 P0 da régua 2.0.
export const ACERVO_TETO_POR_MES_USD: Readonly<Record<string, number>> = { '2026-12': 12, '2027-01': 30 };
export const ACERVO_TETO_PADRAO_USD = 2;
export function tetoDoMes(env: Env, mes: string): number {
  const ler = (k: string): number | null => { const raw = (env[k] ?? '').trim(); const n = Number(raw); return raw !== '' && Number.isFinite(n) && n >= 0 ? n : null; };
  return ler(`LN_ACERVO_TETO_MES_USD_${mes.replace('-', '_')}`) ?? ler('LN_ACERVO_TETO_MES_USD') ?? ACERVO_TETO_POR_MES_USD[mes] ?? ACERVO_TETO_PADRAO_USD;
}

/** `mes` no formato AAAA-MM (monthKey do ledger). */
export function acervoConfig(env: Env, mes = ''): AcervoConfig {
  const num = (k: string, padrao: number, min: number, max: number): number => {
    const raw = (env[k] ?? '').trim();
    const n = raw === '' ? padrao : Number(raw);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : padrao;
  };
  const opencode = !!env['LN_OPENCODE_API_KEY']?.trim();
  const draftModel = env['LN_ACERVO_MODEL_DRAFT']?.trim() || (opencode ? ACERVO_OPENCODE_DRAFT : ACERVO_MODEL_DRAFT);
  const checkModel = env['LN_ACERVO_MODEL_CHECK']?.trim() || (opencode ? ACERVO_OPENCODE_CHECK : ACERVO_MODEL_CHECK);
  const triageModel = env['LN_ACERVO_MODEL_TRIAGE']?.trim() || (opencode ? ACERVO_OPENCODE_DRAFT : undefined);
  const gratis = opencode && !ehClaude(draftModel) && !ehClaude(checkModel) && !!triageModel && !ehClaude(triageModel);
  const porRodada = num('LN_ACERVO_POR_RODADA', gratis ? 10 : 5, 0, 20);
  return {
    ligado: (env['LN_ACERVO_RETROATIVO'] ?? '').trim().toLowerCase() !== 'off' && porRodada > 0,
    porRodada,
    notaMin: num('LN_ACERVO_NOTA_MIN', 60, 0, 100),
    decisoes: decisoesDoAcervo(env),
    paraEmPct: num('LN_ACERVO_PARA_EM_PCT', 82, 0, 100),
    tetoMesMicro: Math.round(tetoDoMes(env, mes) * 1_000_000),
    draftModel, checkModel, ...(triageModel ? { triageModel } : {}),
    gratis,
    intervaloMin: num('LN_ACERVO_INTERVALO_MIN', gratis ? 20 : 0, 0, 1440),
  };
}

export interface CandidatoAcervo { articleId: string; editoria: string; nota: number; dataOriginal: string }

/** Código do bloqueio quando acaba a franquia do modelo: a matéria não foi julgada, só interrompida. */
export const FRANQUIA_ESGOTADA = 'budget_exhausted';
/**
 * Reentrada que o próprio acervo registrou, mas a franquia acabou no meio (22/12/2026: uma candidata saía da fila a cada 5 min sem ter sido
 * escrita). Volta a ser candidata; a decisão de uma pessoa continua valendo.
 */
const interrompida = sql`(u.usuario = ${ACERVO_AUTOR} AND u.decisao IN ('reentrou', 'reentrada_falhou') AND (a.record->'findings')::text LIKE ${`%"${FRANQUIA_ESGOTADA}"%`})`;

/** Candidatas na ordem da nota (maior primeiro; empate: fato mais recente). Lê só as colunas e o campo da data, nunca a tabela inteira. */
export async function candidatasAcervo(db: DrizzleLike, cfg: Pick<AcervoConfig, 'notaMin'> & Partial<Pick<AcervoConfig, 'decisoes'>>, limite: number): Promise<CandidatoAcervo[]> {
  if (limite <= 0) return [];
  const decisoes = cfg.decisoes?.length ? cfg.decisoes : [ACERVO_DECISAO];
  const r = await linhas<{ article_id: string; editoria: string; nota: number; data: string | null }>(db, sql`WITH ultima AS (
      SELECT DISTINCT ON (article_id) article_id, decisao, usuario FROM editorial_reavaliacao_decisao ORDER BY article_id, id DESC)
    SELECT r.article_id, r.editoria, r.nota, r.record->'original'->>'publicadoNaFonte' AS data
      FROM editorial_reavaliacao r
      JOIN editorial_article a ON a.article_id = r.article_id AND a.status = 'bloqueado'
      LEFT JOIN ultima u ON u.article_id = r.article_id
     WHERE r.versao = ${NOTA_VERSAO} AND r.nota >= ${cfg.notaMin} AND r.record->'nota'->>'decisao' IN (${sql.join(decisoes.map((d) => sql`${d}`), sql`, `)}) AND r.motivo_original <> 'duplicata'
       AND (u.article_id IS NULL OR ${interrompida})
       AND r.record->'original'->>'publicadoNaFonte' IS NOT NULL
     ORDER BY r.nota DESC, r.record->'original'->>'publicadoNaFonte' DESC, r.article_id
     LIMIT ${limite}`);
  return r.filter((x) => Number.isFinite(Date.parse(x.data ?? ''))).map((x) => ({ articleId: x.article_id, editoria: x.editoria, nota: Number(x.nota), dataOriginal: new Date(x.data!).toISOString() }));
}

/** Quantas barradas cada decisão da régua deixaria entrar no acervo, por faixa de nota (mesmos filtros de `candidatasAcervo`, sem lote). */
export async function contarElegiveisAcervo(db: DrizzleLike): Promise<Array<{ decisao: string; faixa: string; n: number }>> {
  const r = await linhas<{ decisao: string | null; faixa: string; n: number | string }>(db, sql`WITH ultima AS (
      SELECT DISTINCT ON (article_id) article_id, decisao, usuario FROM editorial_reavaliacao_decisao ORDER BY article_id, id DESC)
    SELECT r.record->'nota'->>'decisao' AS decisao,
           CASE WHEN r.nota >= 70 THEN '70+' WHEN r.nota >= 60 THEN '60-69' WHEN r.nota >= 50 THEN '50-59' ELSE '<50' END AS faixa,
           count(*) AS n
      FROM editorial_reavaliacao r
      JOIN editorial_article a ON a.article_id = r.article_id AND a.status = 'bloqueado'
      LEFT JOIN ultima u ON u.article_id = r.article_id
     WHERE r.versao = ${NOTA_VERSAO} AND r.motivo_original <> 'duplicata' AND (u.article_id IS NULL OR ${interrompida})
       AND r.record->'original'->>'publicadoNaFonte' IS NOT NULL
     GROUP BY 1, 2 ORDER BY 1, 2`);
  return r.map((x) => ({ decisao: x.decisao ?? '?', faixa: x.faixa, n: Number(x.n) }));
}

/**
 * Títulos (da fonte e da manchete) das matérias já publicadas ou aprovadas, com a data do fato: base do "mesmo assunto".
 * Registro sem lista de evidências (incidente de 17/12, PR 264) conta como lista vazia: json_array_elements falharia nele.
 */
export async function assuntosPublicados(db: DrizzleLike): Promise<Array<Pick<Evidence, 'title' | 'publishedAt'>>> {
  const r = await linhas<{ t: string | null; p: string | null }>(db, sql`
    SELECT e->>'title' AS t, e->>'publishedAt' AS p
      FROM editorial_article a, json_array_elements(CASE WHEN json_typeof(a.record->'evidences') = 'array' THEN a.record->'evidences' ELSE '[]'::json END) e
     WHERE a.status IN ('publicado', 'corrigido', 'aprovado')
    UNION ALL
    SELECT a.record->'draft'->>'headline' AS t, a.record->'evidences'->0->>'publishedAt' AS p
      FROM editorial_article a
     WHERE a.status IN ('publicado', 'corrigido', 'aprovado') AND a.record->'draft'->>'headline' IS NOT NULL`);
  return r.filter((x) => x.t).map((x) => ({ title: x.t!, publishedAt: x.p ?? null }));
}

export async function decidirAcervo(db: DrizzleLike, articleId: string, decisao: 'recusar' | 'reentrou' | 'reentrada_falhou', motivo: string, at: Date): Promise<void> {
  await db.execute(sql`INSERT INTO editorial_reavaliacao_decisao (article_id, decisao, usuario, motivo, at) VALUES (${articleId}, ${decisao}, ${ACERVO_AUTOR}, ${motivo.slice(0, 500)}, ${at.toISOString()})`);
}

const comoEvidencia = (x: Pick<Evidence, 'title' | 'publishedAt'>): Evidence =>
  ({ id: '', sourceId: '', url: '', canonicalUrl: '', fetchedAt: '', contentSha256: '', text: '', suspicious: false, suspiciousReasons: [], ...x });

/** Mesmo assunto de algo já publicado ou já escolhido no lote? Devolve o título que casou (para o motivo) ou null. */
export function repetida(ev: Pick<Evidence, 'title' | 'publishedAt'>, base: ReadonlyArray<Pick<Evidence, 'title' | 'publishedAt'>>): string | null {
  const a = comoEvidencia(ev);
  for (const b of base) if (mesmoAssunto(a, comoEvidencia(b))) return b.title;
  return null;
}

export interface LoteAcervo {
  retomar: Array<{ articleId: string; editoria: string; evidences: Evidence[]; dataOriginal: string }>;
  repetidas: Array<{ articleId: string; motivo: string }>;
  semAncora: Array<{ articleId: string }>;
}

/**
 * Monta o lote sem modelo: lê as candidatas (folga de 4x para as que caem), descarta a repetida e a de fonte que não sustenta matéria.
 * `getEvidences` devolve as evidências da barrada (registro da Fábrica) ou null se ela não está mais bloqueada.
 */
export async function montarLoteAcervo(deps: {
  db: DrizzleLike; cfg: AcervoConfig; getEvidences: (articleId: string) => Promise<Evidence[] | null>;
}): Promise<LoteAcervo> {
  const out: LoteAcervo = { retomar: [], repetidas: [], semAncora: [] };
  const candidatas = await candidatasAcervo(deps.db, deps.cfg, deps.cfg.porRodada * 4);
  if (!candidatas.length) return out;
  const base = await assuntosPublicados(deps.db);
  for (const c of candidatas) {
    if (out.retomar.length >= deps.cfg.porRodada) break;
    const evs = await deps.getEvidences(c.articleId);
    const ev = evs?.[0];
    if (!evs || !ev) continue;
    if (!agrupavel(ev)) { out.semAncora.push({ articleId: c.articleId }); continue; }
    const fato = { title: ev.title, publishedAt: ev.publishedAt ?? c.dataOriginal };
    const igual = repetida(fato, base);
    if (igual) { out.repetidas.push({ articleId: c.articleId, motivo: `acervo: mesmo assunto de "${igual.slice(0, 160)}"` }); continue; }
    out.retomar.push({ articleId: c.articleId, editoria: c.editoria, evidences: evs, dataOriginal: c.dataOriginal });
    base.push(fato);
  }
  return out;
}

/** Fração do teto mensal já usada (0 a 1+), ou null se não deu para ler (aí o acervo não roda). */
export type LerUsoOrcamento = () => Promise<number | null>;

export async function podeGastar(cfg: AcervoConfig, uso: LerUsoOrcamento): Promise<{ ok: boolean; usoPct: number | null }> {
  let frac: number | null;
  try { frac = await uso(); } catch { frac = null; }
  if (frac === null || !Number.isFinite(frac)) return { ok: false, usoPct: null };
  const usoPct = Math.round(frac * 1000) / 10;
  return { ok: usoPct < cfg.paraEmPct, usoPct };
}

/**
 * Gasto real (e reservado) do acervo no mês, em micro-dólares, e quantas matérias ele processou: soma as chamadas cujas chaves começam pelo
 * id de uma matéria com decisão do sistema do acervo. Mesmo critério de readMonthSpend (conciliada = real; reservada/pendente = teto).
 */
export async function gastoDoAcervo(db: DrizzleLike, month: string): Promise<{ micro: number; materias: number }> {
  const r = await linhas<{ s: string | number | null; n: string | number | null }>(db, sql`WITH feitas AS (
      SELECT DISTINCT article_id FROM editorial_reavaliacao_decisao WHERE usuario = ${ACERVO_AUTOR} AND decisao IN ('reentrou', 'reentrada_falhou'))
    SELECT COALESCE(SUM(CASE WHEN b.state = 'conciliada' THEN b.actual_microusd WHEN b.state IN ('reservada', 'pendente') THEN b.max_estimated_microusd ELSE 0 END), 0)::bigint AS s,
           COUNT(DISTINCT split_part(b.idempotency_key, ':', 1)) AS n
      FROM budget_reservations b JOIN feitas f ON f.article_id = split_part(b.idempotency_key, ':', 1)
     WHERE b.month_key = ${month}`);
  return { micro: Number(r[0]?.s ?? 0), materias: Number(r[0]?.n ?? 0) };
}

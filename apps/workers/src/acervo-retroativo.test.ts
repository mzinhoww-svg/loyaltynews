// Acervo retroativo (17/12/2026): seleção sem modelo das barradas antigas de nota alta, sem repetir assunto já publicado.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '@ln/db/testing';
import { NOTA_VERSAO, type Evidence } from '@ln/editorial';
import { acervoConfig, candidatasAcervo, contarElegiveisAcervo, decisoesDoAcervo, decidirAcervo, gastoDoAcervo, montarLoteAcervo, podeGastar, repetida } from './acervo-retroativo';

let t: Awaited<ReturnType<typeof createTestDb>>;
type Q = (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
let q: Q;
const corpo = 'A Smiles anunciou que clientes do cartão passam a acumular mais milhas no programa de fidelidade. '.repeat(6);
const ev = (id: string, title: string, publishedAt: string, sourceId = 'smiles-imprensa', tier?: 'secondary'): Evidence => ({
  id: `e-${id}`, sourceId, url: `https://exemplo.com.br/${id}`, canonicalUrl: `https://exemplo.com.br/${id}`, fetchedAt: '2026-12-17T00:00:00Z', contentSha256: 'x',
  title, text: corpo, publishedAt, suspicious: false, suspiciousReasons: [], ...(tier ? { sourceTier: tier } : {}),
});
const registros: Record<string, Evidence[]> = {};

async function barrada(id: string, nota: number, motivo: string, e: Evidence, status = 'bloqueado', decisao = 'PUBLICAR_IMEDIATAMENTE') {
  registros[id] = [e];
  const rec = { articleId: id, editoria: 'pontos', status, blockers: ['not_relevant'], findings: [{ code: 'stale_source', message: 'm' }], reviews: [], recheckCount: 0, updatedAt: '2026-12-17T00:00:00Z', evidences: [e] };
  await q(`INSERT INTO editorial_article (article_id, status, editoria, updated_at, record) VALUES ($1, $2, 'pontos', now(), $3::json)`, [id, status, JSON.stringify(rec)]);
  if (status !== 'bloqueado') return;
  const record = { original: { titulo: e.title, publicadoNaFonte: e.publishedAt }, nota: { decisao } };
  await q(`INSERT INTO editorial_reavaliacao (article_id, versao, at, nota, faixa, proposta, editoria, source_id, motivo_original, record)
           VALUES ($1, $2, now(), $3, 'relevante', 'revisao', 'pontos', $4, $5, $6::json)`, [id, NOTA_VERSAO, nota, e.sourceId, motivo, JSON.stringify(record)]);
}

beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: Q };
  q = async (sql, params) => ({ rows: (await c.query(sql, params)).rows });
  await barrada('a1', 90, 'antiga', ev('a1', 'Smiles amplia parceria com Gol e muda regras do Clube Smiles', '2026-11-20T10:00:00Z'));
  await barrada('a2', 85, 'antiga', ev('a2', 'Livelo lança campanha de transferência com bônus de 100% para Azul', '2026-11-02T10:00:00Z'));
  // mesmo assunto de a1, de outra fonte, mesma semana: fica de fora
  await barrada('a3', 80, 'antiga', ev('a3', 'Smiles amplia parceria com a Gol e muda regras do Clube', '2026-11-21T10:00:00Z', 'gol-ri'));
  // blog fora da lista de âncora: fica de fora
  await barrada('a4', 79, 'falha_tecnica', ev('a4', 'Azul Fidelidade tem novidade no cartão Itaú', '2026-11-10T10:00:00Z', 'blog-qualquer', 'secondary'));
  await barrada('a5', 50, 'antiga', ev('a5', 'Nota baixa não entra', '2026-11-10T10:00:00Z'));
  await barrada('a6', 95, 'fora_do_tema', ev('a6', 'Rejeitada pela régua não entra', '2026-11-10T10:00:00Z'), 'bloqueado', 'REJEITAR');
  await barrada('a8', 92, 'duplicata', ev('a8', 'Duplicata não entra', '2026-11-10T10:00:00Z'));
  await barrada('a7', 88, 'antiga', ev('a7', 'Decidida por pessoa não entra', '2026-11-10T10:00:00Z'));
  await q(`INSERT INTO editorial_reavaliacao_decisao (article_id, decisao, usuario, at) VALUES ('a7', 'monitorar', 'rev', now())`);
  // régua afrouxável pelo dono (LN_ACERVO_DECISOES, 21/12/2026): entra só se a decisão for liberada; radar nunca entra
  await barrada('a9', 75, 'antiga', ev('a9', 'Esfera muda regra de transferência para parceiros aéreos', '2026-10-15T10:00:00Z'), 'bloqueado', 'PUBLICAR_APOS_ATUALIZACAO');
  await barrada('a10', 80, 'antiga', ev('a10', 'Radar nunca entra no acervo', '2026-10-15T10:00:00Z'), 'bloqueado', 'MANTER_NO_RADAR');
  // já publicada sobre a Livelo, mesma data: a2 é repetida
  await barrada('p1', 0, '', ev('p1', 'Livelo lança campanha de transferência com bônus de 100% para a Azul Fidelidade', '2026-11-02T12:00:00Z'), 'publicado');
}, 60_000);
afterAll(async () => { await t.close(); });

describe('acervo retroativo', () => {
  it('configuração: ligado por padrão, lote 5, nota 60, para em 82%, Haiku redige e Sonnet checa', () => {
    expect(acervoConfig({})).toEqual({ ligado: true, porRodada: 5, notaMin: 60, decisoes: ['PUBLICAR_IMEDIATAMENTE'], paraEmPct: 82, tetoMesMicro: 2_000_000, draftModel: 'claude-haiku-5-5', checkModel: 'claude-sonnet-5-5', gratis: false, intervaloMin: 0 });
    expect(acervoConfig({ LN_OPENCODE_API_KEY: 'x' })).toMatchObject({ gratis: true, porRodada: 10, intervaloMin: 20, draftModel: 'deepseek-v4.1-flash', checkModel: 'deepseek-v4-pro', triageModel: 'deepseek-v4.1-flash' });
    expect(acervoConfig({ LN_OPENCODE_API_KEY: 'x', LN_ACERVO_MODEL_CHECK: 'claude-haiku-5-5' }).gratis).toBe(false);
    expect(acervoConfig({ LN_ACERVO_RETROATIVO: 'off' }).ligado).toBe(false);
    expect(acervoConfig({ LN_ACERVO_POR_RODADA: '0' }).ligado).toBe(false);
    expect(acervoConfig({ LN_ACERVO_POR_RODADA: '99' }).porRodada).toBe(20);
    expect(acervoConfig({ LN_ACERVO_TETO_MES_USD: '7.5' }).tetoMesMicro).toBe(7_500_000);
    // decisão do proprietário: US$ 30 só em janeiro de 2027
    expect(acervoConfig({}, '2026-12').tetoMesMicro).toBe(12_000_000);
    expect(acervoConfig({}, '2027-01').tetoMesMicro).toBe(30_000_000);
    expect(acervoConfig({}, '2027-02').tetoMesMicro).toBe(2_000_000);
    expect(acervoConfig({ LN_ACERVO_TETO_MES_USD_2027_01: '10' }, '2027-01').tetoMesMicro).toBe(10_000_000);
  });
  it('orçamento: para no limite e quando não dá para ler o uso', async () => {
    const cfg = acervoConfig({});
    expect(await podeGastar(cfg, async () => 0.801)).toEqual({ ok: true, usoPct: 80.1 });
    expect((await podeGastar(cfg, async () => 0.82)).ok).toBe(false);
    expect(await podeGastar(cfg, async () => null)).toEqual({ ok: false, usoPct: null });
    expect((await podeGastar(cfg, async () => { throw new Error('x'); })).ok).toBe(false);
  });
  it('candidatas: decisão PUBLICAR_IMEDIATAMENTE da régua 2.0, nota mínima, sem duplicata, sem decisão de pessoa, maior nota primeiro, com a data original', async () => {
    const c = await candidatasAcervo(t.db as never, { notaMin: 60 }, 20);
    expect(c.map((x) => x.articleId)).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(c[0]).toMatchObject({ editoria: 'pontos', nota: 90, dataOriginal: '2026-11-20T10:00:00.000Z' });
  });
  it('mesmo assunto: título parecido na mesma semana repete; em outro mês, não', () => {
    const base = [{ title: 'Smiles amplia parceria com Gol e muda regras do Clube Smiles', publishedAt: '2026-11-20T10:00:00Z' }];
    expect(repetida({ title: 'Smiles amplia parceria com a Gol e muda regras do Clube', publishedAt: '2026-11-21T00:00:00Z' }, base)).not.toBeNull();
    expect(repetida({ title: 'Smiles amplia parceria com a Gol e muda regras do Clube', publishedAt: '2026-08-01T00:00:00Z' }, base)).toBeNull();
  });
  it('registro publicado sem lista de evidências não derruba a leitura dos assuntos', async () => {
    await q(`INSERT INTO editorial_article (article_id, status, editoria, updated_at, record) VALUES ('p2', 'publicado', 'pontos', now(), $1::json)`,
      [JSON.stringify({ articleId: 'p2', status: 'publicado', evidences: null, draft: { headline: 'Manchete sem evidências' } })]);
    const lote = await montarLoteAcervo({ db: t.db as never, cfg: acervoConfig({}), getEvidences: async (id) => registros[id] ?? null });
    expect(lote.retomar.map((x) => x.articleId)).toEqual(['a1']);
  });
  it('lote: tira a repetida (de publicada e do próprio lote) e a fonte sem âncora', async () => {
    const lote = await montarLoteAcervo({ db: t.db as never, cfg: acervoConfig({}), getEvidences: async (id) => registros[id] ?? null });
    expect(lote.retomar.map((x) => x.articleId)).toEqual(['a1']);
    expect(lote.retomar[0]!.dataOriginal).toBe('2026-11-20T10:00:00.000Z');
    expect(lote.repetidas.map((x) => x.articleId).sort()).toEqual(['a2', 'a3']);
    expect(lote.semAncora.map((x) => x.articleId)).toEqual(['a4']);
  });
  it('LN_ACERVO_DECISOES: libera outras decisões da régua; REJEITAR e MANTER_NO_RADAR nunca entram', async () => {
    expect(decisoesDoAcervo({})).toEqual(['PUBLICAR_IMEDIATAMENTE']);
    expect(decisoesDoAcervo({ LN_ACERVO_DECISOES: 'publicar_imediatamente, PUBLICAR_APOS_ATUALIZACAO,REJEITAR,MANTER_NO_RADAR' })).toEqual(['PUBLICAR_IMEDIATAMENTE', 'PUBLICAR_APOS_ATUALIZACAO']);
    expect(decisoesDoAcervo({ LN_ACERVO_DECISOES: 'REJEITAR' })).toEqual(['PUBLICAR_IMEDIATAMENTE']);
    const c = await candidatasAcervo(t.db as never, { notaMin: 60, decisoes: decisoesDoAcervo({ LN_ACERVO_DECISOES: 'PUBLICAR_IMEDIATAMENTE,PUBLICAR_APOS_ATUALIZACAO,MANTER_NO_RADAR' }) }, 20);
    expect(c.map((x) => x.articleId)).toContain('a9');
    expect(c.map((x) => x.articleId)).not.toContain('a10');
    expect(c.map((x) => x.articleId)).not.toContain('a6');
  });
  it('contagem de elegíveis por decisão e faixa de nota (sem duplicata nem decisão de pessoa)', async () => {
    const c = await contarElegiveisAcervo(t.db as never);
    const n = (d: string, f: string) => c.find((x) => x.decisao === d && x.faixa === f)?.n ?? 0;
    expect(n('PUBLICAR_APOS_ATUALIZACAO', '70+')).toBe(1);
    expect(n('MANTER_NO_RADAR', '70+')).toBe(1);
    expect(n('REJEITAR', '70+')).toBe(1);
    expect(c.reduce((t2, x) => t2 + x.n, 0)).toBeGreaterThanOrEqual(7);
  });
  it('decisão do sistema tira a matéria das próximas rodadas', async () => {
    await decidirAcervo(t.db as never, 'a1', 'reentrou', 'acervo: publicado', new Date('2026-12-17T12:00:00Z'));
    const c = await candidatasAcervo(t.db as never, { notaMin: 60 }, 20);
    expect(c.map((x) => x.articleId)).not.toContain('a1');
  });
  it('interrompida pela franquia do modelo volta à fila; decisão de pessoa e bloqueio por outro motivo, não (22/12/2026)', async () => {
    const achado = (code: string) => q(`UPDATE editorial_article SET record = jsonb_set(record::jsonb, '{findings}', $1::jsonb)::json WHERE article_id IN ('a1', 'a7')`, [JSON.stringify([{ code, message: 'm' }])]);
    await achado('budget_exhausted');
    const ids = (await candidatasAcervo(t.db as never, { notaMin: 60 }, 20)).map((x) => x.articleId);
    expect(ids).toContain('a1');
    expect(ids).not.toContain('a7');
    await achado('unsupported_claim');
    expect((await candidatasAcervo(t.db as never, { notaMin: 60 }, 20)).map((x) => x.articleId)).not.toContain('a1');
  });
  it('gasto do acervo no mês: só as chamadas das matérias que o acervo processou', async () => {
    const ins = (id: string, key: string, state: string, actual: number | null, max: number, month = '2026-12') => q(
      `INSERT INTO budget_reservations (id, task_id, idempotency_key, month_key, route, provider, model, max_estimated_microusd, actual_microusd, state, task_class, generation_id)
       VALUES ($1, 'editorial_draft', $2, $3, 'review', 'anthropic', 'claude-haiku-5-5', $4, $5, $6, 'essential', 'g-' || $1)`, [id, key, month, max, actual, state]);
    await ins('r1', 'a1:draft:0', 'conciliada', 3_000, 50_000);
    await ins('r2', 'a1:factcheck:0', 'conciliada', 40_000, 160_000);
    await ins('r3', 'zz:draft:0', 'conciliada', 99_000, 160_000); // matéria do dia a dia: não conta
    await ins('r4', 'a1:review:0', 'conciliada', 40_000, 160_000, '2026-11'); // outro mês
    expect(await gastoDoAcervo(t.db as never, '2026-12')).toEqual({ micro: 43_000, materias: 1 });
  });
});

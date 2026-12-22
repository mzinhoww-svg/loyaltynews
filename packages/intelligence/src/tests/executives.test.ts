import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Db } from '../db';
import {
  DEFAULT_CONFIG, careerSummary, getExecutiveCard, listChangeSignals, listExecutiveCards, loadExecutiveCards, looksLikeMove, reviewChangeSignal,
  relatedArticles, nameVariants, scanExecutiveChanges, ingestBatch, INGEST_SCHEMA_VERSION, validateExecutiveCards, type ExecutiveCardsDataset,
} from '../index';
import { newDb } from './helpers';

let db: Db;
beforeEach(async () => { ({ db } = await newDb()); });
const ON = { ...DEFAULT_CONFIG, personIngestion: true };

const ds = (over: Partial<ExecutiveCardsDataset['people'][number]> = {}): ExecutiveCardsDataset => ({
  schemaVersion: 'executive-cards/1', datasetId: 'teste', collectedAt: '2026-12-16T20:45:00Z', collectedVia: 'teste', decision: 'DP-138',
  people: [{
    personName: 'Ana Teste Silva', orgName: 'Empresa Alfa', title: 'Head de Loyalty', segment: 'Banco / emissor',
    publicProfileUrl: 'https://www.linkedin.com/in/ana-teste', photo: '/intelligence/executivos/0123456789ab.webp',
    career: [{ org: 'Empresa Alfa', title: 'Head de Loyalty', from: '2024-01', to: null }, { org: 'Empresa Beta', title: 'Gerente', from: '2019-01', to: '2023-12' }],
    ...over,
  }],
});

describe('cards de executivos (DP-138)', () => {
  it('o conjunto do repositório é válido', () => {
    const real = JSON.parse(readFileSync(new URL('../../data/executivos-fidelidade.v1.json', import.meta.url), 'utf8'));
    expect(validateExecutiveCards(real)).toEqual([]);
    expect(real.people.length).toBeGreaterThan(100);
  });

  it('recusa campo fora do escopo (e-mail, telefone) e foto fora do padrão', () => {
    const bad = ds({ photo: 'https://media.licdn.com/x.jpg' }) as unknown as { people: Record<string, unknown>[] };
    bad.people[0]!.email = 'a@b.c';
    const issues = validateExecutiveCards(bad);
    expect(issues.join(' ')).toMatch(/chave não permitida email/);
    expect(issues.join(' ')).toMatch(/photo fora do padrão/);
  });

  it('sem a flag de pessoas não grava nada', async () => {
    const r = await loadExecutiveCards(db, ds(), DEFAULT_CONFIG);
    expect(r.ingested).toBe(0);
    expect(await listExecutiveCards(db)).toEqual([]);
  });

  it('carrega como "a confirmar", com foto e trajetória, e é idempotente', async () => {
    const r1 = await loadExecutiveCards(db, ds(), ON);
    expect(r1).toMatchObject({ ingested: 1, attributes: 1, rejected: 0 });
    await loadExecutiveCards(db, ds(), ON);
    const cards = await listExecutiveCards(db);
    expect(cards).toHaveLength(1);
    const c = cards[0]!;
    expect(c).toMatchObject({ name: 'Ana Teste Silva', title: 'Head de Loyalty', certainty: 'inferred', segment: 'Banco / emissor', photo: '/intelligence/executivos/0123456789ab.webp' });
    expect(c.career).toHaveLength(2);
    expect(await getExecutiveCard(db, c.id)).toMatchObject({ id: c.id });
    const moves = await db.query(`SELECT count(*)::int n FROM intelligence.move`);
    expect((moves.rows[0] as { n: number }).n).toBe(0);
  });

  it('pessoa que já existia sem perfil (ex.: citada em matéria) também ganha card e o link do perfil', async () => {
    await ingestBatch(db, {
      schemaVersion: INGEST_SCHEMA_VERSION,
      evidence: { sourceUrl: 'https://exemplo.test/materia', sourceName: 'Matéria', retrievedAt: '2026-11-01T00:00:00Z', contentHash: 'sha256:' + 'a'.repeat(64), excerpt: 'Ana Teste Silva, da Empresa Alfa' },
      observations: [{ personName: 'Ana Teste Silva', orgName: 'Empresa Alfa', title: 'Head de Loyalty', kind: 'present', observedAt: '2026-11-01T00:00:00Z', sourceLevel: 'secundaria' }],
    }, ON);
    const r = await loadExecutiveCards(db, ds(), ON);
    expect(r).toMatchObject({ attributes: 1, skipped: 0 });
    const cards = await listExecutiveCards(db);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.profileUrl).toBe('https://www.linkedin.com/in/ana-teste');
  });

  it('pessoa com cargo declarado em página oficial (ex.: alta administração) também ganha card', async () => {
    await ingestBatch(db, {
      schemaVersion: INGEST_SCHEMA_VERSION,
      evidence: { sourceUrl: 'https://empresa-alfa.test/diretoria', sourceName: 'Página oficial', retrievedAt: '2026-11-01T00:00:00Z', contentHash: 'sha256:' + 'b'.repeat(64), excerpt: 'Ana Teste Silva, Diretora Geral' },
      observations: [{ personName: 'Ana Teste Silva', orgName: 'Empresa Alfa', title: 'Diretora Geral', kind: 'present', observedAt: '2026-11-01T00:00:00Z' }],
    }, ON);
    const r = await loadExecutiveCards(db, ds(), ON);
    expect(r).toMatchObject({ attributes: 1, skipped: 0 });
    const cards = await listExecutiveCards(db);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ title: 'Diretora Geral', profileUrl: 'https://www.linkedin.com/in/ana-teste' });
  });

  it('resumo da trajetória sai só de dados estruturados', () => {
    expect(careerSummary(ds().people[0]!.career, new Date('2026-12-16T00:00:00Z'))).toBe('2 anos no cargo atual; antes: Empresa Beta');
    expect(careerSummary([])).toBeNull();
  });

  it('sinal de troca: exige nome completo e verbo de nomeação; grava uma vez e a revisão decide', async () => {
    await loadExecutiveCards(db, ds(), ON);
    expect(looksLikeMove('Ana Teste Silva', { url: 'https://x.invalid/a', title: 'Empresa Gama anuncia Ana Teste Silva como diretora' })).toBe(true);
    expect(looksLikeMove('Ana Teste Silva', { url: 'https://x.invalid/b', title: 'Ana Teste Silva fala sobre pontos' })).toBe(false);
    expect(looksLikeMove('Rafael G.', { url: 'https://x.invalid/c', title: 'Rafael G. assume' })).toBe(false);
    const search = async () => [
      { url: 'https://x.invalid/a', title: 'Empresa Gama anuncia Ana Teste Silva como nova diretora' },
      { url: 'https://x.invalid/b', title: 'Ana Teste Silva fala sobre pontos' },
    ];
    const r1 = await scanExecutiveChanges(db, search, { since: new Date('2026-11-01T00:00:00Z') });
    expect(r1).toMatchObject({ people: 1, searched: 1, signals: 1 });
    const r2 = await scanExecutiveChanges(db, search, { since: new Date('2026-11-01T00:00:00Z') });
    expect(r2.signals).toBe(0);
    const [s] = await listChangeSignals(db, { status: 'pendente' });
    expect(s).toMatchObject({ personName: 'Ana Teste Silva', sourceUrl: 'https://x.invalid/a' });
    expect((await listExecutiveCards(db))[0]!.pendingSignals).toBe(1);
    expect(await reviewChangeSignal(db, s!.id, 'descartado', 'editor@teste')).toBe(true);
    expect(await reviewChangeSignal(db, s!.id, 'confirmado', 'editor@teste')).toBe(false);
  });

  it('notícias ligadas: só matérias publicadas que citam o nome completo ou a empresa', async () => {
    expect(await relatedArticles(db, 'Ana Teste Silva', 'Empresa Alfa')).toEqual([]);
    await db.query(`INSERT INTO public.editorias (slug, nome) VALUES ('ex-teste', 'Teste') ON CONFLICT DO NOTHING`);
    const art = (id: string, titulo: string, status: string, dia: string) => db.query(
      `INSERT INTO public.articles (id, slug, titulo, resumo, corpo, editoria, status, publicado_em) VALUES ($1, $1, $2, 'r', 'c', 'ex-teste', $3, $4)`, [id, titulo, status, dia]);
    await art('a1', 'Ana Teste Silva assume área', 'publicado', '2026-12-01');
    await art('a2', 'Empresa Alfa lança campanha', 'publicado', '2026-12-02');
    await art('a3', 'Ana Teste Silva em rascunho', 'rascunho', '2026-12-03');
    await art('a4', 'Outra coisa', 'publicado', '2026-12-04');
    const r = await relatedArticles(db, 'Ana Teste Silva', 'Empresa Alfa');
    expect(r.map((a) => [a.slug, a.match])).toEqual([['a1', 'pessoa'], ['a2', 'empresa']]);
    // empresa é nome próprio e palavra inteira: "a esfera" da arena e "Milestones" não são a Esfera nem a Stone
    await art('b1', 'Arena com a esfera gigante abre em Orlando', 'publicado', '2026-12-06');
    await art('b2', 'Milestones do varejo', 'publicado', '2026-12-06');
    await art('b3', 'ESFERA dobra pontos', 'publicado', '2026-12-07');
    expect((await relatedArticles(db, 'X', 'Esfera')).map((x) => x.slug)).toEqual(['b3']);
    expect(await relatedArticles(db, 'X', 'Stone')).toEqual([]);
    expect(await relatedArticles(db, 'Ana', null)).toEqual([]);
    await art('a5', 'Carla Fonseca fala sobre o programa', 'publicado', '2026-12-05');
    expect((await relatedArticles(db, 'Carla Patricia Cabral Da Fonseca', null)).map((a) => a.slug)).toEqual(['a5']);
  });

  it('nameVariants: nome completo e a forma curta (primeiro + último sobrenome)', () => {
    expect(nameVariants('Carla Patricia Cabral Da Fonseca')).toEqual(['Carla Patricia Cabral Da Fonseca', 'Carla Fonseca']);
    expect(nameVariants('Martin Holdschmidt')).toEqual(['Martin Holdschmidt']);
    expect(nameVariants('Rafael A.')).toEqual(['Rafael A.']);
  });
});

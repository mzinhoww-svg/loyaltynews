import { afterAll, describe, expect, it } from 'vitest';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import { createTestDb } from '@ln/db/testing';
import { DP126_BASIS, InMemoryEditorialStore, checkImage, type ArticleRecord, type ImageDecision, type ImageJudge } from '@ln/editorial';
import { PgEditorialStore } from './editorial-store';
import { backfillImageBank, bankImageId, createImageBankHooks, medirFotoCom, ownHostsFrom, PgImageBank } from './image-bank';

const NOW = new Date('2026-12-07T18:00:00Z');
const FOTO = 'https://img.fonte.example/livelo-campanha.jpg';
const fonteImg = (url = FOTO): ImageDecision => ({ mode: 'source_image', sourceId: 'livelo-ri', url, credit: 'Reprodução/Livelo', creditLink: 'https://fonte.example/livelo', basis: { ...DP126_BASIS } });

/** Registro mínimo da matéria (só os campos que o banco lê). */
const rec = (id: string, status: string, headline: string, image: ImageDecision, editoria = 'pontos'): ArticleRecord => ({
  articleId: id, editoria, status, evidences: [{ sourceId: 'livelo-ri' }], blockers: [], findings: [], reviews: [], recheckCount: 0, updatedAt: NOW.toISOString(),
  draft: { headline, resumo: 'Clientes ganham bônus de pontos na transferência.', image, editoria },
} as unknown as ArticleRecord);

describe('banco de imagens no PostgreSQL', () => {
  const closers: Array<() => Promise<void>> = [];
  afterAll(async () => { for (const c of closers) await c(); });
  const fresh = async () => { const t = await createTestDb(); closers.push(t.close); return { db: t.db as unknown as Db, client: t.client }; };

  it('a mesma foto entra uma vez; busca por etiqueta em comum; uso conta e marca a data', async () => {
    const { db } = await fresh();
    const bank = new PgImageBank(db);
    const e = { id: bankImageId(FOTO), url: FOTO, credit: 'Reprodução/Livelo', creditLink: 'https://fonte.example/livelo', basis: { ...DP126_BASIS }, alt: null, tags: ['editoria:pontos', 'marca:livelo'], editoria: 'pontos', sourceId: 'livelo-ri', origin: 'materia' as const, firstArticleId: 'a1' };
    expect(await bank.add(e)).toBe(true);
    expect(await bank.add({ ...e, tags: ['marca:smiles'] })).toBe(false);
    expect(await bank.candidates(['marca:smiles'])).toEqual([]);
    const [c] = await bank.candidates(['marca:livelo', 'tema:hotel']);
    expect(c).toMatchObject({ url: FOTO, useCount: 0, lastUsedAt: null, basis: { kind: 'validated_exception' } });
    await bank.markUsed(e.id, NOW);
    expect((await bank.candidates(['editoria:pontos']))[0]).toMatchObject({ useCount: 1, lastUsedAt: NOW.toISOString() });
  });

  it('o banco recusa endereço sem https (CHECK da tabela)', async () => {
    const { client } = await fresh();
    await expect(client.query(`INSERT INTO image_bank (id, url, credit, credit_link, basis, tags, origin) VALUES ('x', 'http://a/b.jpg', 'c', 'https://l', '{}', '{}', 'materia')`)).rejects.toThrow(/image_bank_url_https/);
  });

  it('povoa com as fotos já publicadas: Fábrica e Portal; rascunho, ilustração e imagem do próprio portal ficam de fora; idempotente', async () => {
    const { db } = await fresh();
    const store = new PgEditorialStore(db);
    await store.putArticle(rec('f1', 'publicado', 'Livelo abre campanha de transferência', fonteImg()));
    await store.putArticle(rec('f2', 'aprovado', 'Smiles muda regras', fonteImg('https://img.fonte.example/smiles.jpg')));
    await store.putArticle(rec('f3', 'publicado', 'Azul amplia rotas', { mode: 'none', reason: 'sem imagem candidata' }));
    await db.insert(schema.editorias).values([{ slug: 'programas', nome: 'Programas de Fidelidade' }, { slug: 'pontos', nome: 'Pontos & Milhas' }] as never).onConflictDoNothing();
    await db.insert(schema.articles).values([
      { id: 'p1', slug: 'latam-pass-novidade', titulo: 'LATAM Pass lança novo nível de status', editoria: 'programas', corpo: 'x', resumo: 'r', status: 'publicado', publicadoEm: NOW,
        imagem: { url: 'https://cdn.latam.example/aviao.jpg', origem: 'fonte_terceiro', credito: 'Divulgação/LATAM', link: 'https://latam.example/n', baseDeDireito: 'excecao_validada' } },
      { id: 'p2', slug: 'ilustrada', titulo: 'Matéria com ilustração', editoria: 'pontos', corpo: 'x', resumo: 'r', status: 'publicado', publicadoEm: NOW,
        imagem: { url: 'https://cdn.example/i.png', origem: 'ilustracao_gerada', credito: 'Loyalty News', baseDeDireito: 'gerada_ia' } },
      { id: 'p3', slug: 'padrao', titulo: 'Matéria com imagem do portal', editoria: 'pontos', corpo: 'x', resumo: 'r', status: 'publicado', publicadoEm: NOW,
        imagem: { url: 'https://www.loyaltynews.com.br/og/editoria-pontos.png', origem: 'fonte_terceiro', credito: 'X', link: 'https://x.example', baseDeDireito: 'excecao_validada' } },
    ] as never);
    const bank = new PgImageBank(db);
    expect(await backfillImageBank({ db, store, bank })).toEqual({ lidas: 2, novas: 2 });
    expect(await backfillImageBank({ db, store, bank })).toEqual({ lidas: 2, novas: 0 });
    const latam = await bank.candidates(['marca:latam']);
    expect(latam.map((x) => x.url)).toEqual(['https://cdn.latam.example/aviao.jpg']);
    expect(latam[0]!.tags).toEqual(expect.arrayContaining(['editoria:programas', 'marca:latam']));
  });
});

describe('banco de imagens: ganchos da Fábrica', () => {
  const setup = async () => {
    const t = await createTestDb();
    const db = t.db as unknown as Db;
    const store = new InMemoryEditorialStore();
    const bank = new PgImageBank(db);
    const lines: string[] = [];
    const hooks = createImageBankHooks({ store, bank, log: (l) => lines.push(l), now: () => NOW });
    return { t, store, bank, lines, hooks };
  };

  it('matéria publicada com foto entra no banco; a próxima matéria da mesma marca sem imagem recebe essa foto, que passa no gate', async () => {
    const s = await setup();
    try {
      await s.hooks.collect(rec('a1', 'publicado', 'Livelo abre campanha de transferência bonificada', fonteImg()));
      const sem = rec('a2', 'aprovado', 'Livelo anuncia parceria com varejista', { mode: 'none', reason: 'sem imagem candidata' });
      await s.store.putArticle(sem);
      await s.hooks.illustrate(sem);
      const img = (await s.store.getArticle('a2'))!.draft!.image;
      expect(img).toMatchObject({ mode: 'source_image', url: FOTO, credit: 'Reprodução/Livelo', creditLink: 'https://fonte.example/livelo' });
      expect(checkImage(img).verdict).toBe('pass');
      expect((await s.bank.candidates(['marca:livelo']))[0]).toMatchObject({ useCount: 1 });
      expect(s.lines.join('\n')).toMatch(/guardada.*recebeu a foto/s);
    } finally { await s.t.close(); }
  });

  it('sem foto que case (outra marca) não mexe na matéria; matéria que já tem imagem não é tocada', async () => {
    const s = await setup();
    try {
      await s.hooks.collect(rec('a1', 'publicado', 'Livelo abre campanha de transferência bonificada', fonteImg()));
      const smiles = rec('a2', 'aprovado', 'Smiles anuncia parceria com varejista', { mode: 'none', reason: 'sem imagem candidata' });
      await s.store.putArticle(smiles);
      await s.hooks.illustrate(smiles);
      expect((await s.store.getArticle('a2'))!.draft!.image.mode).toBe('none');
      expect(s.lines.join('\n')).toMatch(/nenhuma foto casa com a2/);
      const com = rec('a3', 'aprovado', 'Livelo de novo', fonteImg('https://img.fonte.example/outra.jpg'));
      await s.store.putArticle(com);
      await s.hooks.illustrate(com);
      expect((await s.store.getArticle('a3'))!.draft!.image).toMatchObject({ url: 'https://img.fonte.example/outra.jpg' });
    } finally { await s.t.close(); }
  });

  it('foto pequena (ícone, miniatura) da fonte cai no banco; a pequena do banco sai dele; sem conseguir medir, a foto fica', async () => {
    const t = await createTestDb();
    try {
      const store = new InMemoryEditorialStore();
      const bank = new PgImageBank(t.db as unknown as Db);
      const MINI = 'https://img.fonte.example/mini-150.jpg';
      const ICONE = 'https://img.fonte.example/marca-32.png';
      const png = (w: number, h: number) => { const b = new Uint8Array(24); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); b.set([0x49, 0x48, 0x44, 0x52], 12); new DataView(b.buffer).setUint32(16, w); new DataView(b.buffer).setUint32(20, h); return b; };
      const pequena = medirFotoCom(async (u) => { if (u.includes('fora')) throw new Error('rede'); return u === MINI ? png(150, 150) : u === ICONE ? png(32, 32) : png(1200, 675); });
      const origens: Array<string | null | undefined> = [];
      const hooks = createImageBankHooks({ store, bank, log: () => {}, now: () => NOW, pequena, judge: async (i) => { origens.push(i.origem); return null; } });
      const antiga = rec('b2', 'publicado', 'Livelo amplia parceria de transferência bonificada', fonteImg());
      await store.putArticle(antiga);
      await hooks.collect(rec('b1', 'publicado', 'Livelo abre campanha de transferência bonificada', fonteImg(MINI)));
      await hooks.collect(antiga);
      const a = rec('a1', 'aprovado', 'Livelo lança campanha com bônus', fonteImg(ICONE));
      await store.putArticle(a);
      await hooks.illustrate(a);
      expect((await store.getArticle('a1'))!.draft!.image).toMatchObject({ mode: 'source_image', url: FOTO });
      expect(origens).toEqual(['Livelo amplia parceria de transferência bonificada']);
      const c = rec('a3', 'aprovado', 'Smiles de novo', fonteImg('https://img.fonte.example/fora.jpg'));
      await store.putArticle(c);
      await hooks.illustrate(c);
      expect((await store.getArticle('a3'))!.draft!.image).toMatchObject({ url: 'https://img.fonte.example/fora.jpg' });
    } finally { await t.close(); }
  });

  it('relevância: foto da fonte recusada pelo juiz cai no banco; banner recusado sai do banco; sem nada, fica sem foto (imagem da editoria)', async () => {
    const t = await createTestDb();
    try {
      const store = new InMemoryEditorialStore();
      const bank = new PgImageBank(t.db as unknown as Db);
      const lines: string[] = [];
      const BANNER = 'https://img.fonte.example/forum-arte.jpg';
      const ARTE = 'https://img.fonte.example/pesquisa.jpg';
      const judged: string[] = [];
      const judge: ImageJudge = async (img) => {
        judged.push(img.url);
        if (img.url === BANNER) return { fits: false, kind: 'not_a_photo', reason: 'arte de evento' };
        if (img.url === 'https://img.fonte.example/og-errada.jpg') return { fits: false, kind: 'off_topic', reason: 'sem relação' };
        return { fits: true, kind: 'ok', reason: '' };
      };
      const hooks = createImageBankHooks({ store, bank, log: (l) => lines.push(l), now: () => NOW, judge });
      await hooks.collect(rec('b1', 'publicado', 'Livelo abre campanha de transferência bonificada', fonteImg(BANNER)));
      await hooks.collect(rec('b2', 'publicado', 'Livelo amplia parceria de transferência bonificada', fonteImg()));
      const a = rec('a1', 'aprovado', 'Livelo lança campanha com bônus', fonteImg('https://img.fonte.example/og-errada.jpg'));
      await store.putArticle(a);
      await hooks.illustrate(a);
      expect((await store.getArticle('a1'))!.draft!.image).toMatchObject({ mode: 'source_image', url: FOTO });
      // na ordem do ranking o banner (menos usado/empate) pode vir antes: se veio, foi desativado
      if (judged.includes(BANNER)) expect((await bank.candidates(['marca:livelo'])).map((x) => x.url)).not.toContain(BANNER);
      // matéria cuja og:image é recusada e o banco não tem nada: fica sem foto
      const b = rec('a2', 'aprovado', 'Smiles muda regra de resgate', fonteImg('https://img.fonte.example/og-errada.jpg'));
      await store.putArticle(b);
      await hooks.illustrate(b);
      expect((await store.getArticle('a2'))!.draft!.image).toMatchObject({ mode: 'none' });
      expect(lines.join('\n')).toMatch(/foto da fonte recusada em a1/);
      // arte da própria fonte sobre o assunto: só fica quando o banco não tem foto que case
      const arte = createImageBankHooks({ store, bank, log: () => {}, now: () => NOW, judge: async (img) => img.url === ARTE ? { fits: false, kind: 'source_art', reason: 'infográfico' } : { fits: true, kind: 'ok', reason: '' } });
      for (const [id, manchete, fica] of [['a4', 'Smiles cresce em pesquisa', true], ['a5', 'Livelo cresce em pesquisa', false]] as const) {
        const m = rec(id, 'aprovado', manchete, fonteImg(ARTE));
        await store.putArticle(m);
        await arte.illustrate(m);
        const img = (await store.getArticle(id))!.draft!.image;
        expect(img.mode).toBe('source_image');
        expect(img.mode === 'source_image' && img.url === ARTE).toBe(fica);
      }
      // sem veredito (null): a foto da fonte fica
      const keep = createImageBankHooks({ store, bank, log: () => {}, now: () => NOW, judge: async () => null });
      const c = rec('a3', 'aprovado', 'Smiles de novo', fonteImg('https://img.fonte.example/og-errada.jpg'));
      await store.putArticle(c);
      await keep.illustrate(c);
      expect((await store.getArticle('a3'))!.draft!.image).toMatchObject({ url: 'https://img.fonte.example/og-errada.jpg' });
    } finally { await t.close(); }
  });

  it('hosts do próprio portal saem das variáveis do site', () => {
    expect(ownHostsFrom({ NEXT_PUBLIC_SITE_URL: 'https://www.loyaltynews.com.br', LN_SITE_URL: 'https://staging.ln.example' })).toEqual(['loyaltynews.com.br', 'staging.ln.example']);
  });
});

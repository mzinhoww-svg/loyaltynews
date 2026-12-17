// DP-141: carga das fichas de programas (arquivo REAL do pacote) num Postgres de teste.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTestDb } from '@ln/db/testing';
import { BUNDLED_PROGRAMAS, bootProgramas, fotoDoArquivo, validarArquivoProgramas, type ArquivoProgramas, type ProgramasConnection } from './programas-boot';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const ARQ = JSON.parse(readFileSync(new URL(`../../../${BUNDLED_PROGRAMAS}`, import.meta.url), 'utf8')) as ArquivoProgramas;
const AGORA = new Date('2026-12-17T03:00:00.000Z');
let t: Awaited<ReturnType<typeof createTestDb>>;
let conn: ProgramasConnection;
beforeAll(async () => {
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  conn = { db: { query: (async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows })) as ProgramasConnection['db']['query'] }, release: () => undefined };
}, 60_000);
afterAll(async () => { await t.close(); });
const q = <R>(sql: string, p?: unknown[]) => conn.db.query<R>(sql, p);

describe('arquivo de programas (DP-141)', () => {
  it('o arquivo do pacote passa na validação: todo bloco preenchido tem fonte e os textos cabem nos limites do banco', () => {
    expect(validarArquivoProgramas(ARQ)).toEqual([]);
    expect(ARQ.programas.length).toBeGreaterThanOrEqual(30);
  });
  it('recusa bloco preenchido sem fonte e resumo acima de 280 caracteres', () => {
    const ruim = structuredClone(ARQ);
    ruim.programas[0]!.fontes = { ...ruim.programas[0]!.fontes, acumulo: [] };
    ruim.programas[1]!.resumo = 'x'.repeat(281);
    const p = validarArquivoProgramas(ruim);
    expect(p.some((x) => x.includes('bloco acumulo preenchido sem fonte'))).toBe(true);
    expect(p.some((x) => x.includes('resumo acima de 280'))).toBe(true);
  });
  it('foto pública tem os mesmos campos da publicação do Studio (ProgramaPublico)', () => {
    const f = fotoDoArquivo(ARQ.programas[0]!, { parceiros: [], agora: AGORA.toISOString() });
    expect(Object.keys(f).sort()).toEqual(['acumulo', 'empresa', 'fontes', 'marca', 'niveis', 'nome', 'nomeClube', 'observacoes', 'parceiros', 'publicadoEm', 'resgate', 'resumo', 'site', 'slug', 'temClube', 'tipo', 'validade', 'verificadoEm'].sort());
  });
  it('não cita blog no texto da ficha (DP-128: crédito só no bloco de fontes)', () => {
    for (const p of ARQ.programas) {
      const texto = [p.resumo, p.acumulo, p.resgate, p.validade, p.observacoes, ...p.mudancas.map((m) => m.resumo)].join(' ').toLowerCase();
      expect(texto).not.toMatch(/passageiro de primeira|mestre das milhas/);
    }
  });
});

describe('carga na subida do worker (DP-141)', () => {
  it('sem a flag não conecta', async () => {
    let conectou = false;
    const r = await bootProgramas({ connect: async () => { conectou = true; return conn; }, flags: () => false, cwd: RAIZ });
    expect(r.status).toBe('off');
    expect(conectou).toBe(false);
  });

  it('cria e publica as fichas, com fontes, mudanças e revisão; a segunda subida não faz nada', async () => {
    await q(`INSERT INTO ln_brands (id, slug, official_name, status, created_at, updated_at) VALUES ('marca-livelo','livelo','Livelo','pendente',now(),now())`);
    // programa criado no Studio antes da carga: nunca é tocado
    await q(`INSERT INTO ln_programs (id, slug, name, kind, status, updated_at) VALUES ('studio-esfera','esfera','Esfera (Studio)','coalizao','rascunho',now())`);
    const r = await bootProgramas({ connect: async () => conn, flags: () => true, cwd: RAIZ, now: () => AGORA, log: () => undefined });
    expect(r).toMatchObject({ status: 'loaded', criados: ARQ.programas.length - 1, existentes: 1 });

    const esfera = (await q<{ name: string; published: unknown }>(`SELECT name, published FROM ln_programs WHERE slug = 'esfera'`)).rows[0]!;
    expect(esfera).toEqual({ name: 'Esfera (Studio)', published: null });

    const livelo = (await q<{ status: string; brand_id: string; motor_program_id: string; published: { parceiros: { slug: string | null; nome: string }[]; fontes: Record<string, unknown[]> }; transfer_partners: string[] }>(
      `SELECT status, brand_id, motor_program_id, published, transfer_partners FROM ln_programs WHERE slug = 'livelo'`)).rows[0]!;
    expect(livelo.status).toBe('publicado');
    expect(livelo.brand_id).toBe('marca-livelo');
    expect(livelo.motor_program_id).toBe('livelo');
    expect(livelo.transfer_partners).toContain('prog-latam-pass');
    expect(livelo.published.parceiros).toContainEqual({ slug: 'latam-pass', nome: 'LATAM Pass' });
    expect(Object.keys(livelo.published.fontes)).toContain('validade');

    const mud = (await q<{ c: string }>(`SELECT count(*) AS c FROM ln_program_changes WHERE status = 'publicado' AND program_id = 'prog-smiles'`)).rows[0]!;
    expect(Number(mud.c)).toBe(ARQ.programas.find((p) => p.slug === 'smiles')!.mudancas.length);
    const rev = (await q<{ c: string }>(`SELECT count(*) AS c FROM ln_revisions WHERE author_id = 'sistema:carga-programas'`)).rows[0]!;
    expect(Number(rev.c)).toBe(ARQ.programas.length - 1);
    const semFonte = (await q<{ c: string }>(`SELECT count(*) AS c FROM ln_program_changes c WHERE NOT EXISTS (SELECT 1 FROM ln_sources s WHERE s.id = c.source_id)`)).rows[0]!;
    expect(Number(semFonte.c)).toBe(0);

    const de2 = await bootProgramas({ connect: async () => conn, flags: () => true, cwd: RAIZ, now: () => AGORA, log: () => undefined });
    expect(de2).toMatchObject({ status: 'skipped', reason: 'nothing_to_create' });
  });
});

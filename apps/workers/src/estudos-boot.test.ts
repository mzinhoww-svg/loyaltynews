// Estudos com data marcada: carga cifrada num Postgres de teste, com uma chave só do teste, e a lista REAL do pacote.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTestDb } from '@ln/db/testing';
import { AUTOR_ESTUDOS, PASTA_ESTUDOS, bootEstudos, decifrarEstudo, validarLista, type EstudoDoPacote, type EstudosConnection } from './estudos-boot';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const CHAVE = 'ab'.repeat(32);
const AGORA = new Date('2027-01-05T12:00:00.000Z');
const pdf = (texto: string) => Buffer.from(`%PDF-1.7\n${texto}\n%%EOF`);
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
function cifrar(b: Buffer, slug: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', Buffer.from(CHAVE, 'hex'), iv);
  c.setAAD(Buffer.from(slug));
  const corpo = Buffer.concat([c.update(b), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]);
}
let dir: string;
const item = (slug: string, publicarEm: string, b: Buffer): EstudoDoPacote => ({ slug, titulo: `Estudo ${slug}`, resumo: 'Resumo do estudo de exemplo.', publicarEm, sha256: sha(b) });
function pacote(itens: [string, string, Buffer][]) {
  const p = join(dir, PASTA_ESTUDOS);
  mkdirSync(p, { recursive: true });
  for (const [slug, , b] of itens) writeFileSync(join(p, `${slug}.bin`), cifrar(b, slug));
  writeFileSync(join(p, 'lista.json'), JSON.stringify(itens.map(([s, d, b]) => item(s, d, b))));
}

let t: Awaited<ReturnType<typeof createTestDb>>;
let conn: EstudosConnection;
const q = <R>(sql: string, p?: unknown[]) => conn.db.query<R>(sql, p);
const subir = (env: Record<string, string> = { LN_ESTUDOS_CHAVE: CHAVE }, agora = AGORA, linhas: string[] = []) =>
  bootEstudos({ connect: async () => conn, env, cwd: dir, now: () => agora, log: (l) => linhas.push(l) });
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'estudos-'));
  t = await createTestDb();
  const c = t.client as unknown as { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  conn = { db: { query: (async (sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows })) as EstudosConnection['db']['query'] }, release: () => undefined };
}, 60_000);
afterAll(async () => { await t.close(); rmSync(dir, { recursive: true, force: true }); });

describe('pacote real', () => {
  const lista = JSON.parse(readFileSync(join(RAIZ, PASTA_ESTUDOS, 'lista.json'), 'utf8')) as EstudoDoPacote[];
  it('lista válida e nenhum PDF aberto no repositório', () => {
    expect(validarLista(lista)).toEqual([]);
    for (const e of lista) {
      const arq = join(RAIZ, PASTA_ESTUDOS, `${e.slug}.bin`);
      expect(existsSync(arq)).toBe(true);
      expect(readFileSync(arq).includes('%PDF-')).toBe(false);
    }
  });
  it('os guias que levam a /calculadoras não saem antes dela (07/01/2027)', () => {
    for (const s of ['sua-campanha-se-paga', 'quanto-custa-encerrar-um-programa']) expect(lista.find((e) => e.slug === s)!.publicarEm >= '2027-01-07').toBe(true);
  });
});

describe('carga na subida do worker', () => {
  it('sem a chave não conecta; chave malformada ou errada não grava e não aparece no log', async () => {
    pacote([['guia-um', '2027-01-07', pdf('um')]]);
    expect(await bootEstudos({ connect: async () => { throw new Error('conectou'); }, env: {}, cwd: dir })).toEqual({ status: 'off' });
    const log: string[] = [];
    expect((await subir({ LN_ESTUDOS_CHAVE: 'curta' }, AGORA, log)).status).toBe('skipped');
    expect(await subir({ LN_ESTUDOS_CHAVE: 'cd'.repeat(32) }, AGORA, log)).toMatchObject({ status: 'skipped', reason: 'invalid' });
    expect(log.join()).not.toContain('cdcd');
    expect((await q(`SELECT 1 FROM ln_estudos`)).rows).toHaveLength(0);
  });

  it('arquivo não abre com o nome de outro estudo', () => {
    const b = cifrar(pdf('um'), 'guia-um');
    expect(decifrarEstudo(b, 'guia-um', Buffer.from(CHAVE, 'hex'))).toEqual(pdf('um'));
    expect(() => decifrarEstudo(b, 'guia-dois', Buffer.from(CHAVE, 'hex'))).toThrow();
  });

  it('cria com data marcada, não repete e não toca em estudo do Studio', async () => {
    await q(`INSERT INTO ln_estudos (id, slug, titulo, resumo, status, criado_por, criado_em, atualizado_em) VALUES ('s-1','do-studio','Do Studio','Resumo escrito no Studio.','rascunho','u-1',now(),now())`);
    pacote([['guia-um', '2027-01-07', pdf('um')], ['do-studio', '2027-01-07', pdf('x')]]);
    expect(await subir()).toEqual({ status: 'loaded', criados: 1, atualizados: 0 });
    const [e] = (await q<{ status: string; publicado_em: Date; criado_por: string; conteudo: Uint8Array; tamanho: number }>(
      `SELECT e.status, e.publicado_em, e.criado_por, a.conteudo, a.tamanho FROM ln_estudos e JOIN ln_estudo_arquivos a ON a.estudo_id = e.id WHERE slug = 'guia-um'`)).rows;
    expect(e).toMatchObject({ status: 'publicado', criado_por: AUTOR_ESTUDOS, tamanho: pdf('um').length });
    expect(new Date(e!.publicado_em).toISOString()).toBe('2027-01-07T03:00:00.000Z');
    expect(Buffer.from(e!.conteudo)).toEqual(pdf('um'));
    expect((await q<{ status: string }>(`SELECT status FROM ln_estudos WHERE slug = 'do-studio'`)).rows[0]!.status).toBe('rascunho');
    expect(await subir()).toMatchObject({ status: 'skipped', reason: 'nothing_to_do' });
  });

  it('troca o PDF antes da data e deixa de trocar depois dela', async () => {
    const atual = async () => (await q<{ sha256: string }>(`SELECT a.sha256 FROM ln_estudo_arquivos a JOIN ln_estudos e ON e.id = a.estudo_id WHERE e.slug = 'guia-um'`)).rows[0]!.sha256;
    pacote([['guia-um', '2027-01-07', pdf('revisto')]]);
    expect(await subir()).toEqual({ status: 'loaded', criados: 0, atualizados: 1 });
    expect(await atual()).toBe(sha(pdf('revisto')));
    pacote([['guia-um', '2027-01-07', pdf('tarde demais')]]);
    expect(await subir(undefined, new Date('2027-01-07T03:00:00.000Z'))).toMatchObject({ reason: 'nothing_to_do' });
    expect(await atual()).toBe(sha(pdf('revisto')));
  });

  it('um arquivo com sha256 diferente recusa a carga inteira', async () => {
    pacote([['guia-dois', '2027-01-14', pdf('dois')], ['guia-tres', '2027-01-21', pdf('tres')]]);
    writeFileSync(join(dir, PASTA_ESTUDOS, 'guia-tres.bin'), cifrar(pdf('outro'), 'guia-tres'));
    expect(await subir()).toMatchObject({ status: 'skipped', reason: 'invalid' });
    expect((await q(`SELECT 1 FROM ln_estudos WHERE slug IN ('guia-dois','guia-tres')`)).rows).toHaveLength(0);
  });
});

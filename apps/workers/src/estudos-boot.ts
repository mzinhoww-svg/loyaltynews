// Estudos em PDF com data marcada: a redação deixa o arquivo no pacote e o worker grava em ln_estudos na subida, sem passar pelo Studio.
// O repositório é público e o PDF só sai para quem preenche o cadastro, por isso os arquivos (apps/workers/data/estudos/*.bin) vão cifrados
// (AES-256-GCM; ver infra/scripts/cifrar-estudo.mjs) e a chave fica só na variável LN_ESTUDOS_CHAVE do worker. Sem a chave, nada é carregado.
// Regras:
//  - cria SÓ estudo cujo slug ainda não existe, já publicado, com publicado_em na meia-noite de São Paulo do dia marcado. O portal só mostra
//    e só entrega o PDF a partir dessa hora (apps/web/app/api/_lib/ln-estudos.ts);
//  - estudo da própria carga que ainda não saiu recebe a versão nova do PDF, se o pacote trouxer outra; depois da data, só o Studio troca;
//  - título, resumo, data e status mudados no Studio nunca são tocados;
//  - trava de sessão e uma transação: arquivo com problema recusa a carga inteira antes de escrever.
// Logs: só contagens, nunca a chave.
import { createDecipheriv, createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const PASTA_ESTUDOS = 'apps/workers/data/estudos';
export const AUTOR_ESTUDOS = 'sistema:carga-estudos';
const LOCK_KEY = 'ln:estudos-boot';
const MAX_PDF = 20 * 1024 * 1024;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface EstudoDoPacote { slug: string; titulo: string; resumo: string; publicarEm: string; sha256: string }

type Query = <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
export interface EstudosConnection { db: { query: Query }; release: () => void }

export type EstudosBootResult =
  | { status: 'off' }
  | { status: 'skipped'; reason: 'file_missing' | 'invalid' | 'schema_missing' | 'locked' | 'nothing_to_do'; detail?: string }
  | { status: 'loaded'; criados: number; atualizados: number };

/** Chave de 32 bytes em hexadecimal; null quando não serve. */
export const chaveDe = (v: string | undefined): Buffer | null => (/^[0-9a-f]{64}$/i.test(v?.trim() ?? '') ? Buffer.from(v!.trim(), 'hex') : null);

/** Meia-noite de São Paulo (UTC-3, sem horário de verão desde 2019). */
export const meiaNoiteSP = (dia: string) => new Date(`${dia}T03:00:00.000Z`);

/** Arquivo = iv (12 bytes) + selo (16 bytes) + conteúdo. O slug entra como dado autenticado: um arquivo não abre com o nome de outro. */
export function decifrarEstudo(arquivo: Buffer, slug: string, chave: Buffer): Buffer {
  const d = createDecipheriv('aes-256-gcm', chave, arquivo.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(slug, 'utf8'));
  d.setAuthTag(arquivo.subarray(12, 28));
  return Buffer.concat([d.update(arquivo.subarray(28)), d.final()]);
}

/** Problemas da lista de estudos (os limites são os do Studio e do banco); vazia = pode carregar. */
export function validarLista(lista: unknown): string[] {
  if (!Array.isArray(lista)) return ['lista de estudos ilegível'];
  const p: string[] = [];
  const vistos = new Set<string>();
  for (const e of lista as EstudoDoPacote[]) {
    const erro = (m: string) => p.push(`${String(e?.slug ?? '(sem slug)')}: ${m}`);
    if (typeof e?.slug !== 'string' || !SLUG.test(e.slug) || e.slug.length > 80) erro('slug inválido');
    if (vistos.has(e?.slug)) erro('slug repetido');
    vistos.add(e?.slug);
    if (typeof e?.titulo !== 'string' || e.titulo.length < 3 || e.titulo.length > 200) erro('título fora de 3 a 200 caracteres');
    if (typeof e?.resumo !== 'string' || e.resumo.length < 10 || e.resumo.length > 2000) erro('resumo fora de 10 a 2000 caracteres');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e?.publicarEm ?? '') || Number.isNaN(meiaNoiteSP(e.publicarEm).getTime())) erro('data inválida');
    if (!/^[0-9a-f]{64}$/.test(e?.sha256 ?? '')) erro('sha256 inválido');
  }
  return p;
}

export async function bootEstudos(opts: {
  connect: () => Promise<EstudosConnection>;
  env?: Record<string, string | undefined>;
  log?: (line: string) => void;
  cwd?: string;
  now?: () => Date;
}): Promise<EstudosBootResult> {
  const log = opts.log ?? ((l: string) => console.log(l));
  const valor = (opts.env ?? process.env).LN_ESTUDOS_CHAVE;
  if (!valor) return { status: 'off' };
  const recusar = (detail: string): EstudosBootResult => { log(`[estudos] não carregado: ${detail}`); return { status: 'skipped', reason: 'invalid', detail }; };
  const chave = chaveDe(valor);
  if (!chave) return recusar('LN_ESTUDOS_CHAVE fora do formato (64 caracteres hexadecimais)');
  const pasta = resolve(opts.cwd ?? process.cwd(), PASTA_ESTUDOS);
  if (!existsSync(resolve(pasta, 'lista.json'))) { log('[estudos] não carregado: lista ausente no pacote'); return { status: 'skipped', reason: 'file_missing' }; }
  let lista: EstudoDoPacote[];
  try { lista = JSON.parse(readFileSync(resolve(pasta, 'lista.json'), 'utf8')) as EstudoDoPacote[]; } catch { return recusar('lista de estudos ilegível'); }
  const problemas = validarLista(lista);
  if (problemas.length) return recusar(problemas[0]!);

  const conn = await opts.connect();
  const q = conn.db.query;
  let locked = false;
  try {
    const reg = await q<{ t: string | null }>(`SELECT to_regclass('public.ln_estudo_arquivos')::text AS t`);
    if (!reg.rows[0]?.t) { log('[estudos] não carregado: tabelas ausentes (migração 0061)'); return { status: 'skipped', reason: 'schema_missing' }; }
    const lk = await q<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY]);
    if (!lk.rows[0]?.ok) { log('[estudos] outra instância está carregando; pulado'); return { status: 'skipped', reason: 'locked' }; }
    locked = true;

    const agora = (opts.now ?? (() => new Date()))();
    const noBanco = new Map((await q<{ id: string; slug: string; criado_por: string; publicado_em: Date | string | null; sha256: string | null }>(
      `SELECT e.id, e.slug, e.criado_por, e.publicado_em, a.sha256 FROM ln_estudos e LEFT JOIN ln_estudo_arquivos a ON a.estudo_id = e.id`,
    )).rows.map((r) => [r.slug, r]));
    const novos = lista.filter((e) => !noBanco.has(e.slug));
    const trocas = lista.filter((e) => {
      const r = noBanco.get(e.slug);
      return r !== undefined && r.criado_por === AUTOR_ESTUDOS && r.publicado_em !== null && new Date(r.publicado_em) > agora && r.sha256 !== e.sha256;
    });
    if (!novos.length && !trocas.length) { log(`[estudos] nada a fazer (${lista.length} já existem)`); return { status: 'skipped', reason: 'nothing_to_do' }; }

    const pdfs = new Map<string, Buffer>();
    for (const e of [...novos, ...trocas]) {
      let pdf: Buffer;
      try { pdf = decifrarEstudo(readFileSync(resolve(pasta, `${e.slug}.bin`)), e.slug, chave); } catch { return recusar(`${e.slug}: arquivo ausente ou chave errada`); }
      if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-' || pdf.length > MAX_PDF) return recusar(`${e.slug}: o arquivo não é um PDF de até 20 MB`);
      if (createHash('sha256').update(pdf).digest('hex') !== e.sha256) return recusar(`${e.slug}: sha256 diferente do da lista`);
      pdfs.set(e.slug, pdf);
    }

    await q('BEGIN');
    try {
      for (const e of novos) {
        const id = `est-${e.slug}`;
        await q(
          `INSERT INTO ln_estudos (id, slug, titulo, resumo, acesso, patrocinador_brand_id, status, publicado_em, criado_por, criado_em, atualizado_em)
           VALUES ($1,$2,$3,$4,'aberto_com_cadastro',NULL,'publicado',$5,$6,$7,$7)`,
          [id, e.slug, e.titulo, e.resumo, meiaNoiteSP(e.publicarEm), AUTOR_ESTUDOS, agora],
        );
        await q(
          `INSERT INTO ln_estudo_arquivos (estudo_id, nome_arquivo, tipo, tamanho, sha256, conteudo, enviado_em) VALUES ($1,$2,'application/pdf',$3,$4,$5,$6)`,
          [id, `${e.slug}.pdf`, pdfs.get(e.slug)!.length, e.sha256, pdfs.get(e.slug)!, agora],
        );
      }
      for (const e of trocas) {
        const { id } = noBanco.get(e.slug)!;
        await q(
          `INSERT INTO ln_estudo_arquivos (estudo_id, nome_arquivo, tipo, tamanho, sha256, conteudo, enviado_em) VALUES ($1,$2,'application/pdf',$3,$4,$5,$6)
           ON CONFLICT (estudo_id) DO UPDATE SET nome_arquivo = $2, tamanho = $3, sha256 = $4, conteudo = $5, enviado_em = $6`,
          [id, `${e.slug}.pdf`, pdfs.get(e.slug)!.length, e.sha256, pdfs.get(e.slug)!, agora],
        );
        await q(`UPDATE ln_estudos SET atualizado_em = $2 WHERE id = $1`, [id, agora]);
      }
      await q('COMMIT');
    } catch (e) {
      await q('ROLLBACK').catch(() => undefined);
      throw e;
    }
    log(`[estudos] carga: ${novos.length} criado(s) com data marcada, ${trocas.length} PDF(s) trocado(s) antes da data`);
    return { status: 'loaded', criados: novos.length, atualizados: trocas.length };
  } finally {
    if (locked) await q(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}

// LN 2027 (DP-141): histórico de mudanças permanentes dos programas (2022 em diante), carregado na subida do worker.
// Complementa a carga das fichas (programas-boot.ts). O arquivo (apps/workers/data/programas-historico.v1.json) é texto da redação,
// uma entrada por mudança, cada uma com a publicação de origem como fonte. Regras:
//  - só grava em programa criado pela carga da redação (id `prog-<slug>`); programa cadastrado no Studio nunca é tocado;
//  - idempotente: id da mudança derivado do conteúdo; entrada cuja URL já é fonte de outra mudança do mesmo programa é pulada;
//  - só com a flag lnProgramas, numa conexão com trava consultiva e numa transação; arquivo inválido não escreve nada.
// Logs: só contagens.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgramasConnection } from './programas-boot';

export const BUNDLED_HISTORICO = 'apps/workers/data/programas-historico.v1.json';
const LOCK_KEY = 'ln:programas-historico';
const AUTOR = 'sistema:carga-programas';
const CATEGORIAS = ['regras', 'parceiros', 'clube', 'validade', 'nome_marca', 'outro'] as const;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTPS = (u: unknown) => typeof u === 'string' && u.startsWith('https://') && u.length <= 500 && !/^https:\/\/[^/]*@/.test(u);

export interface EntradaHistorico { slug: string; data: string; categoria: string; resumo: string; url: string; titulo: string }
export interface ArquivoHistorico { versao: string; mudancas: EntradaHistorico[] }

export type HistoricoBootResult =
  | { status: 'off'; reason: string }
  | { status: 'skipped'; reason: 'locked' | 'invalid' | 'schema_missing' | 'file_missing'; detail?: string }
  | { status: 'loaded'; inseridas: number; repetidas: number; semPrograma: number };

/** Valida o arquivo (pura). Vazia = pode carregar. */
export function validarHistorico(a: unknown): string[] {
  const p: string[] = [];
  const arq = a as ArquivoHistorico;
  if (!arq || typeof arq !== 'object' || typeof arq.versao !== 'string' || !Array.isArray(arq.mudancas)) return ['arquivo sem lista de mudanças'];
  arq.mudancas.forEach((m, i) => {
    const e = (t: string) => p.push(`#${i} ${m?.slug ?? ''}: ${t}`);
    if (!SLUG.test(String(m?.slug ?? ''))) e('slug inválido');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(m?.data)) || m.data < '2022-01-01') e('data inválida ou anterior a 2022');
    if (!(CATEGORIAS as readonly string[]).includes(m?.categoria)) e('categoria inválida');
    if (typeof m?.resumo !== 'string' || m.resumo.trim().length < 10 || m.resumo.length > 300) e('resumo fora de 10 a 300 caracteres');
    if (!HTTPS(m?.url) || typeof m?.titulo !== 'string' || m.titulo.length < 2 || m.titulo.length > 200) e('fonte inválida');
  });
  return p;
}

export const idDaEntrada = (m: EntradaHistorico) =>
  createHash('sha1').update(`${m.slug}|${m.data}|${m.categoria}|${m.url}`).digest('hex').slice(0, 16);

export async function bootHistoricoProgramas(opts: {
  connect: () => Promise<ProgramasConnection>;
  flags?: (f: 'lnProgramas') => boolean;
  log?: (line: string) => void;
  cwd?: string;
  now?: () => Date;
  path?: string;
}): Promise<HistoricoBootResult> {
  const log = opts.log ?? ((l: string) => console.log(l));
  let on: boolean;
  try { on = (opts.flags ?? (() => false))('lnProgramas') === true; } catch { on = false; }
  if (!on) return { status: 'off', reason: 'flag lnProgramas desligada (ADR-022)' };
  const path = resolve(opts.cwd ?? process.cwd(), opts.path ?? BUNDLED_HISTORICO);
  if (!existsSync(path)) { log('[programas-historico] não carregado: arquivo ausente no pacote'); return { status: 'skipped', reason: 'file_missing' }; }
  let arq: ArquivoHistorico;
  try { arq = JSON.parse(readFileSync(path, 'utf8')) as ArquivoHistorico; } catch { log('[programas-historico] não carregado: arquivo ilegível'); return { status: 'skipped', reason: 'invalid' }; }
  const problemas = validarHistorico(arq);
  if (problemas.length) {
    log(`[programas-historico] não carregado: ${problemas.length} problema(s); primeiro: ${problemas[0]}`);
    return { status: 'skipped', reason: 'invalid', detail: problemas[0] };
  }

  const conn = await opts.connect();
  const q = conn.db.query;
  let locked = false;
  try {
    const reg = await q<{ t: string | null }>(`SELECT to_regclass('public.ln_program_changes')::text AS t`);
    if (!reg.rows[0]?.t) { log('[programas-historico] não carregado: tabelas ausentes (migração 0057)'); return { status: 'skipped', reason: 'schema_missing' }; }
    const lk = await q<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY]);
    if (!lk.rows[0]?.ok) { log('[programas-historico] outra instância está carregando; pulado'); return { status: 'skipped', reason: 'locked' }; }
    locked = true;

    const ids = arq.mudancas.map((m) => `prog-${m.slug}`);
    const progs = new Set((await q<{ id: string }>(`SELECT id FROM ln_programs WHERE id = ANY($1::text[])`, [ids])).rows.map((r) => r.id));
    const ja = await q<{ program_id: string; url: string; id: string }>(
      `SELECT c.program_id, s.url, c.id FROM ln_program_changes c JOIN ln_sources s ON s.id = c.source_id WHERE c.program_id = ANY($1::text[])`,
      [[...progs]],
    );
    const urlsPorPrograma = new Set(ja.rows.map((r) => `${r.program_id}|${r.url}`));
    const idsExistentes = new Set(ja.rows.map((r) => r.id));
    const agora = (opts.now ?? (() => new Date()))().toISOString();

    let inseridas = 0, repetidas = 0, semPrograma = 0;
    const vistos = new Set<string>();
    await q('BEGIN');
    try {
      for (const m of arq.mudancas) {
        const pid = `prog-${m.slug}`;
        if (!progs.has(pid)) { semPrograma++; continue; }
        const h = idDaEntrada(m);
        const cid = `chg-h-${h}`;
        const chaveUrl = `${pid}|${m.url}`;
        // Mesma publicação já registrada neste programa (pela ficha ou por outra entrada): não duplica.
        if (idsExistentes.has(cid) || vistos.has(cid) || urlsPorPrograma.has(chaveUrl)) {
          // Já registrada: só alinha o título da fonte desta carga ao do arquivo (correção de rótulo, nunca o texto da mudança).
          await q(`UPDATE ln_sources SET title = $2 WHERE id = $1 AND title IS DISTINCT FROM $2`, [`src-h-${h}`, m.titulo]);
          repetidas++;
          continue;
        }
        vistos.add(cid);
        const sid = `src-h-${h}`;
        await q(`INSERT INTO ln_sources (id, url, title, verified_at, verified_by, note) VALUES ($1,$2,$3,$4,$5,NULL) ON CONFLICT (id) DO NOTHING`, [sid, m.url, m.titulo, agora, AUTOR]);
        const r = await q(
          `INSERT INTO ln_program_changes (id, program_id, date, category, summary, source_id, news_id, status, example, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,NULL,'publicado',false,$7) ON CONFLICT (id) DO NOTHING RETURNING id`,
          [cid, pid, m.data, m.categoria, m.resumo, sid, agora],
        );
        await q(`INSERT INTO ln_source_links (source_id, entity, entity_id, block) VALUES ($1,'program_change',$2,'geral') ON CONFLICT DO NOTHING`, [sid, cid]);
        if (r.rows.length) inseridas++; else repetidas++;
      }
      await q('COMMIT');
    } catch (e) {
      await q('ROLLBACK').catch(() => undefined);
      throw e;
    }
    log(`[programas-historico] carga ${arq.versao}: ${inseridas} mudanças novas, ${repetidas} já registradas, ${semPrograma} sem programa da carga`);
    return { status: 'loaded', inseridas, repetidas, semPrograma };
  } finally {
    if (locked) await q(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}

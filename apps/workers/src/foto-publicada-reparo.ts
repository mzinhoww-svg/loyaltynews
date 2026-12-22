// Conserto das fotos das matérias já publicadas (auditoria de 21/12/2026: 37 sem foto, ícones de 32 px, miniaturas de 150 px e a mesma
// foto em assuntos diferentes). Roda na subida do worker, uma vez por matéria e versão:
//  - candidata: matéria sem foto, com foto pequena/ícone, ou com foto emprestada de outra matéria (a dona da foto não é tocada);
//  - decide com o MESMO gancho da Fábrica (`illustrate`: tamanho original → juiz de relevância → banco → imagem da editoria); foto que já
//    está em outra matéria só entra depois das que ninguém usa (22/12/2026: a 1ª passada as proibia e 26 matérias ficaram sem foto);
//  - matéria sem foto no ar cujo rascunho tem a foto da fonte começa por ela: o juiz aceita a arte da fonte sobre o assunto como reserva;
//  - muda SÓ `articles.imagem`, como a reclassificação de editorias: rascunho e recibo ficam intactos e a matéria não aparece como corrigida;
//  - cada decisão grava uma linha em editorial_audit (ação foto.reparo), que também impede repetir na próxima subida;
//  - LN_REPARO_FOTOS=off desliga. Erro numa matéria não para as outras.
import { looksLikeNonPhoto, toPublishableContent, type ArticleRecord, type EditorialStore, type ImageDecision, type ImageJudge } from '@ln/editorial';
import { createImageBankHooks, type ImageBankRepo, type MedirFoto } from './image-bank';
import type { ReclassificacaoConnection } from './editorias-reclassificacao';

const LOCK_KEY = 'ln:foto-publicada-reparo';
export const REPARO_ACAO = 'foto.reparo';
export const REPARO_VERSAO = 'fotos-2';
const AUTOR = 'sistema:reparo-fotos';

export interface ReparoFotosReport { status: 'off' | 'locked' | 'done'; candidatas: number; trocadas: number; mantidas: number; semFoto: number; falhas: number }

interface Linha { id: string; titulo: string; url: string | null; link: string | null }

/** Dona da foto: o link do crédito é uma das fontes da própria matéria. As outras com a mesma foto a receberam do banco. */
const ehDona = (rec: ArticleRecord, link: string | null): boolean => !!link && rec.evidences.some((e) => e.url === link);

export async function repararFotosPublicadas(o: {
  connect: () => Promise<ReclassificacaoConnection>;
  store: EditorialStore; bank: ImageBankRepo; pequena: MedirFoto; judge?: ImageJudge; ownHosts?: readonly string[];
  env?: Record<string, string | undefined>; now?: () => Date; log?: (l: string) => void;
}): Promise<ReparoFotosReport> {
  const log = o.log ?? ((l: string) => console.log(l));
  const now = o.now ?? (() => new Date());
  const r: ReparoFotosReport = { status: 'done', candidatas: 0, trocadas: 0, mantidas: 0, semFoto: 0, falhas: 0 };
  if (((o.env ?? process.env)['LN_REPARO_FOTOS'] ?? '').toLowerCase() === 'off') return { ...r, status: 'off' };
  const conn = await o.connect();
  const q = conn.db.query;
  let locked = false;
  try {
    locked = Boolean((await q<{ ok: boolean }>(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_KEY])).rows[0]?.ok);
    if (!locked) return { ...r, status: 'locked' };
    const linhas = (await q<Linha>(`SELECT id, titulo, imagem->>'url' AS url, imagem->>'link' AS link FROM articles WHERE status IN ('publicado','corrigido') ORDER BY publicado_em DESC NULLS LAST`)).rows;
    const feitas = new Set((await q<{ id: string }>(`SELECT record->>'target' AS id FROM editorial_audit WHERE record->>'action' = $1 AND record->>'detail' LIKE $2`, [REPARO_ACAO, `${REPARO_VERSAO};%`])).rows.map((x) => x.id));
    // 1ª passada (fotos-1): quem já tem foto está resolvido; só as que ficaram sem voltam
    const antes = new Set((await q<{ id: string }>(`SELECT record->>'target' AS id FROM editorial_audit WHERE record->>'action' = $1 AND record->>'detail' LIKE 'fotos-1;%'`, [REPARO_ACAO])).rows.map((x) => x.id));
    const porUrl = new Map<string, Linha[]>();
    for (const l of linhas) if (l.url) porUrl.set(l.url, [...(porUrl.get(l.url) ?? []), l]);
    const emUso = new Set(porUrl.keys());

    for (const l of linhas) {
      if (feitas.has(l.id) || (l.url && antes.has(l.id))) continue;
      try {
        const rec = await o.store.getArticle(l.id);
        if (!rec?.draft) continue; // matéria escrita no Studio: quem escolhe a foto é a redação
        const outras = l.url ? porUrl.get(l.url)!.filter((x) => x.id !== l.id) : [];
        const emprestada = outras.length > 0 && !ehDona(rec, l.link);
        const ruim = !l.url || looksLikeNonPhoto(l.url) || (await o.pequena(l.url)) === true;
        if (!ruim && !emprestada) continue;
        if (!ruim && !o.judge) continue; // foto emprestada só o juiz decide
        r.candidatas++;
        let semVeredito = false;
        // parte da foto que está NO AR (o rascunho pode já não ser igual a ela)
        const atual: ImageDecision = !l.url ? (rec.draft.image.mode === 'source_image' ? rec.draft.image : { mode: 'none', reason: 'sem foto no ar' })
          : rec.draft.image.mode === 'source_image' ? { ...rec.draft.image, url: l.url } : rec.draft.image;
        const partida = atual.mode === 'source_image' ? atual.url : null;
        let nova: ImageDecision = atual;
        const hooks = createImageBankHooks({
          store: { getArticle: (id: string) => o.store.getArticle(id), putArticle: async (x: ArticleRecord) => { nova = x.draft!.image; } } as unknown as EditorialStore,
          bank: {
            add: async () => false, markUsed: (id, at) => o.bank.markUsed(id, at), deactivate: (id) => o.bank.deactivate(id),
            candidates: async (tags) => (await o.bank.candidates(tags)).filter((c) => c.url !== partida)
              .map((c) => (emUso.has(c.url) ? { ...c, lastUsedAt: now().toISOString() } : c)),
          },
          pequena: o.pequena, now, log, ...(o.ownHosts ? { ownHosts: o.ownHosts } : {}),
          ...(o.judge ? {
            judge: async (img, art) => {
              const v = await o.judge!(emprestada && img.url === l.url ? { ...img, origem: outras[0]!.titulo } : img, art);
              if (!v && (img.url === partida || !l.url)) semVeredito = true;
              return v;
            },
          } : {}),
        });
        await hooks.illustrate({ ...rec, draft: { ...rec.draft, image: atual } });
        if (semVeredito && !l.url) continue; // sem juiz não se devolve foto que já foi recusada
        const imagem = toPublishableContent({ ...rec.draft, image: nova }).imagem as { url?: string } | null;
        const depois = imagem?.url ?? null;
        if (depois !== l.url) {
          await q(`UPDATE articles SET imagem = $1::jsonb WHERE id = $2 AND imagem->>'url' IS NOT DISTINCT FROM $3`, [imagem ? JSON.stringify(imagem) : null, l.id, l.url]);
          if (depois) { emUso.add(depois); r.trocadas++; } else r.semFoto++;
        } else {
          if (depois) r.mantidas++; else r.semFoto++;
          if (semVeredito) continue; // modelo fora do ar: tenta de novo na próxima subida
        }
        const at = now().toISOString();
        await q(`INSERT INTO editorial_audit (at, record) VALUES ($1, $2::json)`, [at, JSON.stringify({ at, userId: null, action: REPARO_ACAO, target: l.id, detail: `${REPARO_VERSAO}; ${l.url ?? 'sem foto'} -> ${depois ?? 'imagem da editoria'}; ${AUTOR}` })]);
      } catch (e) {
        r.falhas++;
        log(`[workers] reparo de fotos: ${l.id} falhou (${e instanceof Error ? e.message.slice(0, 120) : 'erro'})`);
      }
    }
    log(`[workers] reparo de fotos: ${r.candidatas} candidata(s), ${r.trocadas} trocada(s), ${r.mantidas} mantida(s), ${r.semFoto} com a imagem da editoria, ${r.falhas} falha(s)`);
    return r;
  } finally {
    if (locked) await q(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_KEY]).catch(() => undefined);
    conn.release();
  }
}

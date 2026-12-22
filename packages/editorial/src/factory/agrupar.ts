import type { Evidence } from '../types';
import { isOffTopicSecondary, isPermittedBlogAnchor } from '../rules/blog-anchor';

/**
 * Matéria com várias fontes (pedido do proprietário, 11/12/2026): até aqui cada item coletado virava uma matéria com uma fonte só,
 * e por isso todas saíam com cerca de 2 min. Na mesma rodada, itens de FONTES DIFERENTES sobre o mesmo assunto passam a entrar juntos
 * numa matéria: o primeiro na ordem da rodada (prioridade) lidera e os outros entram como evidências dela. Com mais material, o
 * formato por tamanho (factory/formato.ts) escolhe explicativa ou especial.
 *
 * Só entram itens que podem sustentar matéria sozinhos (fonte primária ou blog da lista DP-59) e que não estão fora das editorias:
 * blog fora da lista continua só como pista, com a regra de âncora de sempre. Determinístico, sem modelo.
 */

export interface ItemAgrupavel { articleId: string; sourceId: string; evidence: Evidence }
export interface Grupo<T extends ItemAgrupavel> { lider: T; juntos: T[] }

/** Máximo de itens juntados a um líder (a matéria fica com no máximo 4 fontes). */
export const MAX_JUNTOS = 3;
/** Janela entre as datas de publicação na fonte para considerar o mesmo assunto (sem data: não limita). */
export const JANELA_MS = 72 * 3_600_000;
/** Palavras significativas em comum no título e semelhança mínima (Jaccard) para considerar o mesmo assunto. */
export const MIN_COMUNS = 3;
export const MIN_JACCARD = 0.4;

const STOP = new Set([
  'para', 'pelo', 'pela', 'pelos', 'pelas', 'como', 'mais', 'menos', 'sobre', 'entre', 'após', 'apos', 'até', 'ate', 'com', 'sem',
  'que', 'dos', 'das', 'nos', 'nas', 'uma', 'umas', 'uns', 'por', 'seu', 'sua', 'seus', 'suas', 'este', 'esta', 'esse', 'essa',
  'isso', 'isto', 'aquele', 'aquela', 'novo', 'nova', 'novos', 'novas', 'veja', 'saiba', 'confira', 'agora', 'hoje', 'ainda',
  'também', 'tambem', 'quem', 'onde', 'quando', 'qual', 'quais', 'ter', 'tem', 'têm', 'será', 'sera', 'serão', 'pode', 'podem',
  'diz', 'dizem', 'faz', 'fazem', 'muda', 'mudam', 'ganha', 'ganham', 'oferece', 'oferecem', 'anuncia', 'anunciam', 'lança',
  'lanca', 'lançam', 'partir', 'desde', 'cada', 'todo', 'toda', 'todos', 'todas', 'ano', 'anos', 'dia', 'dias',
]);

/** Palavras do próprio setor, presentes em quase todo título: não contam como assunto em comum. */
const GENERICAS = new Set([
  'fidelidade', 'fidelizacao', 'programa', 'programas', 'pontos', 'ponto', 'milhas', 'milha', 'bonus', 'cliente', 'clientes', 'cartao',
  'cartoes', 'credito', 'viagem', 'viagens', 'turismo', 'compra', 'compras', 'transferencia', 'transferencias', 'passagem', 'passagens',
  'empresa', 'empresas', 'mercado', 'brasil', 'brasileiros', 'consumidor', 'consumidores', 'recompensa', 'recompensas', 'cashback',
  'desconto', 'descontos', 'oferta', 'ofertas', 'promocao', 'beneficio', 'beneficios', 'parceria', 'acumulo', 'resgate', 'voos', 'aereas',
]);

const normalizar = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const partes = (titulo: string): string[] => titulo.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const comNome = (w: string): boolean => /^\p{Lu}/u.test(w);

/**
 * Palavras significativas do título: sem acento, sem palavras vazias nem genéricas do setor; 4+ letras, número com 2+ dígitos ou nome
 * próprio curto (Gol, XP).
 */
export function palavrasDoTitulo(titulo: string): Set<string> {
  const out = new Set<string>();
  for (const orig of partes(titulo)) {
    const w = normalizar(orig);
    if (STOP.has(w) || GENERICAS.has(w)) continue;
    if (/^\d+$/.test(w) ? w.length >= 2 : w.length >= 4 || (comNome(orig) && w.length >= 2)) out.add(w);
  }
  return out;
}

/** Nomes próprios do título (palavra com inicial maiúscula que não é vazia nem genérica): o mesmo assunto precisa de um em comum. */
export function nomesDoTitulo(titulo: string): Set<string> {
  const out = new Set<string>();
  for (const orig of partes(titulo)) {
    const w = normalizar(orig);
    if (comNome(orig) && w.length >= 2 && !STOP.has(w) && !GENERICAS.has(w) && !/^\d+$/.test(w)) out.add(w);
  }
  return out;
}

export function mesmoAssunto(a: Evidence, b: Evidence): boolean {
  const ta = Date.parse(a.publishedAt ?? ''); const tb = Date.parse(b.publishedAt ?? '');
  if (Number.isFinite(ta) && Number.isFinite(tb) && Math.abs(ta - tb) > JANELA_MS) return false;
  const pa = palavrasDoTitulo(a.title ?? ''); const pb = palavrasDoTitulo(b.title ?? '');
  let comuns = 0;
  for (const w of pa) if (pb.has(w)) comuns++;
  const uniao = pa.size + pb.size - comuns;
  if (comuns < MIN_COMUNS || uniao === 0 || comuns / uniao < MIN_JACCARD) return false;
  const na = nomesDoTitulo(a.title ?? ''); const nb = nomesDoTitulo(b.title ?? '');
  for (const n of na) if (nb.has(n)) return true;
  return false;
}

/** Pode sustentar uma matéria sozinho e está dentro das editorias: só esses entram num grupo. */
export const agrupavel = (e: Evidence): boolean =>
  !isOffTopicSecondary(e) && (e.sourceTier !== 'secondary' || isPermittedBlogAnchor(e));

/**
 * Agrupa na ordem dada (a ordem da rodada, por prioridade): cada item ainda livre lidera e recebe os seguintes de outras fontes sobre
 * o mesmo assunto que ele (comparando com o líder, nunca em cadeia). Itens não agrupáveis saem como grupos de um só.
 */
export function agruparPorAssunto<T extends ItemAgrupavel>(itens: readonly T[]): Grupo<T>[] {
  const usados = new Set<string>();
  const grupos: Grupo<T>[] = [];
  for (const lider of itens) {
    if (usados.has(lider.articleId)) continue;
    usados.add(lider.articleId);
    const g: Grupo<T> = { lider, juntos: [] };
    grupos.push(g);
    if (!agrupavel(lider.evidence)) continue;
    const fontes = new Set([lider.sourceId]);
    for (const outro of itens) {
      if (g.juntos.length >= MAX_JUNTOS) break;
      if (usados.has(outro.articleId) || fontes.has(outro.sourceId) || !agrupavel(outro.evidence)) continue;
      if (!mesmoAssunto(lider.evidence, outro.evidence)) continue;
      g.juntos.push(outro); usados.add(outro.articleId); fontes.add(outro.sourceId);
    }
  }
  return grupos;
}

/** Bloqueios de redação/checagem que uma matéria com mais material pode superar (os de triagem e de fonte não entram). */
const BLOQUEIOS_SUPERAVEIS = new Set(['unsupported_claim', 'copy_literal', 'tone_lint', 'invalid_model_output', 'max_attempts', 'pending_timeout']);

export interface RegistroAnterior { articleId: string; status: string; blockers?: readonly string[]; updatedAt: string; evidences: readonly Evidence[] }

/** Pode entrar como evidência de um líder novo? Só barrada na redação ou na checagem e com fonte que se agrupa. */
export const registroSuperavel = (r: RegistroAnterior): boolean => {
  const b = r.blockers ?? [];
  const e = r.evidences[0];
  return r.status === 'bloqueado' && b.length > 0 && b.every((x) => BLOQUEIOS_SUPERAVEIS.has(x)) && !!e && agrupavel(e);
};

/** Só o que `anterioresDoMesmoAssunto` lê: a lista fica na memória a rodada inteira, então vai sem rascunho nem as demais evidências. */
export const resumoDoAnterior = (r: RegistroAnterior): RegistroAnterior =>
  ({ articleId: r.articleId, status: r.status, blockers: r.blockers ?? [], updatedAt: r.updatedAt, evidences: r.evidences.slice(0, 1) });

/**
 * Entre rodadas: a mesma pauta costuma chegar por outra fonte uma ou duas rodadas depois. Matérias BARRADAS na redação ou na checagem
 * nas últimas 72 h, sobre o mesmo assunto e de outra fonte, entram como evidência do novo líder (a antiga continua barrada; nunca se
 * junta uma publicada, aprovada ou em andamento, para não repetir matéria no site).
 */
export function anterioresDoMesmoAssunto(
  lider: ItemAgrupavel, ja: readonly ItemAgrupavel[], registros: readonly RegistroAnterior[], agoraMs: number, max = MAX_JUNTOS,
): Array<{ articleId: string; sourceId: string; evidence: Evidence }> {
  if (!agrupavel(lider.evidence) || max <= 0) return [];
  const fontes = new Set([lider.sourceId, ...ja.map((j) => j.sourceId)]);
  const urls = new Set([lider.evidence.canonicalUrl, ...ja.map((j) => j.evidence.canonicalUrl)]);
  const out: Array<{ articleId: string; sourceId: string; evidence: Evidence }> = [];
  for (const r of registros) {
    if (out.length >= max) break;
    if (!registroSuperavel(r)) continue;
    const t = Date.parse(r.updatedAt);
    if (!Number.isFinite(t) || agoraMs - t > JANELA_MS) continue;
    const e = r.evidences[0];
    if (!e || fontes.has(e.sourceId) || urls.has(e.canonicalUrl) || !mesmoAssunto(lider.evidence, e)) continue;
    out.push({ articleId: r.articleId, sourceId: e.sourceId, evidence: e });
    fontes.add(e.sourceId); urls.add(e.canonicalUrl);
  }
  return out;
}

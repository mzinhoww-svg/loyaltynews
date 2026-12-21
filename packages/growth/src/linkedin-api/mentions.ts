import { escapeKeepingHashtags, mentionElement, type OrgMention } from './little-text';
import { EMPRESAS } from './empresas';

// Marcação de empresas nos posts do LinkedIn (pedido do proprietário, 16/12/2026): a menção real notifica a página citada e mostra o
// post a quem segue a empresa. Só PÁGINAS de empresa: o LinkedIn não deixa app de terceiro marcar perfil de pessoa (exige o URN do
// membro, que só o próprio membro entrega). O mapa nome → id da página fica em `empresas.ts`.
//
// A marcação entra NO PRÓPRIO TEXTO, na primeira citação natural da empresa (proprietário, 17/12/2026: "a @latam avisa
// assinantes..."; nada de linha separada "Na matéria:"). O LinkedIn só liga a menção quando o nome bate com o da página, então a
// citação vira o nome da página ("A Latam avisa" → "A @LATAM Airlines avisa"). Citação que é nome de produto ("Clube Latam Pass") não
// é trocada: `naoAntesDe` lista as palavras que, logo depois do apelido, indicam produto. A manchete (1ª linha), URLs e hashtags
// ficam intactas.

export interface CompanyPage extends OrgMention {
  /** Como a empresa aparece nas matérias (sem diferenciar maiúsculas). O nome da página já conta. */
  aliases: string[];
  /** Palavras que, logo depois do apelido, fazem dele nome de produto (ex.: "Latam Pass"): essa citação não é marcada. */
  naoAntesDe?: string[];
  /** Diferencia maiúsculas (para nomes que também são palavras comuns: "Azul", "Esfera", "GOL"). */
  exato?: boolean;
  /**
   * Programa/produto de uma empresa que não tem página própria ("Azul Fidelidade", "LATAM Pass"): a citação fica como está e a
   * página da empresa dona entra logo depois, entre parênteses ("o Azul Fidelidade (@Azul Linhas Aéreas Brasileiras) muda").
   * Aqui o nome da página NÃO conta como apelido. Cada empresa é marcada uma vez só (o que vier primeiro no texto).
   */
  manterTexto?: boolean;
}

export const LINKEDIN_COMPANY_PAGES: readonly CompanyPage[] = Object.freeze(EMPRESAS);

/** No máximo tantas marcações por post (mais que isso parece spam). */
export const MAX_MENTIONS = 10;

const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

function aliasRegex(alias: string, notBefore: readonly string[], exact = false): RegExp {
  const product = notBefore.length ? `(?!\\s+(?:${notBefore.map(escRe).join('|')})(?![\\p{L}\\p{N}_]))` : '';
  return new RegExp(`(?<![\\p{L}\\p{N}_@#/.])${escRe(alias)}(?![\\p{L}\\p{N}_])${product}`, exact ? 'gu' : 'giu');
}

/** Pedaço do texto: texto comum ou a citação marcada (o nome da página). */
export type MentionPart = string | OrgMention;

/**
 * Divide o texto nas citações a marcar: a PRIMEIRA citação natural de cada empresa do mapa (fora de URLs e hashtags, que não seja nome
 * de produto, e na manchete só quando a empresa não aparece no texto), no máximo `MAX_MENTIONS`. Sem empresa, devolve o texto inteiro num pedaço só.
 */
export function splitMentions(text: string, pages: readonly CompanyPage[] = LINKEDIN_COMPANY_PAGES): MentionPart[] {
  const firstBreak = text.indexOf('\n');
  const headlineEnd = firstBreak < 0 ? text.length : firstBreak;
  const blocked: Array<[number, number]> = [[0, headlineEnd]];
  for (const m of text.matchAll(/https?:\/\/\S+|#[\p{L}\p{N}_]+/gu)) blocked.push([m.index, m.index + m[0].length]);
  const inBlocked = (a: number, b: number) => blocked.some(([x, y]) => a < y && b > x);

  const hits: Array<{ at: number; end: number; page: CompanyPage }> = [];
  for (const page of pages) {
    let best: { at: number; end: number } | null = null;
    for (const alias of new Set(page.manterTexto ? page.aliases : [page.name, ...page.aliases])) {
      for (const m of text.matchAll(aliasRegex(alias, page.naoAntesDe ?? [], page.exato === true))) {
        const at = m.index, end = at + m[0].length;
        if (inBlocked(at, end)) continue;
        if (!best || at < best.at || (at === best.at && end > best.end)) best = { at, end };
        break;
      }
    }
    // só na manchete (Air Canada, 21/12/2026): marca ali, mas apenas quando o nome da página é o mesmo já escrito, para não mudar o título
    if (!best && firstBreak > 0 && !page.manterTexto) {
      const m = aliasRegex(page.name, page.naoAntesDe ?? [], true).exec(text.slice(0, headlineEnd));
      if (m) best = { at: m.index, end: m.index + m[0].length };
    }
    if (best) hits.push({ ...best, page });
  }
  hits.sort((a, b) => a.at - b.at || b.end - a.end);
  const chosen: typeof hits = [];
  for (const h of hits) {
    if (chosen.length >= MAX_MENTIONS || chosen.some((c) => c.page.orgId === h.page.orgId)) continue;
    if (!chosen.some((c) => h.at < c.end && h.end > c.at)) chosen.push(h);
  }

  const parts: MentionPart[] = [];
  let pos = 0;
  for (const h of chosen) {
    if (h.at > pos) parts.push(text.slice(pos, h.at));
    if (h.page.manterTexto) parts.push(`${text.slice(h.at, h.end)} (`, { name: h.page.name, orgId: h.page.orgId }, ')');
    else parts.push({ name: h.page.name, orgId: h.page.orgId });
    pos = h.end;
  }
  if (pos < text.length || !parts.length) parts.push(text.slice(pos));
  return parts;
}

const isMention = (p: MentionPart): p is OrgMention => typeof p !== 'string';

/** Empresas que serão marcadas, na ordem do texto. */
export function findCompanies(text: string, pages: readonly CompanyPage[] = LINKEDIN_COMPANY_PAGES): OrgMention[] {
  return splitMentions(text, pages).filter(isMention);
}

export interface CommentaryResult {
  /** Texto no formato little text, pronto para o campo `commentary`. */
  commentary: string;
  /** Páginas marcadas, na ordem do texto. */
  mentioned: OrgMention[];
}

/** Texto do post (o mesmo da mLabs) em little text, com a marcação na primeira citação de cada empresa. */
export function buildCommentary(text: string, pages: readonly CompanyPage[] = LINKEDIN_COMPANY_PAGES): CommentaryResult {
  const parts = splitMentions(text, pages);
  const commentary = parts.map((p) => (typeof p === 'string' ? escapeKeepingHashtags(p) : mentionElement(p))).join('');
  return { commentary, mentioned: parts.filter(isMention) };
}

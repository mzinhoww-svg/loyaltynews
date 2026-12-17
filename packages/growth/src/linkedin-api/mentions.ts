import { escapeKeepingHashtags, mentionElement, type OrgMention } from './little-text';
import { EMPRESAS } from './empresas';

// Marcação de empresas nos posts do LinkedIn (pedido do proprietário, 16/12/2026): a menção real notifica a página citada e mostra o
// post a quem segue a empresa. Só PÁGINAS de empresa: o LinkedIn não deixa app de terceiro marcar perfil de pessoa (exige o URN do
// membro, que só o próprio membro entrega). O mapa nome → id da página fica em `empresas.ts`.
//
// O texto da matéria NÃO é reescrito: o LinkedIn só liga a menção quando o nome entre colchetes bate com o nome da página, e trocar
// "Latam" por "LATAM Airlines" no meio de "Latam Pass" estragaria a frase. As empresas citadas entram numa linha própria antes do link:
// "Na matéria: @LATAM Airlines, @Smiles".

export interface CompanyPage extends OrgMention {
  /** Como a empresa aparece nas matérias (sem diferenciar maiúsculas). O nome da página já conta. */
  aliases: string[];
}

export const LINKEDIN_COMPANY_PAGES: readonly CompanyPage[] = Object.freeze(EMPRESAS);

/** No máximo tantas marcações por post (mais que isso parece spam). */
export const MAX_MENTIONS = 5;

export const MENTION_LINE_PREFIX = 'Na matéria:';

function aliasRegex(alias: string): RegExp {
  const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}_@#/.])${esc}(?![\\p{L}\\p{N}_])`, 'iu');
}

/** Empresas do mapa citadas no texto (fora de URLs), na ordem da primeira citação. */
export function findCompanies(text: string, pages: readonly CompanyPage[] = LINKEDIN_COMPANY_PAGES): CompanyPage[] {
  const readable = text.replace(/https?:\/\/\S+/g, ' ');
  const found: Array<{ at: number; page: CompanyPage }> = [];
  for (const page of pages) {
    let at = -1;
    for (const alias of new Set([page.name, ...page.aliases])) {
      const m = aliasRegex(alias).exec(readable);
      if (m && (at < 0 || m.index < at)) at = m.index;
    }
    if (at >= 0) found.push({ at, page });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.page).slice(0, MAX_MENTIONS);
}

export interface CommentaryResult {
  /** Texto no formato little text, pronto para o campo `commentary`. */
  commentary: string;
  /** Páginas marcadas, na ordem do texto. */
  mentioned: OrgMention[];
}

/**
 * Converte o texto do post (o mesmo que iria à mLabs) em little text, com a linha "Na matéria: @Empresa, …" antes da linha do link
 * quando alguma empresa do mapa é citada. Sem empresa do mapa, sai só o texto escapado (o mesmo post de antes).
 */
export function buildCommentary(text: string, pages: readonly CompanyPage[] = LINKEDIN_COMPANY_PAGES): CommentaryResult {
  const companies = findCompanies(text, pages);
  if (!companies.length) return { commentary: escapeKeepingHashtags(text), mentioned: [] };
  const lines = text.split('\n');
  let at = lines.findIndex((l) => /https?:\/\//.test(l));
  if (at < 0) at = lines.length;
  const head = escapeKeepingHashtags(lines.slice(0, at).join('\n')).replace(/\n+$/, '');
  const tail = escapeKeepingHashtags(lines.slice(at).join('\n'));
  const mention = `${MENTION_LINE_PREFIX} ${companies.map((c) => mentionElement(c)).join(', ')}`;
  const commentary = (tail ? `${head}\n\n${mention}\n\n${tail}` : `${head}\n\n${mention}`).replace(/\n+$/, '');
  return { commentary, mentioned: companies.map((c) => ({ name: c.name, orgId: c.orgId })) };
}

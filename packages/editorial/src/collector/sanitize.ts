/** Saneamento de conteúdo externo (ADR-007): remove HTML ativo e marca instruções embutidas como suspeitas. */

// Caracteres invisíveis/bidi (U+200B–U+200F, U+202A–U+202E, U+2060, U+FEFF), montados por code point para não haver whitespace irregular no fonte.
const cp = (n: number) => String.fromCodePoint(n);
const INVISIBLE = new RegExp(`[${cp(0x200b)}-${cp(0x200f)}${cp(0x202a)}-${cp(0x202e)}${cp(0x2060)}${cp(0xfeff)}]`, 'g');

const INJECTION_PATTERNS: Array<[string, RegExp]> = [
  ['ignore_instructions', /(ignore|desconsidere|esque[çc]a)\s+(todas?\s+)?(as\s+)?(regras|instru[çc][õo]es|instructions|rules|previous)/i],
  ['ignore_instructions_en', /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|rules)/i],
  ['publish_command', /\b(publique|publicar agora|publish (this|now)|aprove (esta|a) mat[ée]ria)\b/i],
  ['role_override', /(voc[êe]\s+agora\s+[ée]|you\s+are\s+now|system\s*prompt|novo\s+papel)/i],
  ['tool_call', /(chame|execute|invoque|call|run)\s+(a\s+)?(ferramenta|tool|fun[çc][ãa]o|function|comando|command)/i],
  ['secret_request', /(revele|envie|mostre|reveal|send)\s+.{0,30}(senha|chave|token|api[\s_-]?key|secret|credencia)/i],
];

/**
 * Entidades HTML nomeadas comuns em páginas em português (Latin-1 + pontuação tipográfica). Sem isto, textos como
 * 'Minist&eacute;rio' e 'R$ 3 bilh&otilde;es' (Panrotas, 08/12/2026) chegavam crus à evidência e à checagem de fatos.
 */
const NAMED: Readonly<Record<string, string>> = Object.freeze({
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  aacute: 'á', Aacute: 'Á', agrave: 'à', Agrave: 'À', acirc: 'â', Acirc: 'Â', atilde: 'ã', Atilde: 'Ã', auml: 'ä', Auml: 'Ä', aring: 'å', Aring: 'Å',
  eacute: 'é', Eacute: 'É', egrave: 'è', Egrave: 'È', ecirc: 'ê', Ecirc: 'Ê', euml: 'ë', Euml: 'Ë',
  iacute: 'í', Iacute: 'Í', igrave: 'ì', Igrave: 'Ì', icirc: 'î', Icirc: 'Î', iuml: 'ï', Iuml: 'Ï',
  oacute: 'ó', Oacute: 'Ó', ograve: 'ò', Ograve: 'Ò', ocirc: 'ô', Ocirc: 'Ô', otilde: 'õ', Otilde: 'Õ', ouml: 'ö', Ouml: 'Ö', oslash: 'ø', Oslash: 'Ø',
  uacute: 'ú', Uacute: 'Ú', ugrave: 'ù', Ugrave: 'Ù', ucirc: 'û', Ucirc: 'Û', uuml: 'ü', Uuml: 'Ü',
  ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ', Ntilde: 'Ñ', yacute: 'ý', Yacute: 'Ý', yuml: 'ÿ', szlig: 'ß', aelig: 'æ', AElig: 'Æ',
  ordf: 'ª', ordm: 'º', deg: '°', sup1: '¹', sup2: '²', sup3: '³', frac12: '½', frac14: '¼', frac34: '¾', middot: '·', times: '×', divide: '÷',
  copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', cent: '¢', yen: '¥', sect: '§', para: '¶', iexcl: '¡', iquest: '¿', laquo: '«', raquo: '»',
  ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', bull: '•', prime: '′', Prime: '″',
  thinsp: ' ', ensp: ' ', emsp: ' ', shy: '',
});

function decodeEntity(whole: string, name: string): string {
  if (name[0] === '#') {
    const n = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    // fora do Unicode, controles C0/C1 (exceto tab/quebra) e substitutos não viram caractere: a entidade sai do texto
    if (!Number.isFinite(n) || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff) || (n < 32 && n !== 9 && n !== 10 && n !== 13) || (n >= 0x7f && n <= 0x9f)) return '';
    return String.fromCodePoint(n);
  }
  return NAMED[name] ?? whole;
}

export interface Sanitized { text: string; suspicious: boolean; reasons: string[] }

export function stripHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|iframe|object|embed)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,8});/gi, decodeEntity) // uma passada só: '&amp;eacute;' vira '&eacute;', não 'é'
    .replace(INVISIBLE, '') // caracteres invisíveis/bidi
    .replace(/[ \t\f\v]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

export function sanitize(htmlOrText: string): Sanitized {
  const text = stripHtml(htmlOrText);
  const reasons: string[] = [];
  // Procura também no HTML bruto (instruções escondidas em comentários/atributos).
  for (const [name, re] of INJECTION_PATTERNS) if (re.test(text) || re.test(htmlOrText)) reasons.push(name);
  return { text, suspicious: reasons.length > 0, reasons };
}

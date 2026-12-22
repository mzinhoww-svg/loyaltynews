// Texto do resultado de busca: título até 65 letras e descrição entre 70 e 160 (spec seo_completo, R4).
// O título nunca é cortado aqui: ou cabe abreviado sem perder dado, ou sai inteiro, e o buscador encurta com reticências. Cortar por conta
// própria já trocou o sentido de manchetes ("com cupom", "até 17/12", "com acordo de salvaguardas" sumiam).
// Tudo puro. Só o `<title>` e a meta description passam por aqui: h1, og:title, headline e notícias do sitemap levam o título inteiro.

export const TITULO_MAX = 65;
export const DESCRICAO_MIN = 70;
export const DESCRICAO_MAX = 160;

/** Conta letras, não unidades UTF-16. */
const tamanho = (s: string): number => [...s].length;
const cabe = (s: string, max: number): boolean => tamanho(s) <= max;

// ---------------------------------------------------------------- formas mais curtas do mesmo dado

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES = `(${MESES.join('|')})`;
const numeroDoMes = (mes: string): number => MESES.indexOf(mes.toLowerCase()) + 1;
const PEQUENOS: Readonly<Record<string, string>> = { três: '3', quatro: '4', cinco: '5', seis: '6', sete: '7', oito: '8', nove: '9', dez: '10' };

/** Trocas que não perdem informação, da mais discreta para a mais visível. Aplicadas uma a uma, só até o título caber. */
const ABREVIACOES: readonly ((s: string) => string)[] = [
  (s) => s.replace(new RegExp(`(\\d{1,2})º? de ${MES}(?: de (\\d{4}))?`, 'gi'), (_, d: string, m: string, a?: string) => `${d}/${numeroDoMes(m)}${a ? `/${a}` : ''}`),
  (s) => s.replace(new RegExp(`${MES} de (\\d{4})`, 'gi'), (_, m: string, a: string) => `${m.slice(0, 3).toLowerCase()}/${a}`),
  (s) => s.replace(/, (em \d{4}), /g, ' $1 '),
  (s) => s.replace(/(R\$|US\$) ([\d.,]+) (mil|bil)h(?:ão|ões)/g, (_, moeda: string, n: string, escala: string) => `${moeda} ${n} ${escala[0]}i`),
  (s) => s.replace(/ (?:aponta|mostra|indica|revela) que /, ': '),
  (s) => s.replace(/ como forma de (?=\p{L}+[aei]r )/u, ' para '),
  (s) => s.replace(/Estados Unidos/g, 'EUA'),
  (s) => s.replace(/(\d{1,2}\/\d{1,2}\/)20(\d{2})/g, '$1$2'),
  (s) => s.replace(/ (três|quatro|cinco|seis|sete|oito|nove|dez) (?=\p{Ll})/gu, (_, n: string) => ` ${PEQUENOS[n]} `),
  // o programa é chamado só de "Azul" em outros pontos do site (nomeCurto)
  (s) => s.replace(/Azul Fidelidade/g, 'Azul'),
  (s) => s.replace(/(\d) (mil|bil)hões de (?=\p{Ll})/gu, (_, n: string, escala: string) => `${n} ${escala[0]}i de `),
  (s) => s.replace(/(\d) (mil|bil)hões (?=\p{Ll})/gu, (_, n: string, escala: string) => `${n} ${escala[0]}i `),
];

// ---------------------------------------------------------------- título

/** Título de busca da matéria: o original quando cabe; senão, a mesma informação abreviada; se nem assim couber, o original inteiro. */
export function tituloCurtoMateria(original: string, max = TITULO_MAX): string {
  const inteiro = original.replace(/\s+/g, ' ').trim();
  let curto = inteiro;
  for (const abreviar of ABREVIACOES) {
    if (cabe(curto, max)) return curto;
    curto = abreviar(curto);
  }
  return cabe(curto, max) ? curto : inteiro;
}

/** Primeira versão que cabe no título; se nenhuma couber, a última (escreva da mais completa para a mais curta). */
export function primeiroQueCabe(versoes: readonly string[], max = TITULO_MAX): string {
  return versoes.find((v) => cabe(v, max)) ?? tituloCurtoMateria(versoes.at(-1)!, max);
}

// ---------------------------------------------------------------- descrição

/** Fim de frase: pontuação seguida de maiúscula, número ou aspas. "St. Louis" e "Dr. Fulano" não são fim de frase. */
const FIM_DE_FRASE = /(?<!\b\p{Lu}\p{Ll}{0,2})[.!?]["”»')]*(?= [\p{Lu}\d"“«]|$)/gu;

/** Palavras inteiras que cabem, com reticências: quem lê sabe que o texto continua. */
function cortarNaPalavra(texto: string, max: number): string {
  const partes = texto.split(' ');
  while (partes.length > 1 && !cabe(partes.join(' '), max - 1)) partes.pop();
  return `${partes.join(' ').replace(/[\s.,;:–—-]+$/u, '')}…`;
}

/**
 * Meta description entre 70 e 160 letras: as frases inteiras que cabem; se nem a primeira couber, o começo dela com reticências.
 * `complemento` (outro fato da mesma página) entra só quando o texto é curto demais.
 */
export function descricaoSeo(texto: string, complemento = ''): string {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (tamanho(t) < DESCRICAO_MIN && complemento) return descricaoSeo(`${t}${t && !/[.!?]$/.test(t) ? '.' : ''} ${complemento}`);
  if (cabe(t, DESCRICAO_MAX)) return t;
  const frases = [...t.matchAll(FIM_DE_FRASE)].map((m) => t.slice(0, m.index + m[0].length)).filter((f) => cabe(f, DESCRICAO_MAX) && tamanho(f) >= DESCRICAO_MIN);
  return frases.at(-1) ?? cortarNaPalavra(t, DESCRICAO_MAX);
}

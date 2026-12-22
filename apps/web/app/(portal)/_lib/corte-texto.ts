// Cortes de texto para o resultado de busca: título até 65 letras e descrição entre 70 e 160 (spec seo_completo, R4).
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
  (s) => s.replace(/ \([^)]{1,4}\)/g, ''),
  // o programa é chamado só de "Azul" em outros pontos do site (nomeCurto)
  (s) => s.replace(/Azul Fidelidade/g, 'Azul'),
  // explicação entre vírgulas: "Fulano, ex-Empresa, como diretor"
  (s) => s.replace(/, \p{Ll}[^,;:\d]{3,40},(?= (?:como|para|em) )/u, ''),
  (s) => s.replace(/(bônus de até [\d.,]+ mil) (?:pontos|milhas)$/, '$1'),
  (s) => s.replace(/(\d) (mil|bil)hões de (?=\p{Ll})/gu, (_, n: string, escala: string) => `${n} ${escala[0]}i de `),
  (s) => s.replace(/(\d) (mil|bil)hões (?=\p{Ll})/gu, (_, n: string, escala: string) => `${n} ${escala[0]}i `),
];

// ---------------------------------------------------------------- onde se pode cortar

const palavras = (s: string) => new Set(s.split(' '));
/** Palavra que pede continuação: o texto nunca termina nela. */
const NAO_TERMINA = palavras(
  'a o as os à às ao aos um uma uns umas de do da dos das em no na nos nas num numa por pelo pela pelos pelas para pra com sem sob sobre entre até após desde contra e ou mas que se como quando onde qual cuja cujo ' +
  'ser é são foi está tem têm ter dá dão vai vão vê veem chega chegam passa passam segue fica ficam leva levam vira termina começa mais menos muito já só não nem também ainda fora dentro partir cada seu sua seus suas ' +
  'este esta esse essa neste nesta deste desta diz disse dizem afirma defende permite novo nova novos novas segundo segunda primeiro primeira prazo base forma via ex mil milhão milhões bilhão bilhões',
);
/** Palavra que abre um complemento: cortar antes dela deixa a frase inteira. */
const ABRE_COMPLEMENTO = palavras('em no na nos nas neste nesta com sem para pra até por pelo pela pelos pelas após desde durante contra sobre entre e fora só via que quando');
/** Ligam ao termo anterior: o corte vale, mas o sentido fica mais aberto. */
const LIGA_AO_ANTERIOR = palavras('de do da dos das a ao aos à às');
/** Expressões que não se partem. */
const EXPRESSOES = /^(?:do consumidor|do cliente|de dados|de fidelidade|de idade|de bônus|de desconto|de cashback|de voos? |por (?:semana|dia|mês|ano|real|dólar)|a partir de)/;
/** Tirar isto do fim muda o que o título afirma. */
const CONDICAO = /^(?:com cupom|só (?!para )|apenas |exceto |menos |se )/;
const ADJETIVO_FINAL = /^\p{Ll}+(?:ários?|árias?|ais|ês|uas?|mente)$/u;

const VALOR_EM_DINHEIRO = /(?:R\$|US\$) [\d.,]+ \S+$/;
const PARTICIPIO = '\\p{Ll}{2,}(?:ad|id)[oa]s?';
const COMECA_PARTICIPIO = new RegExp(`^${PARTICIPIO} `, 'u');
const TERMINA_PARTICIPIO = new RegExp(`^${PARTICIPIO}$`, 'u');
const NAO_E_PARTICIPIO = /(?:merc|sen|est|l|result|d|part)(?:ad|id)os?$/;

const limparFim = (s: string): string => s.replace(/[\s,;:–—-]+$/u, '');
const ultimaPalavra = (s: string): string => /(\S+)$/.exec(s)?.[1] ?? '';

/** Quanto se perde cortando `antes | resto`; `null` = ali não se corta. */
function custo(antes: string, resto: string): number | null {
  const fim = ultimaPalavra(antes);
  const seguinte = resto.split(' ')[0]!;
  if ((NAO_TERMINA.has(fim.toLowerCase()) && !VALOR_EM_DINHEIRO.test(antes)) || CONDICAO.test(resto) || EXPRESSOES.test(resto)) return null;
  if (/[«“"(]\S*$/.test(antes) && !/[»”")]$/.test(antes)) return null;
  // enumeração cortada no meio: "móveis | , livros e jogos", "Brasil, México | e Colômbia"
  if (/,$/.test(fim) && /^\S+(?: \S+)? e /.test(resto)) return null;
  if (seguinte === 'e' && /, (?:\S+ )?\S+$/.test(antes)) return null;
  // conjunto com uma palavra só depois do "e": "… e aposta", "… e 10%"
  if (/ e [\p{Ll}\d]\S*$/u.test(antes) && !/[,;:]$/.test(antes)) return null;
  // segunda oração começada depois do ponto e vírgula, ou condição começada depois da vírgula
  if (/;./.test(antes) || /, com [^,;:]*$/.test(antes)) return null;
  // "a contas | selecionadas", "a clientes | de alta renda": sem o resto, valeria para todos
  if (/ a \p{Ll}+s$/u.test(antes) && (LIGA_AO_ANTERIOR.has(seguinte) || COMECA_PARTICIPIO.test(resto))) return null;
  // faixa "de X a Y" e mês "janeiro a março"
  if (/\d$/.test(antes) && (new RegExp(`^de ${MES}`).test(resto) || /^para \d/.test(resto))) return null;
  if (new RegExp(` ${MES}$`).test(antes) && /^de \d{4}/.test(resto)) return null;
  if (/, \p{Ll}+$/u.test(antes)) return null;
  if (/^a (?:R\$|\d|\p{Ll}+$)/u.test(resto) && /(?:\d|%|janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/.test(antes)) return null;
  // o melhor, o maior… "de 2026": sem o recorte, vira recorde geral
  if (/(?:menor|maior|melhor|pior)[^,;:]*$/.test(antes) && /^(?:de|do|da|em|no|na) /.test(resto)) return null;
  if (/[;:]$/.test(antes)) return 0;
  if (/,$/.test(antes)) return 2;
  // "55% descartam hotéis | que a pesquisa não recomenda": sem a restrição, a frase diz outra coisa
  if (seguinte === 'que' && !/['’]$/.test(antes)) return null;
  // verbo no infinitivo ou particípio pede complemento: "de atrair", "registrado | na reserva"
  if (/\p{Ll}{2,}(?:ar|er|ir)$/u.test(fim) && !/(?:lugar|celular|popular)$/.test(fim)) return null;
  const participio = TERMINA_PARTICIPIO.test(fim) && !NAO_E_PARTICIPIO.test(fim);
  if (participio && /^(?:a|à|ao|aos|às|por|pel[oa]s?|para|com) /.test(resto)) return null;
  // "com abertura | em 2028": o nome sozinho não diz nada
  if (/ com [\p{Ll}-]+$/u.test(antes) && seguinte !== 'e') return null;
  if (/ para \p{Ll}+$/u.test(antes) && LIGA_AO_ANTERIOR.has(seguinte)) return null;
  if (participio && /^(?:em|no|na|nos|nas) /.test(resto)) return 14;
  if (ABRE_COMPLEMENTO.has(seguinte)) return /^\d[\d.,]*$/.test(fim) ? 12 : 4;
  if (LIGA_AO_ANTERIOR.has(seguinte)) return 9;
  if (COMECA_PARTICIPIO.test(resto)) return 8;
  if (/(?:^| )(?:milhas|pontos|cartões|clientes)$/.test(antes) && /^\p{Lu}/u.test(resto)) return 10;
  if (/^\d+ vezes/.test(resto)) return 4;
  if (!resto.includes(' ') && !/ em \S+$/.test(antes) && ADJETIVO_FINAL.test(seguinte)) return 6;
  return null;
}

/** Melhor começo de frase que cabe em `max`, ou `null`. Vence o mais longo, descontado o que o corte deixa em aberto. */
function cortarEmFrase(texto: string, max: number, min: number): string | null {
  let melhor: { texto: string; nota: number } | null = null;
  for (let i = texto.indexOf(' '); i > 0; i = texto.indexOf(' ', i + 1)) {
    const antes = limparFim(texto.slice(0, i));
    if (!cabe(antes, max)) break;
    const c = tamanho(antes) < min ? null : custo(texto.slice(0, i), texto.slice(i + 1));
    if (c !== null && (!melhor || tamanho(antes) - c >= melhor.nota)) melhor = { texto: antes, nota: tamanho(antes) - c };
  }
  return melhor?.texto ?? null;
}

/** Última palavra inteira que cabe, sem terminar em palavra que pede continuação. */
function cortarNaPalavra(texto: string, max: number): string {
  const partes = texto.split(' ');
  while (partes.length > 1 && (!cabe(limparFim(partes.join(' ')), max) || NAO_TERMINA.has(limparFim(partes.at(-1)!).toLowerCase()))) partes.pop();
  return limparFim(partes.join(' '));
}

// ---------------------------------------------------------------- título

const TITULO_MIN = 28;
const ATRIBUICAO = /, ((?:diz|dizem|aponta|segundo|mostra|afirma) [^,;:]+)$/;
const numeros = (s: string): string[] => s.match(/\d[\d.,/]*/g) ?? [];

/**
 * Título de busca da matéria: o original quando cabe; senão, a mesma informação abreviada; senão, o melhor corte de frase.
 * Quem fez a afirmação ("diz blog") fica: sem ela, relato vira fato.
 */
export function tituloCurtoMateria(original: string, max = TITULO_MAX): string {
  const inteiro = original.replace(/\s+/g, ' ').trim();
  let curto = inteiro;
  for (const abreviar of ABREVIACOES) {
    if (cabe(curto, max)) return curto;
    curto = abreviar(curto);
  }
  if (cabe(curto, max)) return curto;
  const quemDisse = ATRIBUICAO.exec(curto);
  if (quemDisse) {
    const fim = `, ${quemDisse[1]}`;
    const fato = cortarEmFrase(`${curto.slice(0, quemDisse.index)} .`, max - tamanho(fim), TITULO_MIN);
    if (fato) return fato + fim;
  }
  const corte = cortarEmFrase(curto, max, TITULO_MIN);
  // "Assunto: fato com número" cujo número só cabe sem o assunto
  const depois = /^[^:]{1,20}: (.+)$/.exec(curto)?.[1];
  if (depois && cabe(depois, max) && tamanho(depois) >= TITULO_MIN && numeros(corte ?? '').length < numeros(depois).length) return depois[0]!.toUpperCase() + depois.slice(1);
  if (!corte) {
    // sem corte de frase possível, sai o lugar citado no meio: "Reunião no Bradesco Seguros discute…"
    const semLugar = curto.replace(/ n[oa]( \p{Lu}[\p{L}\d&]*)+(?= \p{Ll})/u, '');
    return cabe(semLugar, max) ? semLugar : cortarNaPalavra(curto, max);
  }
  // o mesmo corte sem abreviar, quando abreviar não trouxe nada a mais
  const semAbreviar = cortarEmFrase(inteiro, max, TITULO_MIN);
  return semAbreviar && ABREVIACOES.reduce((t, abreviar) => abreviar(t), semAbreviar) === corte ? semAbreviar : corte;
}

/** Primeira versão que cabe no título; se nenhuma couber, corta a última (escreva da mais completa para a mais curta). */
export function primeiroQueCabe(versoes: readonly string[], max = TITULO_MAX): string {
  return versoes.find((v) => cabe(v, max)) ?? tituloCurtoMateria(versoes.at(-1)!, max);
}

// ---------------------------------------------------------------- descrição

/** Fim de frase: pontuação seguida de maiúscula, número ou aspas. "St. Louis" e "Dr. Fulano" não são fim de frase. */
const FIM_DE_FRASE = /(?<!\b\p{Lu}\p{Ll}{0,2})[.!?]["”»')]*(?= [\p{Lu}\d"“«]|$)/gu;
/** Corte de frase só vale perto do limite: antes disso, a última palavra inteira informa mais. */
const CORTE_MIN = 110;

/**
 * Meta description entre 70 e 160 letras: as frases inteiras que cabem; se nem a primeira couber, o melhor corte dela.
 * `complemento` (outro fato da mesma página) entra só quando o texto é curto demais.
 */
export function descricaoSeo(texto: string, complemento = ''): string {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (tamanho(t) < DESCRICAO_MIN && complemento) return descricaoSeo(`${t}${t && !/[.!?]$/.test(t) ? '.' : ''} ${complemento}`);
  if (cabe(t, DESCRICAO_MAX)) return t;
  const frases = [...t.matchAll(FIM_DE_FRASE)].map((m) => t.slice(0, m.index + m[0].length)).filter((f) => cabe(f, DESCRICAO_MAX) && tamanho(f) >= DESCRICAO_MIN);
  return frases.at(-1) ?? cortarEmFrase(t, DESCRICAO_MAX, CORTE_MIN) ?? cortarNaPalavra(t, DESCRICAO_MAX);
}

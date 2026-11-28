// Autoria na linha do bloco "Fontes:" (parecer Security 104): um formato só para o portal e a checagem do texto do CMS.
//   - <rótulo da fonte>, reportagem de <autores>: <endereço> (acessado em AAAA-MM-DD)
// O bloco fica fora das checagens de conteúdo, então só passa o que tem formato de nome. Isso reduz, não elimina: uma frase em
// formato de título ("Diretor Fulano Desviou Dinheiro") passa; na publicação pelo robô a matéria com autoria vai a uma pessoa, e quem
// revisa precisa ver o bloco. Sem imports: o portal também usa.

export const SEPARADOR_DE_AUTORIA = ', reportagem de ';
export const AUTORIA_MAX = 80;
export const AUTORIA_MAX_NOMES = 3;
const PALAVRAS_POR_NOME = 6;
/** Só letras do alfabeto latino (parecer 106): outro alfabeto e letras matemáticas ou de largura total ficam de fora. */
const LETRA = String.raw`[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]`;
/** Cada parte entre hífens começa por maiúscula (senão uma frase colada por hífens passaria) e tem no máximo um apóstrofo. */
const PARTE = String.raw`(?=\p{Lu})${LETRA}(?:${LETRA}|\p{M})*(?:['’]${LETRA}(?:${LETRA}|\p{M})*)?`;
const PALAVRA_DE_NOME = new RegExp(`^${PARTE}(?:-${PARTE})*$`, 'u');
const INICIAL = new RegExp(String.raw`^(?=\p{Lu})${LETRA}\.$`, 'u');
const PARTICULAS: ReadonlySet<string> = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
/**
 * Acentos, olhando o texto decomposto: só os sinais combinantes comuns (sem os de sobrepor), no máximo dois por letra e nunca o mesmo
 * repetido.
 */
const SINAL_FORA = /(?![\u0300-\u0333\u0339-\u036F])\p{M}/u;
const SINAIS_EMPILHADOS = /(\p{M})\p{M}*\1|\p{M}{3}/u;
/** Palavra (ou parte entre hífens) sem nenhuma minúscula: toda em maiúsculas, ainda que de uma letra só. */
const semMinuscula = (palavra: string): boolean => palavra.split('-').some((parte) => !/\p{Ll}/u.test(parte));

/**
 * Até três nomes, separados por ", " ou " e ", cada um com até seis palavras (as partes entre hífens contam), começando e terminando em
 * nome, só em alfabeto latino, sem palavra toda em maiúsculas (a inicial com ponto vale) e sem acentos empilhados.
 */
export function autoriaValida(autoria: string): boolean {
  if (autoria.length > AUTORIA_MAX) return false;
  const decomposta = autoria.normalize('NFD');
  if (SINAL_FORA.test(decomposta) || SINAIS_EMPILHADOS.test(decomposta)) return false;
  const nomes = autoria.split(/, | e /);
  return nomes.length <= AUTORIA_MAX_NOMES && nomes.every((nome) => {
    const palavras = nome.split(' ');
    const comeco = palavras[0]!;
    const fim = palavras[palavras.length - 1]!;
    return palavras.flatMap((p) => p.split('-')).length <= PALAVRAS_POR_NOME && (PALAVRA_DE_NOME.test(comeco) || INICIAL.test(comeco)) && PALAVRA_DE_NOME.test(fim)
      && palavras.every((p) => PARTICULAS.has(p) || INICIAL.test(p) || (PALAVRA_DE_NOME.test(p) && !semMinuscula(p)));
  });
}

/**
 * Separa o rótulo de uma linha de "Fontes:" em fonte e autoria (tudo depois do primeiro separador). Sufixo que não é só nome
 * não é separado: o rótulo volta inteiro, sem autoria.
 */
export function separarAutoria(rotulo: string): { fonte: string; autor: string | null } {
  const i = rotulo.indexOf(SEPARADOR_DE_AUTORIA);
  const autor = i > 0 ? rotulo.slice(i + SEPARADOR_DE_AUTORIA.length) : '';
  return autoriaValida(autor) ? { fonte: rotulo.slice(0, i), autor } : { fonte: rotulo, autor: null };
}

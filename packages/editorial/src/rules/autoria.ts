// Autoria na linha do bloco "Fontes:" (parecer Security 104): um formato só para o portal e a checagem do texto do CMS.
//   - <rótulo da fonte>, reportagem de <autores>: <endereço> (acessado em AAAA-MM-DD)
// O bloco fica fora das checagens de conteúdo, então só passa o que tem formato de nome. Isso reduz, não elimina: uma frase
// escrita toda com iniciais maiúsculas passa, e quem revisa a matéria precisa ver o bloco. Sem imports: o portal também usa.

export const SEPARADOR_DE_AUTORIA = ', reportagem de ';
export const AUTORIA_MAX = 80;
/** Cada parte entre hífens começa por maiúscula (senão uma frase colada por hífens passaria) e tem no máximo um apóstrofo. */
const PARTE = String.raw`\p{Lu}[\p{L}\p{M}]*(?:['’][\p{L}\p{M}]+)?`;
const PALAVRA_DE_NOME = new RegExp(`^${PARTE}(?:-${PARTE})*$`, 'u');
const INICIAL = /^\p{Lu}\.$/u;
const PARTICULAS: ReadonlySet<string> = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);

/** Um ou mais nomes, separados por ", " ou " e ", cada um com até 6 palavras, começando e terminando em nome. */
export function autoriaValida(autoria: string): boolean {
  if (autoria.length > AUTORIA_MAX) return false;
  return autoria.split(/, | e /).every((nome) => {
    const palavras = nome.split(' ');
    const comeco = palavras[0]!;
    const fim = palavras[palavras.length - 1]!;
    return palavras.length <= 6 && (PALAVRA_DE_NOME.test(comeco) || INICIAL.test(comeco)) && PALAVRA_DE_NOME.test(fim)
      && palavras.every((p) => PARTICULAS.has(p) || PALAVRA_DE_NOME.test(p) || INICIAL.test(p));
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

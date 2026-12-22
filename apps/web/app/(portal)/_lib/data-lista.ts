/**
 * Data da última mudança de uma lista (`lastmod` do sitemap): a maior data dos itens dela, como a fonte a escreveu.
 * Data ausente, inválida ou futura (campanha que ainda vai começar) não conta. Sem nenhuma, `undefined`: o campo fica de fora.
 */
export function maisRecente(datas: Iterable<string | null | undefined>, agora = Date.now()): string | undefined {
  let maior: string | undefined;
  let instante = -Infinity;
  for (const d of datas) {
    const t = d ? Date.parse(d) : NaN;
    if (t <= agora && t > instante) { maior = d!; instante = t; }
  }
  return maior;
}

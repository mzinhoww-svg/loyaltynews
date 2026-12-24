/**
 * `href` e `rel` de um link que só filtra a lista em que está (mês, programa, cidade, situação).
 * As combinações passam de milhares e nenhuma vai para o índice; o `nofollow` pede ao Google que gaste as visitas nas páginas de verdade.
 * Ele só tem efeito se TODOS os links para o endereço o levarem. Paginação (`?page=`) continua seguida: é por ela que se chega às antigas.
 */
export function linkFiltro(href: string): { href: string; rel?: "nofollow" } {
  const consulta = href.split("#")[0]!.split("?")[1];
  const filtra = consulta ? [...new URLSearchParams(consulta).keys()].some((k) => k !== "page") : false;
  return filtra ? { href, rel: "nofollow" } : { href };
}

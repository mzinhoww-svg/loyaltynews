// Links do diretório do Intelligence (Empresas, Pessoas, Moves): saem do menu, do rodapé e do sitemap quando a flag `intelligenceDiretorio`
// está desligada (produção, desde 07/12/2026), inclusive de menus publicados no Studio que ainda os tenham.
export const ehLinkDoDiretorio = (href: string): boolean => /^\/(moves|intelligence)(\/|$|\?)/.test(href);

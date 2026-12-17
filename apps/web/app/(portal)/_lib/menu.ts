/**
 * Seções sem conteúdo publicado que saem dos menus do cabeçalho e do rodapé (decisão do dono, 16/12/2026).
 * As páginas continuam no ar pelo endereço; voltam ao menu quando houver conteúdo, tirando daqui.
 */
export const FORA_DO_MENU: readonly string[] = ['/flash', '/analises', '/entrevistas'];

/** Endereços que o item "Intelligence" do menu representa (o hub, Executivos e Moves). */
export const ROTAS_INTELLIGENCE: readonly string[] = ['/intelligence', '/executivos', '/moves'];

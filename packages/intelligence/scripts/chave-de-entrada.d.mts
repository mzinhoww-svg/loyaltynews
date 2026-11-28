export const NOMES_DE_CHAVE: Readonly<{ brightdata: string; apify: string; scrapfly: string; zyte: string; exa: string }>;
export function chaveDeEntrada(nome: string, env?: Record<string, string | undefined>): string | undefined;
export function chavesAusentes(nomes: readonly string[], env?: Record<string, string | undefined>): string[];
export function avisoDeChave(nomes: readonly string[]): string;

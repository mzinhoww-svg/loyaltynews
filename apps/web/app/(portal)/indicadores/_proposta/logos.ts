// Logos por programa, emissor ou empresa: só arquivos versionados em public/brands/<slug>/padrao.png (512×512, padronizados),
// com a origem de cada um registrada no módulo Marcas (oficial ou, a pedido do dono em 17/12, a imagem mais próxima do logo real).
// Sem arquivo, volta null e a tela mostra o monograma.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Minúsculo, sem acento e sem pontuação: "Itaú (Pontos Itaú / Iupp)" e "itau pontos itau iupp" caem na mesma chave. */
export const normalizarChave = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * slug da pasta em public/brands → chaves que usam o logo: id do motor de campanhas (origem/destino da API pública), slug e nome do
 * programa no cadastro, nome do emissor nos cartões. Programa de companhia aérea ou hotel sem logo próprio usa o da companhia.
 */
export const CHAVES_POR_MARCA: Record<string, readonly string[]> = {
  livelo: ['livelo'],
  esfera: ['esfera'],
  smiles: ['smiles'],
  'latam-pass': ['latampass', 'latam pass'],
  'azul-fidelidade': ['azul', 'azul fidelidade', 'tudoazul'],
  'all-accor': ['all', 'all accor', 'accor'],
  dotz: ['dotz'],
  meliuz: ['meliuz'],
  'km-de-vantagens': ['km de vantagens', 'kmv', 'kmv km de vantagens', 'ipiranga km de vantagens'],
  itau: ['itau', 'itau pontos itau iupp', 'pontos itau', 'programa de pontos itau', 'itau unibanco', 'iupp'],
  nubank: ['nubank', 'nubank nupay', 'nupay', 'nubank rewards', 'pontos nubank ultravioleta e croma'],
  'c6-bank': ['c6', 'c6 bank', 'c6 atomos'],
  inter: ['inter', 'inter loop', 'banco inter'],
  sicredi: ['sicredi', 'programa de recompensas sicredi'],
  caixa: ['caixa', 'uau caixa', 'caixa pontos', 'caixa economica federal'],
  brb: ['brb', 'brb curtai', 'curtai'],
  'btg-pactual': ['btg', 'btg pactual', 'pontos btg'],
  bradesco: ['bradesco'],
  'banco-do-brasil': ['banco do brasil', 'bb'],
  santander: ['santander'],
  xp: ['xp', 'xp investimentos', 'pontos xp', 'xp inc'],
  sicoob: ['sicoob'],
  pagbank: ['pagbank', 'pagseguro'],
  picpay: ['picpay'],
  'mercado-pago': ['mercado pago'],
  'banco-bv': ['bv', 'banco bv'],
  'banco-pan': ['pan', 'banco pan'],
  stone: ['stone'],
  getnet: ['getnet'],
  cielo: ['cielo'],
  'american-airlines': ['aadvantage', 'american airlines'],
  'air-canada': ['aeroplan', 'air canada'],
  'copa-airlines': ['connectmiles', 'copa connectmiles', 'copa airlines'],
  delta: ['delta skymiles', 'skymiles', 'delta'],
  emirates: ['emirates skywards', 'skywards', 'emirates'],
  'air-france': ['flying blue', 'air france'],
  iberia: ['iberia club', 'iberia'],
  avianca: ['lifemiles', 'avianca'],
  'united-airlines': ['mileageplus', 'united mileageplus', 'united airlines'],
  'qatar-airways': ['qatar privilege club', 'qatar airways privilege club', 'qatar airways'],
  'tap-air-portugal': ['tap miles go', 'tap air portugal'],
  'british-airways': ['british airways club', 'the british airways club', 'british airways'],
  'turkish-airlines': ['turkish miles smiles', 'turkish airlines miles smiles', 'turkish airlines'],
  hilton: ['hilton honors', 'hilton'],
  marriott: ['marriott bonvoy', 'marriott'],
  ihg: ['ihg one rewards', 'ihg'],
  hyatt: ['world of hyatt', 'hyatt'],
  wyndham: ['wyndham rewards', 'wyndham'],
  'petrobras-premmia': ['premmia', 'petrobras premmia', 'petrobras'],
  elo: ['elo'],
  shell: ['shell box', 'shell box clube', 'shell'],
};

const SLUG = new Map<string, string>();
for (const [slug, chaves] of Object.entries(CHAVES_POR_MARCA)) {
  SLUG.set(normalizarChave(slug), slug);
  for (const c of chaves) SLUG.set(normalizarChave(c), slug);
}
const cache = new Map<string, string | null>();

export function logoDe(chave: string | null | undefined): string | null {
  if (!chave) return null;
  const k = normalizarChave(chave);
  if (cache.has(k)) return cache.get(k)!;
  const slug = SLUG.get(k);
  let src: string | null = null;
  if (slug) {
    for (const arq of ['padrao.png', 'logo.svg', 'logo.png', 'logo.webp']) {
      if (existsSync(join(process.cwd(), 'public', 'brands', slug, arq))) { src = `/brands/${slug}/${arq}`; break; }
    }
  }
  cache.set(k, src);
  return src;
}

/** Logo de um programa do cadastro: o aprovado no Studio, senão a imagem versionada da marca (a mesma busca de /campanhas). */
export const logoDoCadastro = (p: { slug: string; nome: string; marca?: { logo?: string | null } | null }): string | null =>
  p.marca?.logo ?? logoDe(p.slug) ?? logoDe(p.nome);

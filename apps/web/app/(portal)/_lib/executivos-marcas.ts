// Logo e senioridade dos executivos (página /executivos). Logos só do módulo Marcas (public/brands/<slug>/padrao.png); sem logo, o
// SeloLogo mostra o monograma de reserva. Para incluir uma marca: arquivo padronizado em public/brands/<slug>/ e uma linha em MARCAS.

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** slug da marca → nomes de empresa (normalizados por `norm`) que usam o logo. */
const MARCAS: Record<string, string[]> = {
  'latam-pass': ['latam pass', 'latam pass brasil'],
  smiles: ['smiles', 'smiles fidelidade'],
  'azul-fidelidade': ['azul fidelidade', 'tudoazul'],
  livelo: ['livelo', 'livelo brasil'],
  esfera: ['esfera', 'esfera fidelidade'],
  dotz: ['dotz'],
  'all-accor': ['accor', 'all accor', 'accor hotels', 'accorhotels'],
  meliuz: ['meliuz'],
  'km-de-vantagens': ['km de vantagens', 'ipiranga', 'ipiranga km de vantagens'],
  itau: ['itau', 'itau unibanco', 'banco itau'],
  bradesco: ['bradesco', 'banco bradesco', 'bradescard'],
  'banco-do-brasil': ['banco do brasil', 'bb'],
  santander: ['santander', 'santander brasil', 'banco santander'],
  caixa: ['caixa', 'caixa economica federal'],
  'btg-pactual': ['btg pactual', 'btg'],
  'c6-bank': ['c6 bank', 'c6'],
  inter: ['inter', 'banco inter'],
  nubank: ['nubank', 'nu'],
  sicredi: ['sicredi'],
  brb: ['brb', 'banco de brasilia'],
};
const PORNOME = new Map<string, string>();
for (const [slug, nomes] of Object.entries(MARCAS)) for (const n of nomes) PORNOME.set(n, slug);

/** Caminho do logo padronizado da empresa, ou null (monograma). */
export function logoEmpresa(empresa: string | null | undefined): string | null {
  if (!empresa) return null;
  const slug = PORNOME.get(norm(empresa));
  return slug ? `/brands/${slug}/padrao.png` : null;
}

/**
 * Peso do cargo para ordenar quem comanda primeiro: 0 = CEO/presidente/diretor-geral, 1 = C-level e VP, 2 = diretor/superintendente,
 * 3 = head/gerente-geral, 4 = demais. Só texto do cargo; não é juízo sobre a pessoa.
 */
export function senioridade(cargo: string | null | undefined): number {
  const c = norm(cargo ?? '');
  if (!c) return 4;
  const regional = /\b(regional|adjunto|adjunta|deputy)\b/.test(c);
  if (!regional && /\b(ceo|chief executive|presidente|president|diretor(a)? geral|general director|country manager|managing director|director general|founder|fundador(a)?)\b/.test(c) && !/\bvice\b/.test(c)) return 0;
  if (/\b(c[a-z]o|chief|vice|vp|svp|evp)\b/.test(c)) return 1;
  if (/\b(diretor(a)?|director|superintendente)\b/.test(c)) return 2;
  if (/\b(head|gerente geral|general manager|lider|lead)\b/.test(c)) return 3;
  return 4;
}

export const chaveEmpresa = (empresa: string | null | undefined) => norm(empresa ?? '') || 'sem-empresa';

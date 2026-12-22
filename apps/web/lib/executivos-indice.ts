// Que perfis de /executivos entram no índice dos buscadores e no sitemap (SEO completo, R7). A página e o sitemap usam a mesma regra.
// LN_SEO_EXECUTIVOS, lida a cada chamada:
//   completos (padrão): perfil completo no índice e no sitemap; os demais ficam abertos ao leitor com noindex, follow;
//   todos: como era antes desta regra, com todos no índice e nenhum no sitemap;
//   nenhum: todos com noindex, follow e fora do sitemap.
import type { ExecutivoPublico } from '@/app/api/_lib/executivos-publicos';

type ParaIndice = Pick<ExecutivoPublico, 'nome' | 'cargo' | 'empresa' | 'perfil' | 'aConfirmar'>;
export type ModoExecutivos = 'todos' | 'completos' | 'nenhum';

/** Valor ausente ou desconhecido vale o padrão. */
export function modoExecutivos(env: Record<string, string | undefined> = process.env): ModoExecutivos {
  const v = env.LN_SEO_EXECUTIVOS;
  return v === 'todos' || v === 'nenhum' ? v : 'completos';
}

/** Nome, cargo atual já confirmado, empresa e fonte pública (o endereço do perfil de onde vieram os dados). */
export const completo = (p: ParaIndice): boolean =>
  !p.aConfirmar && [p.nome, p.cargo, p.empresa].every((v) => Boolean(v?.trim())) && /^https?:\/\/\S+$/i.test(p.perfil?.trim() ?? '');

export const executivoIndexavel = (p: ParaIndice, modo = modoExecutivos()): boolean => modo === 'todos' || (modo === 'completos' && completo(p));

export const executivoNoSitemap = (p: ParaIndice, modo = modoExecutivos()): boolean => modo === 'completos' && completo(p);

// Logos oficiais por programa ou emissor: só arquivos versionados em public/brands/<slug>/ (baixados do kit de imprensa oficial,
// com origem registrada no módulo Marcas). Sem arquivo, volta null e a tela mostra o monograma.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const SLUG: Record<string, string> = {
  livelo: 'livelo', esfera: 'esfera', smiles: 'smiles', latampass: 'latam-pass', 'latam pass': 'latam-pass', azul: 'azul-fidelidade', 'azul fidelidade': 'azul-fidelidade',
  all: 'all-accor', 'all accor': 'all-accor', itau: 'itau', 'itaú': 'itau', 'itaú (pontos itaú / iupp)': 'itau', nubank: 'nubank', 'nubank / nupay': 'nubank',
  c6: 'c6-bank', 'c6 bank': 'c6-bank', 'c6 átomos': 'c6-bank', inter: 'inter', 'inter loop': 'inter', sicredi: 'sicredi', caixa: 'caixa', 'uau (caixa)': 'caixa',
  brb: 'brb', btg: 'btg-pactual', 'btg pactual': 'btg-pactual', bradesco: 'bradesco', 'banco do brasil': 'banco-do-brasil', bb: 'banco-do-brasil', santander: 'santander', dotz: 'dotz', meliuz: 'meliuz', 'méliuz': 'meliuz',
};
const cache = new Map<string, string | null>();

export function logoDe(chave: string | null | undefined): string | null {
  if (!chave) return null;
  const k = chave.trim().toLowerCase();
  if (cache.has(k)) return cache.get(k)!;
  const slug = SLUG[k] ?? (Object.values(SLUG).includes(k) ? k : null);
  let src: string | null = null;
  if (slug) {
    for (const arq of ['padrao.png', 'logo.svg', 'logo.png', 'logo.webp']) {
      if (existsSync(join(process.cwd(), 'public', 'brands', slug, arq))) { src = `/brands/${slug}/${arq}`; break; }
    }
  }
  cache.set(k, src);
  return src;
}


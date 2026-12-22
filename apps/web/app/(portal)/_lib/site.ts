import { assertIndexavelEnv, assertVitrineEnv, resolveSiteUrl } from './indexing';

assertVitrineEnv();
assertIndexavelEnv();

export const SITE_NAME = 'Loyalty News';
export const SITE_TAGLINE = 'Portal de inteligência sobre fidelização';
/** `<title>` e H1 da home (sem SEO publicado no Studio): o termo que se busca, não o slogan. */
export const SITE_TITULO = `${SITE_NAME}: programas de fidelidade, pontos e milhas`;
export const SITE_DESCRIPTION =
  'Notícias, análises e tendências sobre programas de fidelidade, pontos e milhas, pagamentos, consumo e relacionamento.';
/** Domínio não assumido (Blueprint §2): vem de NEXT_PUBLIC_SITE_URL; em produção o build falha sem ela. */
export const SITE_URL = resolveSiteUrl();
export const INSTITUTIONAL_AUTHOR = 'Redação Loyalty News';

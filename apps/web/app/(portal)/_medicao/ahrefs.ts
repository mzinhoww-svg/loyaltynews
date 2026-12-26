/**
 * Regras do Ahrefs Web Analytics no portal (pedido do dono, 25/12/2026). Funções puras; quem carrega o script é AhrefsAnalytics.tsx.
 *
 * O Ahrefs não grava cookie nem nada no navegador, e descarta o IP depois de gerar um código que muda a cada dia (docs.ahrefs.com/en/web-analytics).
 * Por isso não entra no aviso de cookies, que é do GA4. Como é um serviço de terceiro: GPC/DNT desligam, a política de privacidade o descreve
 * (seção 8) e as páginas com dado do leitor ficam de fora.
 */
export const AHREFS_SRC = 'https://analytics.ahrefs.com/analytics.js';
/** Chave do projeto no Ahrefs. Pública: vai no HTML de qualquer site que usa a ferramenta. */
export const AHREFS_CHAVE = 'EifX4Y7tK0NADa7gEEZFAg';

/** Só o domínio do portal: nunca localhost, e2e ou o endereço técnico da hospedagem. */
const HOSTS = ['www.loyaltynews.com.br', 'loyaltynews.com.br'];

/** Páginas com dado ou chave de acesso do leitor no endereço (/assinante/<token>, /conta/descadastro?t=...). */
export const paginaDoLeitor = (caminho: string): boolean => /^\/(conta|assinante)(\/|$)/.test(caminho);

export interface ContextoAhrefs {
  /** Produção indexável (mesma regra do GA4), decidida no servidor. */
  producao: boolean;
  host: string;
  caminho: string;
  /** document.referrer: o script o envia inteiro, então vir de uma página do leitor também barra. */
  referrer: string;
  /** Global Privacy Control ou Do Not Track ligado. */
  sinalNaoRastrear: boolean;
}

export function podeMedirAhrefs(c: ContextoAhrefs): boolean {
  if (!c.producao || c.sinalNaoRastrear || !HOSTS.includes(c.host) || paginaDoLeitor(c.caminho)) return false;
  try {
    const de = new URL(c.referrer);
    return !(HOSTS.includes(de.host) && paginaDoLeitor(de.pathname));
  } catch {
    return true; // sem referrer
  }
}

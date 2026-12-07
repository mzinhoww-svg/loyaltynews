export interface PageProbe { status: number; headers: Record<string, string>; body: string }

const MARKERS: Array<[string, RegExp]> = [
  ['login_form', /<input[^>]+type=["']?password/i],
  ['paywall_text', /(assine\s+para\s+(ler|continuar)|conte[úu]do\s+exclusivo\s+para\s+assinantes|subscribe\s+to\s+(read|continue)|subscriber[- ]only|already a subscriber)/i],
  ['paywall_marker', /(paywall|data-paywall|class=["'][^"']*\bpaywall\b)/i],
  ['login_required', /(fa[çc]a\s+login\s+para|sign\s+in\s+to\s+(read|continue|view)|login\s+required)/i],
];

/**
 * Marcadores de FRASE de login conferidos só no HTML fora de <script>/<style>: o portal gov.br (Plone/Volto) embute em TODA página
 * pública, no JSON de tradução do widget "Entrar com gov.br" (window.__data), a frase "Faça login para iniciar a sessão". Ela não é
 * exibida como barreira e travava como 'gated' as notícias de CVM, ANAC, ANATEL, ANPD e MTur. Os demais marcadores (formulário de
 * senha, texto e marcador de paywall) continuam conferidos no corpo inteiro: nenhum paywall passa a ser lido.
 */
const VISIBLE_ONLY = new Set(['login_required']);
const withoutScripts = (html: string): string => html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, ' ').replace(/<style\b[\s\S]*?<\/style\s*>/gi, ' ');

/**
 * DP-125: página que se declara gratuita no schema.org (`"isAccessibleForFree": true`) e não marca NENHUMA parte como paga
 * (`isAccessibleForFree: false`, padrão do Google para conteúdo com paywall) tem os marcadores de texto e de classe de paywall
 * conferidos só no HTML visível. Exame e Panrotas carregam a palavra "paywall" no script do Piano/config em TODA matéria aberta.
 * Formulário de senha e HTTP 401/402/403 continuam barrando sempre: nenhum paywall ou login passa a ser lido.
 */
const FREE_TRUE = /"isAccessibleForFree"\s*:\s*"?true"?/i;
const FREE_FALSE = /"isAccessibleForFree"\s*:\s*"?false"?/i;
export function declaresFree(html: string): boolean { return FREE_TRUE.test(html) && !FREE_FALSE.test(html); }
const VISIBLE_WHEN_FREE = new Set(['paywall_text', 'paywall_marker']);

/** Detecta login/paywall: a página NÃO deve ser ingerida (nunca contornar). */
export function detectGate(p: PageProbe): { gated: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (p.status === 401) reasons.push('http_401');
  if (p.status === 402) reasons.push('http_402');
  if (p.status === 403) reasons.push('http_403');
  let visible: string | undefined;
  const free = declaresFree(p.body);
  for (const [name, re] of MARKERS) {
    const onlyVisible = VISIBLE_ONLY.has(name) || (free && VISIBLE_WHEN_FREE.has(name));
    const body = onlyVisible ? (visible ??= withoutScripts(p.body)) : p.body;
    if (re.test(body)) reasons.push(name);
  }
  return { gated: reasons.length > 0, reasons };
}

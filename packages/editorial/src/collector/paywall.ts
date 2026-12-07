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

/** Detecta login/paywall: a página NÃO deve ser ingerida (nunca contornar). */
export function detectGate(p: PageProbe): { gated: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (p.status === 401) reasons.push('http_401');
  if (p.status === 402) reasons.push('http_402');
  if (p.status === 403) reasons.push('http_403');
  let visible: string | undefined;
  for (const [name, re] of MARKERS) {
    const body = VISIBLE_ONLY.has(name) ? (visible ??= withoutScripts(p.body)) : p.body;
    if (re.test(body)) reasons.push(name);
  }
  return { gated: reasons.length > 0, reasons };
}

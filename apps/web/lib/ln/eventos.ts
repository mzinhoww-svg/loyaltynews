// LN 2027: eventos de produto (docs/ln-2027/pacote/04-dados/analytics-eventos.md) enviados à ferramenta que o portal já tem (GA4).
// Só sai algo se o leitor aceitou os cookies analíticos: sem aceite o gtag não existe e nada é enviado.
// Propriedades passam por uma lista de chaves permitidas e só levam texto curto, número ou booleano: nunca dado pessoal.

export const EVENTOS_LN = [
  'programas_lista_vista', 'programas_filtro_aplicado', 'programa_aberto', 'comparar_adicionado', 'comparacao_vista', 'so_diferencas_alternado', 'fonte_clicada',
  'campanhas_lista_vista', 'campanha_aberta', 'campanhas_filtro_aplicado',
  'cadastro_etapa_vista', 'cadastro_concluido', 'programa_seguido', 'programa_desseguido', 'alerta_criado', 'alerta_removido',
  'newsletter_assinada', 'newsletter_cancelada',
  // LN Pro (spec 2026-12-17-ln-pro-vitrine): vitrine /pro, clique num produto e recurso Pro visto (mede uso antes de qualquer corte).
  'pro_vitrine_vista', 'pro_produto_clicado', 'premium_recurso_visto',
  // Campanhas Pro (/campanhas/pro): mês aberto e filtros.
  'campanhas_pro_vista',
  // Os 6 que faltavam da especificação (dono 21/12): previsão vista, cadastro largado no meio, espaço patrocinado (visível ≥ 50 % por 1 s e
  // clique), link de afiliado, inscrição em webinar e download de estudo.
  'previsao_vista', 'cadastro_abandonado', 'patrocinado_impressao', 'patrocinado_clique', 'afiliado_clique', 'webinar_inscricao', 'estudo_download',
  // Calculadoras (/calculadoras e guias): só o nome da conta e o do desfecho, nunca o que foi digitado.
  'calculo_concluido', 'calculo_exportado',
] as const;
export type EventoLn = (typeof EVENTOS_LN)[number];

const CHAVES = new Set([
  'filtros_ativos', 'ordenacao', 'n_resultados', 'filtro', 'valor', 'program_slug', 'origem', 'n_selecionados', 'program_slugs', 'n', 'ativo', 'entidade', 'bloco',
  'aba', 'visao', 'campaign_slug', 'status', 'tipo', 'patrocinado',
  'etapa', 'perfil', 'n_favoritos', 'newsletters', 'newsletter', 'ultima_etapa',
  'produto', 'recurso', 'mes',
  'chave', 'n_ocorrencias', 'espaco_id', 'local', 'link_id', 'pagina', 'webinar_slug', 'consentiu_patrocinador', 'estudo_slug',
  'calculo', 'resultado',
]);

export type Props = Record<string, string | number | boolean | null | undefined>;

/** Mantém só chaves previstas, texto até 100 caracteres sem @ (nada que pareça e-mail), números finitos e booleanos. */
export function limparPropriedades(p: Props): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(p)) {
    if (!CHAVES.has(k) || v === null || v === undefined) continue;
    if (typeof v === 'number') { if (Number.isFinite(v)) out[k] = v; continue; }
    if (typeof v === 'boolean') { out[k] = v; continue; }
    const s = String(v).slice(0, 100);
    if (!s.includes('@')) out[k] = s;
  }
  return out;
}

/** Origem da visita a um programa, pelo caminho da página anterior no próprio site. */
export function origemDe(referrer: string, host: string): 'lista' | 'busca' | 'noticia' | 'campanha' | 'direto' {
  let u: URL;
  try { u = new URL(referrer); } catch { return 'direto'; }
  if (u.host !== host) return 'direto';
  const c = u.pathname;
  if (c.startsWith('/busca')) return 'busca';
  if (c.startsWith('/campanhas')) return 'campanha';
  if (c.startsWith('/programas')) return u.searchParams.has('q') ? 'busca' : 'lista';
  if (c.startsWith('/noticias') || c.startsWith('/editoria') || /^\/[a-z0-9-]+\/[a-z0-9-]+$/.test(c)) return 'noticia';
  return 'direto';
}

type Gtag = (...a: unknown[]) => void;

export function enviarEvento(nome: EventoLn, props: Props = {}): void {
  if (typeof window === 'undefined' || !(EVENTOS_LN as readonly string[]).includes(nome)) return;
  const g = (window as Window & { gtag?: Gtag }).gtag;
  if (typeof g !== 'function') return;
  try { g('event', nome, limparPropriedades(props)); } catch { /* medição nunca quebra a página */ }
}

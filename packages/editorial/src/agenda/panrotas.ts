// Agenda da Panrotas (www.panrotas.com.br/agenda-eventos). A lista da página é montada por um POST em /service-events/ajax-common/,
// caminho VEDADO pelo robots.txt deles ("Disallow: *ajax-*"): o coletor nunca chama a lista. Lê só a página de cada evento
// (/agenda-eventos/AAAA/M/slug_ID.html, liberada pelo robots.txt e servida pronta no HTML), que traz nome, período, localidade e
// site oficial. Só fatos (nome, data, local, link): nada de descrição ou imagem, e a fonte vai como link de proveniência.
import { parsePeriodoPt, type Periodo } from './datas';

export const PANROTAS_HOST = 'www.panrotas.com.br';
export const PANROTAS_PREFIX = '/agenda-eventos/';

/** URL de um evento pelo id. A Panrotas resolve pelo id (ano, mês e slug errados redirecionam para a canônica). */
export const panrotasEventoUrl = (id: number, ano = 2027, mes = 1, slug = 'evento') => `https://${PANROTAS_HOST}${PANROTAS_PREFIX}${ano}/${mes}/${slug}_${id}.html`;

/** Id do evento numa URL canônica da agenda, ou null. */
export function panrotasIdDe(url: string): number | null {
  const m = /\/agenda-eventos\/\d{4}\/\d{1,2}\/[^/]*_(\d{1,7})\.html$/.exec(url);
  return m ? Number(m[1]) : null;
}

export interface EventoColetado extends Periodo {
  /** Chave estável do item na fonte (dedupe entre rodadas). */
  chave: string;
  titulo: string;
  local: string;
  /** Site oficial do evento, quando a fonte informa. */
  url: string | null;
  /** Página da fonte (proveniência pública). */
  fonteUrl: string;
  editorias: string[];
}

const decode = (s: string) =>
  s.replace(/&nbsp;/g, ' ').replace(/&#149;|&bull;/g, '•').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** Valor do bloco "titleInfo X / valueInfo ..." da página do evento. */
function campo(html: string, rotulo: string): string | null {
  const re = new RegExp(`class="titleInfo">\\s*${rotulo}\\s*</span>\\s*<span class="valueInfo">([\\s\\S]*?)</span>\\s*</div>`, 'i');
  const m = re.exec(html);
  return m ? decode(m[1]!) : null;
}

/** "Rio de Janeiro, RJ - Brasil" / "São Paulo - SP - Brasil" → "Rio de Janeiro, RJ, Brasil". */
export function normalizaLocal(local: string): string {
  return local.split(/\s*,\s*|\s+-\s+/).map((p) => p.trim()).filter(Boolean).join(', ');
}

/** Site informado sem protocolo ("abavexpo.com.br/") ganha https://. Só http(s) com host de verdade. */
export function normalizaSite(site: string | null | undefined): string | null {
  const s = (site ?? '').trim();
  if (!s || /\s/.test(s)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function nomeJsonLd(html: string): string | null {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1]!) as { '@type'?: string; name?: string };
      if (j['@type'] === 'Event' && typeof j.name === 'string' && j.name.trim()) return decode(j.name);
    } catch { /* bloco inválido: tenta o próximo */ }
  }
  return null;
}

/**
 * Lê a página de UM evento. O período vem do texto visível ("22 de Setembro a 24 de Setembro de 2027"): o endDate do JSON-LD deles
 * repete o início. Sem nome, período ou localidade, devolve null (página de lista, evento removido ou layout novo).
 */
export function parsePanrotasEvento(html: string, urlFinal: string): EventoColetado | null {
  const canonica = /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i.exec(html)?.[1] ?? urlFinal;
  const id = panrotasIdDe(canonica) ?? panrotasIdDe(urlFinal);
  if (id === null) return null;
  const titulo = nomeJsonLd(html) ?? decode(/<meta[^>]+og:title[^>]+content="([^"]+)"/i.exec(html)?.[1]?.split('|')[1] ?? '');
  const data = campo(html, 'Data');
  const local = campo(html, 'Localidade');
  const periodo = data ? parsePeriodoPt(data) : null;
  if (!titulo || !periodo || !local) return null;
  const siteTxt = /class="titleInfo">\s*Site\s*<\/span>\s*<span class="valueInfo">\s*<a[^>]+href="([^"]+)"/i.exec(html)?.[1] ?? campo(html, 'Site');
  return {
    chave: `panrotas:${id}`, titulo: tituloLegivel(titulo), ...periodo, local: normalizaLocal(local), url: normalizaSite(siteTxt),
    fonteUrl: canonica.startsWith('https://') ? canonica : `https://${PANROTAS_HOST}${new URL(canonica, `https://${PANROTAS_HOST}`).pathname}`,
    editorias: ['travel'],
  };
}

const SIGLAS = new Set(['ABAV', 'ITB', 'WTM', 'ILTM', 'IPW', 'GBTA', 'BTL', 'BIT', 'BNT', 'BTM', 'AIME', 'IBTM', 'IMEX', 'TRENZ', 'SP', 'RJ', 'MG', 'PR', 'RS', 'SC', 'EUA', 'ANATO', 'UGART', 'AVIRRP', 'EBS', 'EMEC', 'WEC', 'LACTE', 'L.E.', 'II', 'III', 'IV']);
const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o']);

/** Título todo em maiúsculas vira legível ("ABAV EXPO 2027" → "ABAV Expo 2027"); título já misto fica como veio. */
export function tituloLegivel(t: string): string {
  if (/[a-zà-ú]/.test(t)) return t;
  return t.split(/(\s+)/).map((w, i) => {
    if (/^\s+$/.test(w) || /\d/.test(w) || SIGLAS.has(w)) return w;
    const lw = w.toLocaleLowerCase('pt-BR');
    if (i > 0 && MINUSCULAS.has(lw)) return lw;
    return lw.replace(/^(\p{L})/u, (c) => c.toLocaleUpperCase('pt-BR')).replace(/-(\p{L})/gu, (_, c: string) => `-${c.toLocaleUpperCase('pt-BR')}`);
  }).join('');
}

/**
 * Fora do escopo do portal (fidelização, viagem, pagamentos, varejo): pesca, alimentação, aviação executiva, eventos corporativos
 * (MICE) e prêmios do setor de eventos. A lista é curta e explícita; o resto da agenda de turismo entra na editoria Travel.
 */
const FORA_DO_ESCOPO = /\b(pesca|fispal|food ?service|gastronom|labace|emec|wec \d{4}|imex|ibtm|evento business show|pr[eê]mio caio|mountain travel)\b/i;

export const foraDoEscopo = (titulo: string): boolean => FORA_DO_ESCOPO.test(titulo);

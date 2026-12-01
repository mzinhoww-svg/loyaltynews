/**
 * Filtros da agenda (R3-04): cidade, online/presencial, mês e segmento.
 *
 * A agenda do Studio publica só local (texto livre), datas, link e editorias — não há coluna de modalidade nem de
 * cidade. Em vez de inventar dado, o portal LÊ o que foi publicado:
 *  - modalidade: o local declara online/virtual/remoto/ao vivo/transmissão/webinar/híbrido, ou é uma URL, quando o
 *    evento acontece na rede; qualquer outro local publicado é um endereço físico (presencial). Sem local, fica
 *    indefinida e o evento só aparece em "Todos".
 *  - cidade: primeiro trecho do local, sem o parêntese de observação e sem a sigla de UF ("São Paulo, SP",
 *    "Rio de Janeiro - RJ" e "Belo Horizonte (MOCK)" viram "São Paulo", "Rio de Janeiro" e "Belo Horizonte").
 *  - segmento: as editorias publicadas no evento (nome canônico em @ln/contracts).
 *  - mês: o mês de início publicado.
 * Evento com dado ausente nunca é classificado por palpite: fica fora do filtro e visível em "Todos".
 */
import type { EventItem } from './types';

export type Modalidade = 'online' | 'presencial';

const URL = /^https?:\/\//i;
const ONLINE = /\b(on-?line|virtual|remot[oa]s?|ao vivo|transmiss[aã]o|webinar|h[ií]brid[oa]s?)\b/i;
const UF = /\s*[,\-/|]\s*([A-Z]{2})\.?$/;
/** Trecho que nomeia o lugar (não a cidade): "Auditório, São Paulo" tem a cidade depois do lugar. */
const NAO_CIDADE = /^(audit[oó]rio|sala|hotel|centro de conven[çc]|pavilh|expo|arena|teatro|campus|espa[çc]o|rua|r\.|av\.|avenida|est[áa]dio|clube|resort|shopping|parque|pr[ée]dio|bloco|andar|online|virtual)\b/i;
const UF_SO = /^[A-Z]{2}$/;

/** "São Paulo, SP" -> "São Paulo"; "Belo Horizonte (MOCK)" -> "Belo Horizonte"; "Auditório, São Paulo" -> "São Paulo". */
export function cidadeDoLocal(local: string): string | undefined {
  const semParenteses = local.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!semParenteses) return undefined;
  // Divide em trechos e descarta o que nomeia lugar/sala/UF: sobra o trecho com a cidade.
  const partes = semParenteses
    .split(/\s*[,|]\s*|\s+[-–—]\s+/)
    .map((p) => p.trim())
    .filter((p) => p && !UF_SO.test(p) && !/^\d+$/.test(p) && !NAO_CIDADE.test(p));
  const cidade = (partes[0] ?? '').replace(UF, '').trim();
  if (!cidade || cidade.length > 60) return undefined;
  if (!/[A-Za-zÀ-ÿ]/.test(cidade)) return undefined;
  if (/\d{3,}/.test(cidade)) return undefined;
  return cidade;
}

/** Modalidade e cidade lidas do local publicado; `undefined` = a fonte não informa (não é palpite).
 *  `declarado` só é true quando o próprio local diz online: é o único caso em que o portal pode afirmar a modalidade
 *  em dado estruturado; presencial é conclusão de filtro, não declaração da fonte. */
export function lerLocal(local: string | undefined): { modalidade?: Modalidade; cidade?: string; declarado?: boolean } {
  const texto = (local ?? '').trim();
  if (!texto) return {};
  if (URL.test(texto) || ONLINE.test(texto)) return { modalidade: 'online', declarado: true };
  return { modalidade: 'presencial', cidade: cidadeDoLocal(texto) };
}

/** "2026-12-03" ou ISO com hora -> "2026-12". */
export function mesDe(inicio: string): string | undefined {
  const m = /^(\d{4})-(0[1-9]|1[0-2])/.exec(inicio);
  return m ? `${m[1]}-${m[2]}` : undefined;
}

export interface FiltroAgenda {
  modalidade?: Modalidade;
  cidade?: string;
  mes?: string;
  segmento?: string;
}

/** O evento passa por todos os filtros ativos; dado ausente não casa com filtro (aparece só em "Todos"). */
export function casaFiltro(ev: EventItem, f: FiltroAgenda): boolean {
  if (f.modalidade && ev.online !== (f.modalidade === 'online')) return false;
  if (f.cidade && ev.city !== f.cidade) return false;
  if (f.mes && mesDe(ev.startsAt) !== f.mes) return false;
  if (f.segmento && !(ev.segments ?? []).includes(f.segmento)) return false;
  return true;
}

export function temFiltro(f: FiltroAgenda): boolean {
  return Boolean(f.modalidade ?? f.cidade ?? f.mes ?? f.segmento);
}

export interface Facetas {
  modalidades: Modalidade[];
  cidades: string[];
  meses: string[];
  segmentos: string[];
}

/** Opções de filtro a partir dos eventos publicados: só o que existe no dado, em ordem estável. */
export function facetas(eventos: EventItem[]): Facetas {
  const modalidades = new Set<Modalidade>();
  const cidades = new Set<string>();
  const meses = new Set<string>();
  const segmentos = new Set<string>();
  for (const ev of eventos) {
    if (ev.online === true) modalidades.add('online');
    if (ev.online === false) modalidades.add('presencial');
    if (ev.city) cidades.add(ev.city);
    const mes = mesDe(ev.startsAt);
    if (mes) meses.add(mes);
    for (const s of ev.segments ?? []) segmentos.add(s);
  }
  return {
    modalidades: (['presencial', 'online'] as const).filter((m) => modalidades.has(m)),
    cidades: [...cidades].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    meses: [...meses].sort(),
    segmentos: [...segmentos].sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}

/** Lê e valida os filtros da URL contra as opções que existem no dado (parâmetro desconhecido é ignorado). */
export function lerFiltro(sp: { filtro?: string; cidade?: string; mes?: string; segmento?: string }, f: Facetas): FiltroAgenda {
  const filtro: FiltroAgenda = {};
  if (sp.filtro === 'online' || sp.filtro === 'presencial') filtro.modalidade = sp.filtro;
  if (sp.cidade && f.cidades.includes(sp.cidade)) filtro.cidade = sp.cidade;
  if (sp.mes && f.meses.includes(sp.mes)) filtro.mes = sp.mes;
  if (sp.segmento && f.segmentos.includes(sp.segmento)) filtro.segmento = sp.segmento;
  return filtro;
}

/** Href com os filtros atuais trocados; valor vazio remove aquele filtro. */
export function hrefFiltro(atual: FiltroAgenda, mudanca: FiltroAgenda): string {
  const next = { ...atual, ...mudanca };
  const qs = new URLSearchParams();
  if (next.modalidade) qs.set('filtro', next.modalidade);
  if (next.cidade) qs.set('cidade', next.cidade);
  if (next.mes) qs.set('mes', next.mes);
  if (next.segmento) qs.set('segmento', next.segmento);
  const s = qs.toString();
  return s ? `/agenda?${s}` : '/agenda';
}

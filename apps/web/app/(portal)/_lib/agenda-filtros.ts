/**
 * Filtros da agenda (R3-04): região (Brasil/exterior), cidade, online/presencial, mês e segmento.
 *
 * A agenda do Studio publica só local (texto livre), datas, link e editorias — não há coluna de modalidade nem de
 * cidade. Em vez de inventar dado, o portal LÊ o que foi publicado:
 *  - modalidade: o local declara online/virtual/remoto/ao vivo/transmissão/webinar/híbrido, ou é uma URL, quando o
 *    evento acontece na rede; qualquer outro local publicado é um endereço físico (presencial). Sem local, fica
 *    indefinida e o evento só aparece em "Todos".
 *  - cidade: primeiro trecho do local, sem o parêntese de observação e sem a sigla de UF ("São Paulo, SP",
 *    "Rio de Janeiro - RJ" e "Belo Horizonte (MOCK)" viram "São Paulo", "Rio de Janeiro" e "Belo Horizonte").
 *  - país: último trecho do local quando é um país conhecido, ou Brasil quando o local traz UF; a cidade é o trecho antes
 *    do país/UF ("Pro Magno Centro de Eventos, São Paulo, SP" é São Paulo, não o centro de eventos).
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

/** Siglas de UF do Brasil: "Curitiba, PR" é Brasil; "Orlando, FL, Estados Unidos" não. */
const UFS_BR = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
/** Países como a curadoria publica (último trecho do local). Grafias equivalentes viram uma só. */
const PAISES = new Set([
  'Brasil', 'Argentina', 'Chile', 'Colômbia', 'Peru', 'Uruguai', 'Paraguai', 'Bolívia', 'Equador', 'Venezuela', 'México', 'Panamá',
  'Costa Rica', 'República Dominicana', 'Porto Rico', 'Bahamas', 'Jamaica', 'Cuba', 'Estados Unidos', 'EUA', 'Canadá',
  'Portugal', 'Espanha', 'França', 'Itália', 'Alemanha', 'Holanda', 'Países Baixos', 'Bélgica', 'Suíça', 'Áustria', 'Inglaterra',
  'Reino Unido', 'Escócia', 'Irlanda', 'Dinamarca', 'Suécia', 'Noruega', 'Finlândia', 'Polônia', 'Grécia', 'Croácia', 'Hungria',
  'República Tcheca', 'Turquia', 'Mônaco', 'Israel', 'Egito', 'Marrocos', 'África do Sul', 'Arábia Saudita', 'Emirados Árabes',
  'Emirados Árabes Unidos', 'Catar', 'Qatar', 'Índia', 'China', 'Hong Kong', 'Japão', 'Coreia do Sul', 'Taiwan', 'Tailândia',
  'Singapura', 'Cingapura', 'Malásia', 'Indonésia', 'Vietnã', 'Filipinas', 'Austrália', 'Nova Zelândia',
]);
const PAIS_CANONICO: Record<string, string> = {
  Cingapura: 'Singapura', EUA: 'Estados Unidos', 'Países Baixos': 'Holanda', 'Emirados Árabes Unidos': 'Emirados Árabes', Qatar: 'Catar',
};
/** País que é a própria cidade: "Marina Bay Sands, Cingapura" acontece em Singapura. */
const CIDADE_ESTADO = new Set(['Singapura', 'Mônaco', 'Hong Kong']);
/** Complexos que a fonte publica no lugar da cidade (resort, centro de eventos), com a cidade onde ficam. */
const LUGAR_NA_CIDADE: Record<string, string> = { 'Baha Mar': 'Nassau' };

const trechos = (local: string) =>
  local
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s*[,|]\s*|\s+[-–—]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

/** País lido do local: o último trecho quando é um país conhecido; uma UF brasileira no local indica Brasil. */
export function paisDoLocal(local: string): string | undefined {
  const partes = trechos(local);
  const ultimo = partes.at(-1);
  if (ultimo && PAISES.has(ultimo)) return PAIS_CANONICO[ultimo] ?? ultimo;
  if (partes.some((p) => UFS_BR.has(p.replace(/\.$/, '')))) return 'Brasil';
  return undefined;
}

const cidadeValida = (cidade: string | undefined) =>
  cidade && cidade.length <= 60 && /[A-Za-zÀ-ÿ]/.test(cidade) && !/\d{3,}/.test(cidade) ? cidade : undefined;

/**
 * "São Paulo, SP" -> "São Paulo"; "Belo Horizonte (MOCK)" -> "Belo Horizonte"; "Auditório, São Paulo" -> "São Paulo";
 * "Pro Magno Centro de Eventos, São Paulo, SP" -> "São Paulo"; "RAI, Amsterdã, Holanda" -> "Amsterdã";
 * "Marina Bay Sands, Cingapura" -> "Singapura". Com país no local, a cidade é o trecho logo antes dele (ou da UF):
 * o que vem antes é o lugar do evento, não a cidade.
 */
export function cidadeDoLocal(local: string): string | undefined {
  const partes = trechos(local);
  if (!partes.length) return undefined;
  const pais = paisDoLocal(local);
  const semPais = pais && PAISES.has(partes.at(-1) ?? '') ? partes.slice(0, -1) : partes;
  const candidatas = semPais.filter((p) => !UF_SO.test(p) && !/^\d+$/.test(p) && !NAO_CIDADE.test(p)).map((p) => p.replace(UF, '').trim());
  if (pais) {
    if (CIDADE_ESTADO.has(pais)) return pais;
    const c = candidatas.at(-1);
    return cidadeValida(c ? (LUGAR_NA_CIDADE[c] ?? c) : undefined);
  }
  return cidadeValida(candidatas[0]);
}

/** Modalidade, cidade e país lidos do local publicado; `undefined` = a fonte não informa (não é palpite).
 *  `declarado` só é true quando o próprio local diz online: é o único caso em que o portal pode afirmar a modalidade
 *  em dado estruturado; presencial é conclusão de filtro, não declaração da fonte. */
export function lerLocal(local: string | undefined): { modalidade?: Modalidade; cidade?: string; pais?: string; declarado?: boolean } {
  const texto = (local ?? '').trim();
  if (!texto) return {};
  if (URL.test(texto) || ONLINE.test(texto)) return { modalidade: 'online', declarado: true };
  const pais = paisDoLocal(texto);
  return { modalidade: 'presencial', cidade: cidadeDoLocal(texto), ...(pais ? { pais } : {}) };
}

/** "2026-12-03" ou ISO com hora -> "2026-12". */
export function mesDe(inicio: string): string | undefined {
  const m = /^(\d{4})-(0[1-9]|1[0-2])/.exec(inicio);
  return m ? `${m[1]}-${m[2]}` : undefined;
}

export type Regiao = 'brasil' | 'exterior';

export interface FiltroAgenda {
  modalidade?: Modalidade;
  /** Brasil ou exterior, pelo país lido do local; evento sem país só aparece em "Todos". */
  regiao?: Regiao;
  cidade?: string;
  mes?: string;
  segmento?: string;
}

/** O evento passa por todos os filtros ativos; dado ausente não casa com filtro (aparece só em "Todos"). */
export function casaFiltro(ev: EventItem, f: FiltroAgenda): boolean {
  if (f.modalidade && ev.online !== (f.modalidade === 'online')) return false;
  if (f.regiao && (!ev.country || (ev.country === 'Brasil') !== (f.regiao === 'brasil'))) return false;
  if (f.cidade && ev.city !== f.cidade) return false;
  if (f.mes && mesDe(ev.startsAt) !== f.mes) return false;
  if (f.segmento && !(ev.segments ?? []).includes(f.segmento)) return false;
  return true;
}

export function temFiltro(f: FiltroAgenda): boolean {
  return Boolean(f.modalidade ?? f.regiao ?? f.cidade ?? f.mes ?? f.segmento);
}

export interface Facetas {
  modalidades: Modalidade[];
  regioes: Regiao[];
  /** País de cada cidade (para agrupar a lista de cidades por país). */
  paisDaCidade: Record<string, string>;
  cidades: string[];
  meses: string[];
  segmentos: string[];
}

/** Opções de filtro a partir dos eventos publicados: só o que existe no dado, em ordem estável. */
export function facetas(eventos: EventItem[]): Facetas {
  const modalidades = new Set<Modalidade>();
  const regioes = new Set<Regiao>();
  const paisDaCidade: Record<string, string> = {};
  const cidades = new Set<string>();
  const meses = new Set<string>();
  const segmentos = new Set<string>();
  for (const ev of eventos) {
    if (ev.online === true) modalidades.add('online');
    if (ev.online === false) modalidades.add('presencial');
    if (ev.city) cidades.add(ev.city);
    if (ev.country) regioes.add(ev.country === 'Brasil' ? 'brasil' : 'exterior');
    if (ev.city && ev.country) paisDaCidade[ev.city] = ev.country;
    const mes = mesDe(ev.startsAt);
    if (mes) meses.add(mes);
    for (const s of ev.segments ?? []) segmentos.add(s);
  }
  return {
    modalidades: (['presencial', 'online'] as const).filter((m) => modalidades.has(m)),
    regioes: (['brasil', 'exterior'] as const).filter((r) => regioes.has(r)),
    paisDaCidade,
    cidades: [...cidades].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    meses: [...meses].sort(),
    segmentos: [...segmentos].sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}

/** Lê e valida os filtros da URL contra as opções que existem no dado (parâmetro desconhecido é ignorado). */
export function lerFiltro(sp: { filtro?: string; regiao?: string; cidade?: string; mes?: string; segmento?: string }, f: Facetas): FiltroAgenda {
  const filtro: FiltroAgenda = {};
  if (sp.filtro === 'online' || sp.filtro === 'presencial') filtro.modalidade = sp.filtro;
  if ((sp.regiao === 'brasil' || sp.regiao === 'exterior') && f.regioes.includes(sp.regiao)) filtro.regiao = sp.regiao;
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
  if (next.regiao) qs.set('regiao', next.regiao);
  if (next.cidade) qs.set('cidade', next.cidade);
  if (next.mes) qs.set('mes', next.mes);
  if (next.segmento) qs.set('segmento', next.segmento);
  const s = qs.toString();
  return s ? `/agenda?${s}` : '/agenda';
}

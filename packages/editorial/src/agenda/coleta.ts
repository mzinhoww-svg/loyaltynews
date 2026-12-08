// Rodada da agenda de eventos (DP-126). Sem modelo e sem nada tarifado. Três passos, nesta ordem:
//  1. semente: grava o que falta da curadoria e do retrato da Panrotas (sem rede);
//  2. novos na Panrotas: lê as páginas de ids depois do maior conhecido, até achar alguns vazios seguidos (a lista deles é vedada pelo
//     robots.txt; a página de cada evento não é);
//  3. conferência: relê alguns eventos futuros da Panrotas já gravados (primeiro os sem site oficial) e corrige data, local e site.
// O coletor só mexe em evento que ele mesmo gravou e que ninguém moderou depois (moderadoPor = servico:agenda); rejeitado fica rejeitado.
import type { Source } from '../types';
import { foraDoEscopo, PANROTAS_HOST, PANROTAS_PREFIX, panrotasEventoUrl, parsePanrotasEvento, type EventoColetado } from './panrotas';
import { PANROTAS_MAIOR_ID_SEMENTE, sementeCuradoria, sementePanrotas } from './semente';

export const AGENDA_SERVICE_ACTOR = 'servico:agenda';

/** Cadastro da Panrotas para a AGENDA (separado do cadastro de notícias): só o caminho /agenda-eventos/. */
export const PANROTAS_AGENDA_SOURCE: Source = {
  id: 'panrotas-agenda',
  name: 'Panrotas (agenda de eventos)',
  kind: 'trade_media',
  editorias: ['travel'],
  host: PANROTAS_HOST,
  pathPrefix: PANROTAS_PREFIX.replace(/\/$/, ''),
  listingUrl: `https://${PANROTAS_HOST}${PANROTAS_PREFIX}`,
  feedUrl: null,
  termsUrl: null,
  // Sem termos de uso publicados (só política de privacidade); robots.txt libera a página do evento e veda a lista (ajax-*).
  termsStatus: 'approved',
  urlVerified: true,
  robotsRespected: true,
  paywall: 'none',
  enabled: true,
  imageRights: null,
  maxRequestsPerHour: 30,
  notes: 'DP-126: só fatos (nome, período, local, site oficial) de /agenda-eventos/AAAA/M/slug_ID.html; nunca a lista por ajax.',
};

export interface EventoGravado {
  id: string;
  chave: string;
  moderacao: string;
  moderadoPor: string | null;
  inicio: string;
  fim: string;
  local: string;
  url: string | null;
}

export interface AgendaStore {
  /** Eventos já gravados com essas chaves (chaveDedupe "coleta:<chave>"). */
  porChaves(chaves: string[]): Promise<EventoGravado[]>;
  /** Eventos da Panrotas gravados pelo coletor, ainda não encerrados. */
  panrotasFuturos(hoje: string): Promise<EventoGravado[]>;
  /** Maior id da Panrotas já gravado (qualquer estado), ou null. */
  maiorIdPanrotas(): Promise<number | null>;
  inserir(e: EventoColetado): Promise<void>;
  atualizar(id: string, campos: Partial<Pick<EventoColetado, 'inicio' | 'fim' | 'local' | 'url'>>): Promise<void>;
}

export type LerPagina = (url: string) => Promise<{ body: string } | { skip: { code: string; detail: string } }>;

export interface RodadaAgendaOpcoes {
  store: AgendaStore;
  ler: LerPagina;
  hoje: string;
  /** Ids novos lidos por rodada, no máximo. */
  maxSondas?: number;
  /** Para depois de N ids vazios seguidos. */
  vaziosParaParar?: number;
  /** Eventos já gravados relidos por rodada. */
  maxConferencias?: number;
}

export interface ResumoAgenda {
  semeados: number;
  novos: number;
  atualizados: number;
  lidas: number;
  foraDoEscopo: number;
  falhas: string[];
}

const doColetor = (g: EventoGravado) => g.moderadoPor === AGENDA_SERVICE_ACTOR && g.moderacao !== 'rejeitado';
const idDe = (chave: string) => Number(chave.split(':')[1]);

export async function rodadaAgenda(o: RodadaAgendaOpcoes): Promise<ResumoAgenda> {
  const r: ResumoAgenda = { semeados: 0, novos: 0, atualizados: 0, lidas: 0, foraDoEscopo: 0, falhas: [] };
  const { store, hoje } = o;

  // 1. semente (sem rede)
  const semente = [...sementeCuradoria(), ...sementePanrotas()].filter((e) => e.fim >= hoje);
  const ja = new Set((await store.porChaves(semente.map((e) => e.chave))).map((g) => g.chave));
  for (const e of semente) {
    if (ja.has(e.chave)) continue;
    await store.inserir(e);
    r.semeados++;
  }

  // 2. ids novos na Panrotas
  const maxSondas = o.maxSondas ?? 15;
  const vaziosParaParar = o.vaziosParaParar ?? 5;
  let id = Math.max((await store.maiorIdPanrotas()) ?? 0, PANROTAS_MAIOR_ID_SEMENTE) + 1;
  let vazios = 0;
  for (let n = 0; n < maxSondas && vazios < vaziosParaParar; n++, id++) {
    const pagina = await o.ler(panrotasEventoUrl(id));
    if ('skip' in pagina) {
      // recusa nossa (robots, teto, pausa) ou do site: para a varredura, sem insistir
      if (pagina.skip.code !== 'http_error') { r.falhas.push(`panrotas ${id}: ${pagina.skip.code}`); break; }
      vazios++;
      continue;
    }
    r.lidas++;
    const ev = parsePanrotasEvento(pagina.body, panrotasEventoUrl(id));
    if (!ev || idDe(ev.chave) !== id) { vazios++; continue; }
    vazios = 0;
    if (ev.fim < hoje) continue;
    if (foraDoEscopo(ev.titulo)) { r.foraDoEscopo++; continue; }
    const [g] = await store.porChaves([ev.chave]);
    if (!g) { await store.inserir(ev); r.novos++; }
  }

  // 3. conferência dos já gravados (sem site oficial primeiro)
  const maxConf = o.maxConferencias ?? 8;
  const futuros = (await store.panrotasFuturos(hoje)).filter(doColetor).sort((a, b) => Number(a.url !== null) - Number(b.url !== null) || a.inicio.localeCompare(b.inicio));
  for (const g of futuros.slice(0, maxConf)) {
    const pid = idDe(g.chave);
    const pagina = await o.ler(panrotasEventoUrl(pid));
    if ('skip' in pagina) {
      if (pagina.skip.code !== 'http_error') { r.falhas.push(`panrotas ${pid}: ${pagina.skip.code}`); break; }
      continue;
    }
    r.lidas++;
    const ev = parsePanrotasEvento(pagina.body, panrotasEventoUrl(pid));
    if (!ev || idDe(ev.chave) !== pid) continue;
    const campos: Partial<Pick<EventoColetado, 'inicio' | 'fim' | 'local' | 'url'>> = {};
    if (ev.inicio !== g.inicio) campos.inicio = ev.inicio;
    if (ev.fim !== g.fim) campos.fim = ev.fim;
    if (ev.url && ev.url !== g.url) campos.url = ev.url;
    // local da semente foi escrito em português ("Berlim"); só troca quando a cidade muda de fato
    if (primeiraParte(ev.local) !== primeiraParte(g.local) && !mesmoLugar(ev.local, g.local)) campos.local = ev.local;
    if (Object.keys(campos).length) { await store.atualizar(g.id, campos); r.atualizados++; }
  }
  return r;
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const primeiraParte = (local: string) => semAcento(local.split(',')[0] ?? '').trim();
/** Mesmo país no fim do texto e cidade parecida (Berlin/Berlim, Beijing/Pequim ficam como estão). */
const mesmoLugar = (a: string, b: string) => {
  const pa = semAcento(a).split(',').map((s) => s.trim());
  const pb = semAcento(b).split(',').map((s) => s.trim());
  return pa.at(-1) === pb.at(-1) && (pa[0]!.slice(0, 4) === pb[0]!.slice(0, 4));
};

/** Linha de log da rodada (só contagens). */
export const linhaAgenda = (r: ResumoAgenda): string =>
  `agenda semeados=${r.semeados} novos=${r.novos} atualizados=${r.atualizados} lidas=${r.lidas} fora_do_escopo=${r.foraDoEscopo}${r.falhas.length ? ` falhas=${r.falhas.join(';')}` : ''}`;

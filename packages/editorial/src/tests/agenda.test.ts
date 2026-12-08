import { describe, expect, it } from 'vitest';
import {
  CURADORIA, foraDoEscopo, normalizaSite, parsePanrotasEvento, parsePeriodoPt, rodadaAgenda, sementeCuradoria, sementePanrotas, tituloLegivel,
  AGENDA_SERVICE_ACTOR, PANROTAS_AGENDA_SOURCE, USER_AGENT, assertAllowedUrl, panrotasEventoUrl, parseRobots, type AgendaStore, type EventoColetado, type EventoGravado, type LerPagina,
} from '../index';

/** Recorte real (07/12/2026) da página de evento da Panrotas: JSON-LD com endDate errado e o bloco visível com o período certo. */
const paginaPanrotas = (id: number, nome: string, data: string, local: string, site = 'http://abavexpo.com.br/') => `<!doctype html><html><head>
<link rel="canonical" href="https://www.panrotas.com.br/agenda-eventos/2027/9/abav-expo-2027_${id}.html" />
<meta property="og:title" content="Feira | ${nome} | PANROTAS" />
<script type="application/ld+json">
{ "@context": "https://schema.org/", "@type": "Event", "name": "${nome}", "url": "abavexpo.com.br/",
  "location": { "@type": "Place", "address": { "@type": "PostalAddress", "addressLocality": "Rio de Janeiro", "streetAddress": ", , " }, "name": "" },
  "startDate": "2027-09-22T13:00", "endDate": "2027-09-22T13:00" }
</script></head><body>
<div class="boxflex"> <div class="conteudosFlex"> <span class="titleInfo"> Data </span> <span class="valueInfo"> ${data}&nbsp;&#149;&nbsp;13:00 às 20:00 </span> </div>
<div class="conteudosFlex"> <span class="titleInfo"> Localidade </span> <span class="valueInfo"> ${local} </span> </div>
<div class="conteudosFlex"> <span class="titleInfo"> Site </span> <span class="valueInfo"> <a target="_blank" href="${site}">abavexpo.com.br/</a> </span> </div> </div>
</body></html>`;
const LISTA = '<html><head><title>Calendário de eventos</title></head><body><h1>Calendário de eventos</h1></body></html>';

describe('datas em português', () => {
  it.each([
    ['8 de dezembro de 2026', '2026-12-08', '2026-12-08'],
    ['7 a 10 de janeiro de 2027', '2027-01-07', '2027-01-10'],
    ['28 de abril a 1 de maio de 2027', '2027-04-28', '2027-05-01'],
    ['16 de Março a 18 de Março de 2027', '2027-03-16', '2027-03-18'],
    ['30 de dezembro a 2 de janeiro de 2027', '2026-12-30', '2027-01-02'],
    ['28 de dezembro de 2026 a 2 de janeiro de 2027', '2026-12-28', '2027-01-02'],
  ])('%s', (txt, inicio, fim) => expect(parsePeriodoPt(txt)).toEqual({ inicio, fim }));

  it('data que não existe ou texto sem data não vira palpite', () => {
    expect(parsePeriodoPt('31 de fevereiro de 2027')).toBeNull();
    expect(parsePeriodoPt('10 a 7 de janeiro de 2027')).toBeNull();
    expect(parsePeriodoPt('em breve')).toBeNull();
    expect(parsePeriodoPt('3 de brumário de 2027')).toBeNull();
  });
});

describe('página de evento da Panrotas', () => {
  it('lê nome, período visível (não o endDate do JSON-LD), local e site oficial', () => {
    const ev = parsePanrotasEvento(paginaPanrotas(2251, 'ABAV EXPO 2027', '22 de Setembro a 24 de Setembro de 2027', 'Rio de Janeiro, RJ - Brasil'), 'https://www.panrotas.com.br/agenda-eventos/2027/1/evento_2251.html');
    expect(ev).toEqual({
      chave: 'panrotas:2251', titulo: 'ABAV Expo 2027', inicio: '2027-09-22', fim: '2027-09-24', local: 'Rio de Janeiro, RJ, Brasil',
      url: 'http://abavexpo.com.br/', fonteUrl: 'https://www.panrotas.com.br/agenda-eventos/2027/9/abav-expo-2027_2251.html', editorias: ['travel'],
    });
  });

  it('página da lista (id inexistente redireciona para lá) ou sem período não vira evento', () => {
    expect(parsePanrotasEvento(LISTA, 'https://www.panrotas.com.br/agenda-eventos/')).toBeNull();
    expect(parsePanrotasEvento(paginaPanrotas(1, 'X', 'a definir', 'São Paulo'), 'https://www.panrotas.com.br/agenda-eventos/2027/1/x_1.html')).toBeNull();
  });

  it('site sem protocolo ganha https; lixo é descartado', () => {
    expect(normalizaSite('www.itb.com/de')).toBe('https://www.itb.com/de');
    expect(normalizaSite('javascript:alert(1)')).toBeNull();
    expect(normalizaSite('não informado')).toBeNull();
  });

  it('título em maiúsculas fica legível sem estragar siglas', () => {
    expect(tituloLegivel('ILTM LATIN AMERICA 2027')).toBe('ILTM Latin America 2027');
    expect(tituloLegivel('FESTIVAL DAS CATARATAS')).toBe('Festival das Cataratas');
    expect(tituloLegivel('ITB Berlin')).toBe('ITB Berlin');
  });

  it('fora do escopo: pesca, food service, MICE e aviação executiva', () => {
    for (const t of ['Pesca Trade Show 2027', 'Fispal Food Service', 'IMEX Frankfurt', 'LABACE', 'PRÊMIO CAIO 2026', 'WEC 2027']) expect(foraDoEscopo(t)).toBe(true);
    for (const t of ['WTM Latin America', 'ABAV Expo 2027', 'GBTA Convention 2027', 'Festuris']) expect(foraDoEscopo(t)).toBe(false);
  });
});

describe('semente', () => {
  it('toda entrada tem período válido, fonte https e editoria do portal; sem chave repetida', () => {
    const todas = [...sementeCuradoria(), ...sementePanrotas()];
    expect(todas.length).toBeGreaterThan(55);
    expect(new Set(todas.map((e) => e.chave)).size).toBe(todas.length);
    const editorias = new Set(['mercado', 'programas', 'pontos', 'bancos', 'varejo', 'travel', 'tech', 'crm', 'global', 'regulacao']);
    for (const e of todas) {
      expect(e.fim >= e.inicio, e.chave).toBe(true);
      expect(e.fonteUrl.startsWith('https://'), e.chave).toBe(true);
      expect(e.editorias.length).toBeGreaterThan(0);
      for (const ed of e.editorias) expect(editorias.has(ed), `${e.chave}:${ed}`).toBe(true);
    }
    expect(sementePanrotas().some((e) => /pesca|fispal/i.test(e.titulo))).toBe(false);
  });

  it('curadoria cobre fidelidade, pagamentos e varejo', () => {
    const eds = new Set(CURADORIA.flatMap((c) => c.editorias));
    for (const ed of ['programas', 'pontos', 'bancos', 'varejo']) expect(eds.has(ed)).toBe(true);
  });
});

class MemStore implements AgendaStore {
  rows: Array<EventoGravado & { titulo: string }> = [];
  async porChaves(chaves: string[]) { return this.rows.filter((r) => chaves.includes(r.chave)); }
  async panrotasFuturos(hoje: string) { return this.rows.filter((r) => r.chave.startsWith('panrotas:') && r.fim >= hoje); }
  async maiorIdPanrotas() { const ids = this.rows.filter((r) => r.chave.startsWith('panrotas:')).map((r) => Number(r.chave.split(':')[1])); return ids.length ? Math.max(...ids) : null; }
  async inserir(e: EventoColetado) { this.rows.push({ id: e.chave, chave: e.chave, titulo: e.titulo, moderacao: 'aprovado', moderadoPor: AGENDA_SERVICE_ACTOR, inicio: e.inicio, fim: e.fim, local: e.local, url: e.url }); }
  async atualizar(id: string, c: Partial<EventoColetado>) { Object.assign(this.rows.find((r) => r.id === id)!, c); }
}

describe('rodada da agenda', () => {
  it('semeia, acha ids novos, para nos vazios e completa o site oficial dos semeados', async () => {
    const store = new MemStore();
    const pedidos: string[] = [];
    const ler: LerPagina = async (url) => {
      pedidos.push(url);
      const id = Number(/_(\d+)\.html$/.exec(url)![1]);
      if (id === 2287) return { body: paginaPanrotas(2287, 'LOYALTY EXPO BRASIL 2027', '10 a 11 de junho de 2027', 'São Paulo - SP - Brasil', 'https://exemplo.com.br') };
      if (id === 2288) return { body: paginaPanrotas(2288, 'Pesca Trade Show 2028', '1 a 2 de março de 2028', 'São Paulo - SP - Brasil') };
      if (id === 2251) return { body: paginaPanrotas(2251, 'ABAV EXPO 2027', '23 de Setembro a 25 de Setembro de 2027', 'Rio de Janeiro, RJ - Brasil') };
      if (id > 2288) return { body: LISTA };
      return { body: paginaPanrotas(id, 'Evento', '1 a 2 de março de 2027', 'Lugar - Brasil') };
    };
    const r = await rodadaAgenda({ store, ler, hoje: '2026-12-07', maxConferencias: 60 });
    expect(r.semeados).toBe(sementeCuradoria().length + sementePanrotas().length);
    expect(r.novos).toBe(1);
    expect(r.foraDoEscopo).toBe(1);
    expect(store.rows.find((x) => x.chave === 'panrotas:2287')?.titulo).toBe('Loyalty Expo Brasil 2027');
    // parou depois de 5 vazios seguidos (2289..2293)
    expect(pedidos.filter((u) => /_(2289|2290|2291|2292|2293)\.html$/.test(u))).toHaveLength(5);
    expect(pedidos.some((u) => u.endsWith('_2294.html'))).toBe(false);
    // conferência: data corrigida e site oficial preenchido
    const abav = store.rows.find((x) => x.chave === 'panrotas:2251')!;
    expect([abav.inicio, abav.fim, abav.url]).toEqual(['2027-09-23', '2027-09-25', 'http://abavexpo.com.br/']);
    // segunda rodada não duplica
    const r2 = await rodadaAgenda({ store, ler, hoje: '2026-12-07' });
    expect(r2.semeados).toBe(0);
    expect(r2.novos).toBe(0);
  });

  it('recusa nossa ou do site (robots, teto, pausa) para a varredura sem insistir; não mexe em evento moderado por gente', async () => {
    const store = new MemStore();
    await rodadaAgenda({ store, ler: async () => ({ body: LISTA }), hoje: '2026-12-07', maxConferencias: 0 });
    const abav = store.rows.find((x) => x.chave === 'panrotas:2251')!;
    abav.moderadoPor = 'chefe'; // editado/aprovado por gente no Studio
    let n = 0;
    const r = await rodadaAgenda({ store, ler: async () => { n++; return { skip: { code: 'rate_limited', detail: 'teto' } }; }, hoje: '2026-12-07' });
    expect(r.falhas.length).toBeGreaterThan(0);
    expect(n).toBe(2); // uma sonda de id novo + uma conferência, e para
    expect(abav.url).toBeNull();
  });
});

describe('robots.txt da Panrotas (lido em 07/12/2026)', () => {
  const ROBOTS = 'User-agent: *\nDisallow: *data.asp*\nDisallow: *ajax-common*\nDisallow: *ajax-*\nDisallow: /agenda-eventos/meus-eventos\nAllow: */pagina-1*\nDisallow: */pagina-*\n';
  it('libera a página do evento e o redirecionamento para a agenda; veda a lista por ajax', () => {
    const r = parseRobots(ROBOTS, USER_AGENT);
    expect(r.decide('/agenda-eventos/2027/1/evento_2290.html')).toBe(true);
    expect(r.decide('/agenda-eventos/')).toBe(true);
    expect(r.decide('/service-events/ajax-common/ajax-event-search.asp')).toBe(false);
    expect(assertAllowedUrl(panrotasEventoUrl(2290), [PANROTAS_AGENDA_SOURCE.host], PANROTAS_AGENDA_SOURCE.pathPrefix).pathname).toBe('/agenda-eventos/2027/1/evento_2290.html');
    expect(() => assertAllowedUrl('https://www.panrotas.com.br/service-events/ajax-common/x.asp', [PANROTAS_AGENDA_SOURCE.host], PANROTAS_AGENDA_SOURCE.pathPrefix)).toThrow();
  });
});

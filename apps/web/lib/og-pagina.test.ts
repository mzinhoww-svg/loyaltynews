import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OG_CARD } from './og-card';
import { OG_CAIXA, larguraEstimada, planejarOgPagina, textoSeguro, versaoOg, type DadosOg } from './og-pagina';
import { compartilhar, ogDaCampanha, ogDoEvento, ogDoIndicador, ogDoPar, ogDoPrograma } from '../app/(portal)/_lib/og-dados';
import type { CampanhaPublica } from './ln/campanhas';
import type { ProgramaPublico } from './ln/programas';
import type { ParDetalhe } from '../app/(portal)/_lib/campanhas';
import type { ProgramaIndicador } from '../app/(portal)/_lib/programa-indicador';
import type { EventItem } from '../app/(portal)/_lib/types';

/** Largura de cada letra (em) lida do próprio TTF; `null` = a fonte não tem a letra. */
function letras(arquivo: string): (c: string) => number | null {
  const b = readFileSync(new URL(`../public/fonts/${arquivo}`, import.meta.url));
  const tab = (nome: string) => { for (let i = 0; i < b.readUInt16BE(4); i++) if (b.toString('latin1', 12 + 16 * i, 16 + 16 * i) === nome) return b.readUInt32BE(20 + 16 * i); throw new Error(nome); };
  const [head, hhea, hmtx, cmap] = [tab('head'), tab('hhea'), tab('hmtx'), tab('cmap')];
  const t = cmap + b.readUInt32BE(cmap + 8);
  const n = b.readUInt16BE(t + 6) / 2;
  expect(b.readUInt16BE(t)).toBe(4);
  const glifo = (c: number) => {
    for (let i = 0; i < n; i++) {
      const ini = b.readUInt16BE(t + 16 + 2 * n + 2 * i);
      if (c > b.readUInt16BE(t + 14 + 2 * i) || c < ini) continue;
      const delta = b.readUInt16BE(t + 16 + 4 * n + 2 * i);
      const p = t + 16 + 6 * n + 2 * i;
      const desvio = b.readUInt16BE(p);
      return (desvio ? b.readUInt16BE(p + desvio + 2 * (c - ini)) : c + delta) & 0xffff;
    }
    return 0;
  };
  return (c) => { const g = glifo(c.codePointAt(0)!); return g ? b.readUInt16BE(hmtx + 4 * Math.min(g, b.readUInt16BE(hhea + 34) - 1)) / b.readUInt16BE(head + 18) : null; };
}

const base: DadosOg = { rotulo: 'Evento', titulo: 'Feira', situacao: null, numero: null, detalhe: 'São Paulo', secao: 'Agenda' };
const ENORME = 'PROGRAMA DE RELACIONAMENTO E RECOMPENSAS COOPERATIVAS DA AMAZÔNIA MWMWMW PARA AÇÃO FIDELIDADE INTERNACIONAL EXCLUSIVÍSSIMA';

describe('plano do card', () => {
  it('a fonte do card tem toda letra aceita e nenhuma é mais larga que a estimativa', () => {
    const todas = Array.from({ length: 0x2200 }, (_, i) => String.fromCodePoint(i)).filter((c) => textoSeguro(`x${c}x`) === `x${c}x`);
    expect(todas.length).toBeGreaterThan(190);
    for (const arquivo of ['inter-og-bold.ttf', 'inter-og-regular.ttf']) {
      const largura = letras(arquivo);
      expect(todas.filter((c) => { const l = largura(c); return l === null || l > larguraEstimada(c, 1); }), arquivo).toEqual([]);
    }
  });

  it('letra que a fonte não tem é trocada ou sai: o gerador nunca busca fonte fora', () => {
    expect(textoSeguro('Livelo → Smiles')).toBe('Livelo > Smiles');
    expect(textoSeguro('Łódź  Forum\n2027 ✈️')).toBe('Lódz Forum 2027');
  });

  it.each([[ENORME], ['x'.repeat(120)], ['Congresso Latino-Americano de Fidelização, Programas de Incentivo, Experiência do Cliente e Inovação em Meios de Pagamento: edição de trinta anos']])('nome longo cabe sem reticências nem corte: %s', (titulo) => {
    const p = planejarOgPagina({ ...base, titulo, rotulo: 'Transferência bonificada · Patrocinado · Exemplo', numero: { antes: 'até', valor: '133,3%', depois: 'de bônus, já encerrado' }, detalhe: 'Centro de Convenções Internacional, Florianópolis, Santa Catarina, Brasil' });
    const coluna = OG_CARD.width - 2 * OG_CARD.padding - OG_CAIXA.largura - OG_CAIXA.vao;
    for (const b of [p.titulo, p.detalhe!]) for (const l of b.linhas) expect(larguraEstimada(l, b.corpo)).toBeLessThanOrEqual(coluna);
    expect(p.titulo.linhas.join('').replace(/ /g, '')).toBe(titulo.replace(/ /g, ''));
    // sobra para o cabeçalho e o rodapé
    expect(p.titulo.linhas.length * p.titulo.altura + p.detalhe!.linhas.length * p.detalhe!.altura).toBeLessThanOrEqual(322);
    expect(larguraEstimada(p.numero!.valor, p.numero!.corpoValor)).toBeLessThanOrEqual(OG_CAIXA.largura - 2 * OG_CAIXA.respiro);
  });

  it('nome que não cabe nem no menor corpo é recusado', () => {
    expect(() => planejarOgPagina({ ...base, titulo: 'palavra '.repeat(120) })).toThrow();
    expect(() => planejarOgPagina({ ...base, titulo: '' })).toThrow();
  });
});

const prog = (id: string, nome: string) => ({ id, nome, slug: id });
const camp = (o: Partial<CampanhaPublica> = {}) => ({
  slug: 'livelo-smiles', tipoRotulo: 'Transferência bonificada', titulo: 'Livelo para Smiles com até 80% de bônus', origem: prog('livelo', 'Livelo'), destino: prog('smiles', 'Smiles'),
  bonus: 80, inicio: '2026-12-16T12:00:00Z', fim: '2026-12-19T02:59:00Z', status: 'ativa', patrocinador: null, ...o,
}) as CampanhaPublica;

describe('campanha', () => {
  it('ativa: nome sem repetir o bônus, número e período com ano', () => {
    expect(ogDaCampanha(camp())).toMatchObject({ titulo: 'Livelo para Smiles', situacao: { texto: 'Campanha ativa', viva: true }, numero: { antes: 'até', valor: '80%', depois: 'de bônus' }, detalhe: 'De 16 dez 2026 a 18 dez 2026' });
  });
  it('encerrada diz que encerrou, com o período, e perde o destaque', () => {
    const d = ogDaCampanha(camp({ status: 'encerrada' }));
    expect(d).toMatchObject({ situacao: { texto: 'Campanha encerrada', viva: false }, detalhe: 'De 16 dez 2026 a 18 dez 2026' });
    expect(d.numero!.depois).toContain('encerrado');
    expect(planejarOgPagina(d).viva).toBe(false);
    expect(ogDaCampanha(camp({ status: 'encerrada', fim: null })).detalhe).toBe('Começou em 16 dez 2026');
  });
  it('a que ainda vai começar não aparece como valendo', () => {
    expect(ogDaCampanha(camp({ status: 'proxima' })).situacao).toEqual({ texto: 'Próxima campanha', viva: false });
  });
  it('sem bônus não há número; patrocínio aparece', () => {
    const d = ogDaCampanha(camp({ bonus: null, titulo: 'Clube Smiles', patrocinador: { nome: 'x', slug: 'x' } }));
    expect(d.numero).toBeNull();
    expect(d.rotulo).toBe('Transferência bonificada · Patrocinado');
  });
  it('mudou a situação, mudou o endereço; o mesmo dado dá o mesmo endereço', () => {
    expect(versaoOg(ogDaCampanha(camp()))).toBe(versaoOg(ogDaCampanha(camp())));
    expect(versaoOg(ogDaCampanha(camp()))).not.toBe(versaoOg(ogDaCampanha(camp({ status: 'encerrada' }))));
  });
});

describe('evento', () => {
  const ev = (o: Partial<EventItem> = {}): EventItem => ({ slug: 'feira', title: 'Feira', startsAt: '2027-03-12', endsAt: '2027-03-14', dateOnly: true, place: 'Madri, Espanha', status: 'validado', ...o });
  const antes = new Date('2027-03-01T12:00:00Z');
  it('data e local', () => {
    expect(ogDoEvento(ev(), antes)).toMatchObject({ situacao: null, numero: { valor: '12 mar', depois: 'a 14 mar 2027' }, detalhe: 'Madri, Espanha' });
    expect(ogDoEvento(ev({ endsAt: undefined }), antes).numero).toMatchObject({ depois: 'de 2027' });
    expect(ogDoEvento(ev({ startsAt: '2027-12-30', endsAt: '2028-01-02' }), antes).numero).toEqual({ valor: '30 dez', depois: 'de 2027 a 2 jan 2028' });
  });
  it('cancelado e encerrado perdem o destaque', () => {
    expect(ogDoEvento(ev({ status: 'cancelado' }), antes).situacao).toEqual({ texto: 'Evento cancelado', viva: false });
    expect(ogDoEvento(ev(), new Date('2027-03-15T12:00:00Z')).situacao).toEqual({ texto: 'Evento encerrado', viva: false });
    expect(ogDoEvento(ev(), new Date('2027-03-14T20:00:00Z')).situacao).toBeNull();
  });
});

describe('par, programa e indicador', () => {
  const c = (o: object) => ({ vistaEm: '2026-12-17T12:00:00Z', bonus: 70, ate: '2026-12-21T02:59:00Z', situacao: 'encerrada', ...o });
  const par = (campanhas: object[]) => ({ chave: 'transfer_bonus|livelo|smiles', slug: 'livelo-smiles', rotulo: 'Transferência: Livelo → Smiles', campanhas, resumo: { maximo12m: 90 } }) as unknown as ParDetalhe;
  it('par com bônus no ar e sem', () => {
    expect(ogDoPar(par([c({ situacao: 'vigente' })]))).toMatchObject({ titulo: 'Livelo para Smiles', situacao: { viva: true }, numero: { valor: '70%' }, detalhe: 'Válido até 20 dez 2026' });
    expect(ogDoPar(par([c({})]))).toMatchObject({ situacao: { texto: 'Sem bônus no ar', viva: false }, numero: { valor: '90%', depois: 'maior bônus em 12\u00a0meses' }, detalhe: 'Última campanha vista em 17 dez 2026' });
    expect(ogDoPar({ ...par([]), slug: null }).numero).toBeNull();
  });
  it('programa: parceiros da ficha, ou nenhum número', () => {
    const p = (n: number) => ({ slug: 'x', nome: 'X', tipo: 'banco', empresa: 'Y', parceiros: Array.from({ length: n }, () => ({ slug: null, nome: 'z' })) }) as unknown as ProgramaPublico;
    expect(ogDoPrograma(p(1))).toMatchObject({ numero: { valor: '1', depois: 'parceiro de transferência' }, detalhe: 'Banco · Y' });
    expect(ogDoPrograma(p(0)).numero).toBeNull();
  });
  it('indicador: maior bônus no ar, com a data da leitura', () => {
    const i = (...v: (number | null)[]) => ({ nome: 'Smiles', d: { atualizadoEm: '2026-12-22T12:00:00Z' }, comoOrigem: [], comoDestino: [{ vigente: null }, ...v.map((bonus) => ({ vigente: { bonus } }))] }) as unknown as ProgramaIndicador;
    expect(ogDoIndicador(i(70, 90, null))).toMatchObject({ situacao: { viva: true }, numero: { valor: '90%' }, detalhe: '3 transferências com bônus em 22 dez 2026' });
    expect(ogDoIndicador(i())).toMatchObject({ situacao: { texto: 'Sem bônus no ar', viva: false }, numero: null });
  });
});

it('bloco de compartilhamento: imagem própria nos dois, sem título para o Next herdar o da página', () => {
  const m = compartilhar('par', 'transfer_bonus|*|smiles', '/x', base) as { openGraph: { images: { url: string; width: number; height: number; alt: string }[] }; twitter: { images: { url: string }[] } };
  const [img] = m.openGraph.images;
  expect(img).toMatchObject({ width: 1200, height: 630, alt: 'Feira. São Paulo' });
  expect(img!.url).toBe(`/og/par/transfer_bonus%7C*%7Csmiles?v=${versaoOg(base)}`);
  expect(m.twitter.images[0]!.url).toBe(img!.url);
  expect(m.openGraph).not.toHaveProperty('title');
});

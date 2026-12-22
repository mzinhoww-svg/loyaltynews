import { describe, expect, it } from 'vitest';
import { seguintesNoAnel, comparar } from '../../app/(portal)/_lib/anel';
import { distribuir, escolherRelacionadas, linksDaMateria, ordemDasMaterias, prepararAcervo, vizinhas, type ItemAcervo } from '../../app/(portal)/_lib/relacionadas';
import { outrasCampanhas } from '../../app/(portal)/_lib/outras-campanhas';
import { outrosEventos } from '../../app/(portal)/_lib/outros-eventos';
import { outrosProgramas } from '../../app/(portal)/_lib/outros-programas';
import { campanhasNoIndice } from '../../app/(portal)/_lib/seo-textos';
import { nomeDoEvento } from '../../app/(portal)/_lib/acervo';
import type { ArticleRef, EventItem } from '../../app/(portal)/_lib/types';
import { paraPublica, type CampanhaBase, type CampanhaPublica } from './campanhas';

// R3: o mínimo de links recebidos vale para a coleção inteira, não para uma página de exemplo.
const HORA = 3_600_000;
const INICIO = Date.parse('2026-10-01T09:00:00Z');
const PROGRAMAS = [{ slug: 'livelo', nome: 'Livelo' }, { slug: 'smiles', nome: 'Smiles' }, { slug: 'latam-pass', nome: 'LATAM Pass' }];
const ref = (slug: string, editoriaSlug: string, n: number, extra: Partial<ArticleRef> = {}): ArticleRef =>
  ({ slug, title: `Título ${slug}`, summary: 'Resumo.', editoriaSlug, publishedAt: new Date(INICIO + n * HORA).toISOString(), sponsored: false, ...extra });

/** Editorias desiguais: 1 matéria, 2 matérias e o resto dividido de forma torta. Datas repetidas de propósito. */
function acervoSintetico(total: number): ArticleRef[] {
  const nomes = ['Bradesco', 'Hilton', 'Decolar', 'Shopee', 'Anac'];
  return Array.from({ length: total }, (_, i) => {
    const editoria = i === 5 ? 'crm' : i === 9 || i === 300 ? 'tech' : i % 2 ? 'travel' : i % 3 ? 'bancos' : 'pontos';
    const programa = i % 7 === 0 ? PROGRAMAS[i % 3]!.nome : null;
    return ref(`m-${i}`, editoria, Math.floor(i / 2), {
      title: `Oferta ${programa ? `da ${programa} ` : ''}no mercado${i % 11 === 0 ? `, diz ${nomes[i % 5]}` : ''} ${i}`, sponsored: i % 50 === 0,
    });
  });
}

/** Quantas páginas diferentes apontam para cada item; de passagem, confere o que nenhum bloco pode ter. */
function recebidos<T extends { slug: string }>(paginas: readonly T[], links: (p: T) => { slug: string }[]): Map<string, number> {
  const conta = new Map(paginas.map((p) => [p.slug, 0]));
  for (const p of paginas) {
    const slugs = links(p).map((l) => l.slug);
    expect(new Set(slugs).size, `${p.slug}: link repetido`).toBe(slugs.length);
    expect(slugs, `${p.slug}: link para si`).not.toContain(p.slug);
    for (const s of slugs) {
      expect(conta.has(s), `${p.slug}: ${s} fora do índice`).toBe(true);
      conta.set(s, conta.get(s)! + 1);
    }
  }
  return conta;
}
const menor = (m: Map<string, number>) => Math.min(...m.values());

describe('anel', () => {
  const l = ['a', 'b', 'c', 'd'].map((slug) => ({ slug }));
  const ordem = (a: { slug: string }, b: { slug: string }) => comparar(a.slug, b.slug);
  const de = (slug: string, n: number, lista = l) => seguintesNoAnel(lista, { slug }, ordem, n).map((x) => x.slug);
  it('segue a ordem e volta ao começo', () => expect([de('b', 2), de('d', 2), de('c', 3)]).toEqual([['c', 'd'], ['a', 'b'], ['d', 'a', 'b']]));
  it('coleção menor que o pedido: cada um uma vez, nunca a própria', () => expect([de('a', 9), de('a', 3, [{ slug: 'a' }]), de('a', 3, [])]).toEqual([['b', 'c', 'd'], [], []]));
  it('página fora da coleção ocupa o lugar que teria', () => expect([de('bb', 2), de('z', 1)]).toEqual([['c', 'd'], ['a']]));
});

describe('matérias relacionadas', () => {
  const item = (slug: string, o: Partial<ItemAcervo>): ItemAcervo => ({ ...ref(slug, 'pontos', 0), em: 0, programas: [], assuntos: [], ...o });
  const atual = item('atual', { programas: ['livelo'], assuntos: ['hilton'] });

  it('programa vence assunto e editoria juntos; sem nada em comum fica fora; patrocinada também', () => {
    const c = [
      item('nada', { editoriaSlug: 'travel' }), item('editoria', {}), item('assunto', { assuntos: ['hilton'] }),
      item('programa', { programas: ['livelo'], editoriaSlug: 'travel' }), item('paga', { programas: ['livelo'], sponsored: true }), atual,
    ];
    expect(escolherRelacionadas(atual, c, new Map()).map((x) => x.slug)).toEqual(['programa', 'assunto', 'editoria']);
  });
  it('no empate, menos links recebidos e depois a mais recente; respeita o limite', () => {
    const c = [item('velha', { em: 1 }), item('nova', { em: 9 }), item('cheia', { em: 99 }), item('media', { em: 5 })];
    expect(escolherRelacionadas(atual, c, new Map([['cheia', 2]]), 3).map((x) => x.slug)).toEqual(['nova', 'media', 'velha']);
  });
  it('programa composto aceita outra caixa; de uma palavra, não ("esfera federal")', () => {
    const [a, b, c] = prepararAcervo([ref('a', 'x', 3, { title: 'Latam Pass dá bônus' }), ref('b', 'x', 2, { title: 'Na esfera federal' }), ref('c', 'x', 1, { summary: 'A Esfera mudou.' })], [...PROGRAMAS, { slug: 'esfera', nome: 'Esfera' }]);
    expect([a!.programas, b!.programas, c!.programas]).toEqual([['latam-pass'], [], ['esfera']]);
  });
  it('assunto é nome próprio que se repete, não a primeira palavra da frase', () => {
    const ac = prepararAcervo([ref('a', 'x', 3, { title: 'Hilton abre hotel' }), ref('b', 'x', 2, { title: 'Clientes da Hilton ganham' }), ref('c', 'x', 1, { title: 'Clientes pagam menos' })], []);
    expect(ac.map((x) => x.assuntos)).toEqual([['hilton'], ['hilton'], []]);
  });
  it('anterior é a mais antiga e próxima a mais recente, só da editoria', () => {
    const ac = prepararAcervo([ref('1', 'x', 1), ref('2', 'x', 2), ref('3', 'x', 3), ref('y', 'y', 2)], []);
    const v = (s: string) => { const r = vizinhas(ac.find((x) => x.slug === s)!, ac); return [r.anterior?.slug, r.proxima?.slug]; };
    expect([v('1'), v('2'), v('3'), v('y')]).toEqual([[undefined, '2'], ['1', '3'], ['2', undefined], [undefined, undefined]]);
  });
});

describe('mínimo de links recebidos no site inteiro', () => {
  const linksDe = (refs: ArticleRef[]) => {
    const acervo = prepararAcervo(refs, PROGRAMAS);
    const d = distribuir(acervo);
    return { acervo, d, conta: (dist = d) => recebidos(acervo, (a) => { const l = linksDaMateria(a, acervo, dist); return [...l.relacionadas, ...l.mais, l.anterior, l.proxima].flatMap((x) => x ?? []); }) };
  };

  it.each([4, 5, 12, 257, 600])('matérias: 3 ou mais com %i no acervo', (n) => {
    expect(menor(linksDe(acervoSintetico(n)).conta())).toBeGreaterThanOrEqual(3);
  });
  it('vale com a distribuição velha (matérias que entraram e saíram depois dela)', () => {
    const antes = linksDe(acervoSintetico(300)).d;
    const depois = linksDe(acervoSintetico(340).filter((_, i) => i % 9 !== 0));
    expect(menor(depois.conta(antes))).toBeGreaterThanOrEqual(3);
  });
  it('todas na mesma data continuam em ordem única', () => {
    const { acervo, conta } = linksDe(Array.from({ length: 30 }, (_, i) => ref(`x-${i}`, 'pontos', 0)));
    expect(new Set([...acervo].reverse().sort(ordemDasMaterias).map((x) => x.slug))).toEqual(new Set(acervo.map((x) => x.slug)));
    expect(menor(conta())).toBeGreaterThanOrEqual(3);
  });

  it('eventos: 2 ou mais entre os 83 da agenda; cancelado não recebe link; encerrado aponta para os que vêm', () => {
    const ev = (i: number, extra: Partial<EventItem> = {}): EventItem => ({ slug: `ev-${i}`, title: `Evento ${i}`, startsAt: `2027-${String(1 + (i % 11)).padStart(2, '0')}-10`, status: 'validado', ...extra }) as EventItem;
    const agenda = Array.from({ length: 83 }, (_, i) => ev(i));
    const cancelado = ev(900, { status: 'cancelado' });
    expect(menor(recebidos(agenda, (e) => outrosEventos(e, [...agenda, cancelado])))).toBeGreaterThanOrEqual(2);
    const passado = outrosEventos(ev(901, { startsAt: '2026-01-10' }), agenda);
    expect(passado.map((e) => e.startsAt)).toEqual(['2027-01-10', '2027-01-10', '2027-01-10']);
    expect(outrosEventos(agenda[0]!, [agenda[0]!])).toEqual([]);
  });

  it('campanhas: 3 ou mais nas do índice, com as repetidas em noindex, e nenhum link para as repetidas', () => {
    const agora = '2026-12-20T12:00:00Z';
    const ids = Array.from({ length: 15 }, (_, i) => `prog${i}`);
    const base = Array.from({ length: 870 }, (_, i): CampanhaBase => {
      const k = i % 85; // 85 combinações, cada uma repetida umas dez vezes
      const origem = ids[k % 5]!; const destino = ids[5 + (k % 10)]!; const tipo = k < 40 ? 'transfer_bonus' : 'points_purchase';
      const inicio = new Date(Date.parse(agora) - (i + 1) * 30 * HORA).toISOString();
      return {
        id: `c${i}`, chave: `${tipo}|${origem}|${destino}|${k}`, tipo, origem, destino, bonus: 50, todosOsParceiros: false, relampago: false, inicio,
        fim: i < 12 ? '2026-12-30T12:00:00Z' : new Date(Date.parse(inicio) + 24 * HORA).toISOString(), encerradaNaFonte: false, confirmadaPeloPrograma: true, rotulo: '',
        link: 'https://exemplo.example', vistaEm: inicio, curadoria: { slug: `camp-${i}`, estado: 'verificada', verificadaEm: null, condicoes: null, comoParticipar: null, segmentos: [], patrocinio: 'nao', patrocinador: null },
      };
    });
    const todas = base.map((c) => paraPublica(c, agora, (id) => ({ nome: id, slug: null })));
    const historico = (c: CampanhaPublica) => todas.filter((x) => x.chave === c.chave && x.slug !== c.slug);
    const indice = campanhasNoIndice(todas, true);
    expect(indice).toHaveLength(85);
    const dentro = new Set(indice.map((c) => c.slug));
    const conta = recebidos(indice, (c) => outrasCampanhas(c, todas, new Set(historico(c).map((h) => h.slug)), true));
    expect(menor(conta)).toBeGreaterThanOrEqual(3);
    // página de campanha repetida (noindex): os links dela também só levam ao índice
    for (const c of todas.filter((x) => !dentro.has(x.slug)).slice(0, 40)) for (const l of outrasCampanhas(c, todas, new Set(), true)) expect(dentro.has(l.slug)).toBe(true);
    // sem agrupar, todas estão no índice e todas recebem
    expect(menor(recebidos(todas, (c) => outrasCampanhas(c, todas, new Set(), false)))).toBeGreaterThanOrEqual(3);
  });

  it('campanha do anel que já está no histórico não se repete no bloco', () => {
    const c = (slug: string, inicio: string) => ({ slug, chave: 'k', inicio, status: 'ativa', fim: null, titulo: slug, origem: null, destino: { id: 'p', nome: 'P', slug: null } }) as CampanhaPublica;
    const l = [c('a', '2026-01-03'), c('b', '2026-01-02'), c('d', '2026-01-01')];
    expect(outrasCampanhas(l[0]!, l, new Set(['b']), true).map((x) => x.slug)).toEqual(['d']);
    expect(outrasCampanhas(l[0]!, l, new Set(['b', 'd']), true)).toEqual([]);
  });

  it('programas: 3 ou mais; parceiro com link na página não se repete', () => {
    const tipos = ['aereo', 'banco', 'hotel', 'varejo'] as const;
    const todos = Array.from({ length: 37 }, (_, i) => ({ slug: `p-${i}`, nome: `Programa ${i}`, tipo: tipos[i % 13 === 0 ? 3 : i % 3]! as never }));
    expect(menor(recebidos(todos, (p) => outrosProgramas(p, todos)))).toBeGreaterThanOrEqual(3);
    const [um] = outrosProgramas(todos[0]!, todos);
    expect(outrosProgramas(todos[0]!, todos, new Set([um!.slug])).map((p) => p.slug)).not.toContain(um!.slug);
  });
});

it('nome do evento: só o que identifica o evento', () => {
  expect(['Fitur 2027', 'ITB Berlin 2027', 'BTL 2027', "NRF 2027: Retail's Big Show", 'Move 2027', 'STM - Saudi Travel Market 2027'].map(nomeDoEvento)).toEqual(['Fitur', 'ITB Berlin', 'BTL', 'NRF', null, null]);
});

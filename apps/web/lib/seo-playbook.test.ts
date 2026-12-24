import { describe, expect, it } from 'vitest';
import { idCurtoDoSlug, slugEvento } from './agenda-slug';
import { campanhasNoIndice, nomesDoPar, parIndexavel, textosDoPar, tituloCampanha, tituloDeBuscaDoPar, tituloDoPar, tituloSeo } from '../app/(portal)/_lib/seo-textos';
import { MAX_LINKS_AUTOMATICOS, regrasDeLink, regrasDoMercado } from '../app/(portal)/_lib/links-materia';
import { falaDeTransferencia, lugarDepoisDoParagrafo, paresDaMateria, vizinhosDoPar } from '../app/(portal)/_lib/pares-ligados';
import type { ParPublico } from '../app/api/_lib/campanhas-publicas';
import { linkTerms } from '../app/(portal)/_lib/site-config';
import { eventoLd } from '../app/(portal)/_lib/evento-ld';
import { robotsDoFiltro } from '../app/(portal)/_lib/lista-vazia';
import { resumoEvento, tituloEvento } from '../app/(portal)/_lib/events';
import { identidadeDoPar } from '../app/api/_lib/campanhas-publicas';
import type { ParDetalhe } from '../app/(portal)/_lib/campanhas';
import type { EventItem } from '../app/(portal)/_lib/types';

const camp = (vistaEm: string, bonus: number | null, extra: object = {}) => ({ vistaEm, bonus, ate: null, situacao: 'encerrada' as const, nota: null, todosOsParceiros: false, relampago: false, confirmadaPeloPrograma: false, link: 'https://x.test', ...extra });
const resumo = { campanhas12m: 5, media12m: 77.5, maximo12m: 100, minimo12m: 60, intervaloDias: 14, diasDesdeUltima: 1, proximoBonus30d: null, veredito: { estado: 'x', frase: 'x', selo: 'x' }, vigenteAte: null };
const par = (o: Partial<ParDetalhe> = {}): ParDetalhe => ({ chave: 'transfer_bonus|livelo|smiles', slug: 'livelo-smiles', rotulo: 'Transferência: Livelo → Smiles', campanhas: [camp('2026-12-01T12:00:00Z', 80)], resumo, proprias: 5, ...o });

describe('nome do par vem da chave', () => {
  it('origem conhecida nunca vira "todos os parceiros"', () => {
    expect(identidadeDoPar('transfer_bonus|livelo|smiles')).toEqual({ origem: { id: 'livelo', nome: 'Livelo' }, destino: { id: 'smiles', nome: 'Smiles' }, rotulo: 'Transferência: Livelo → Smiles' });
    expect(identidadeDoPar('transfer_bonus|*|smiles')).toMatchObject({ origem: null, rotulo: 'Transferência: todos os parceiros → Smiles' });
  });
  it('mesmo com rótulo errado da foto, a página usa a origem da chave', () => {
    expect(nomesDoPar({ chave: 'transfer_bonus|itau|azul', rotulo: 'Transferência: todos os parceiros → Azul Fidelidade' })).toEqual({ origem: 'Itaú', destino: 'Azul' });
  });
});

describe('textos do par', () => {
  it('título com os termos da busca, por par', () => {
    expect(tituloDoPar({ origem: 'Livelo', destino: 'Smiles' })).toBe('Transferir pontos Livelo para Smiles: bônus e histórico');
    expect(tituloDoPar({ origem: null, destino: 'Smiles' })).toBe('Bônus de transferência para Smiles: todos os parceiros');
  });
  it('com campanha no ar: bônus e prazo; a anterior é a última encerrada', () => {
    const d = par({ campanhas: [camp('2026-12-20T12:00:00Z', 90, { situacao: 'vigente', ate: '2026-12-23T12:00:00Z' }), camp('2026-12-01T12:00:00Z', 80)] });
    const t = textosDoPar(d, nomesDoPar(d));
    expect(t.abertura).toContain('Há transferência bonificada de Livelo para Smiles no ar: bônus de até 90%, válido até 23/12/2026.');
    expect(t.perguntas[0]!.r).toContain('A campanha anterior foi registrada em 01/12/2026, com até 80%.');
  });
  it('sem dado, a frase some: nada de null, NaN ou travessão', () => {
    const d = par({ resumo: null, campanhas: [camp('2026-12-01T12:00:00Z', null)] });
    const t = textosDoPar(d, nomesDoPar(d));
    expect(t.perguntas).toHaveLength(1);
    expect(JSON.stringify(t)).not.toMatch(/null|NaN|undefined|—/);
  });
  it('uma campanha só e começo hoje: frase no singular', () => {
    const d = par({ resumo: { ...resumo, campanhas12m: 1, diasDesdeUltima: 0 } });
    const t = JSON.stringify(textosDoPar(d, nomesDoPar(d)));
    expect(t).toContain('Em 12 meses foi registrada 1 campanha, com bônus de até 100%.');
    expect(t).toContain('A mais recente começou hoje.');
  });
  it('índice: 3+ campanhas próprias, "todos os parceiros" ou resposta antiga', () => {
    expect(parIndexavel(par({ proprias: 2 }))).toBe(false);
    expect(parIndexavel(par({ proprias: 3 }))).toBe(true);
    expect(parIndexavel(par({ chave: 'transfer_bonus|*|smiles', proprias: 0 }))).toBe(true);
    expect(parIndexavel(par({ proprias: undefined }))).toBe(true);
    expect(parIndexavel(par({ slug: null, chave: 'points_purchase|*|smiles' }))).toBe(false);
  });
});

describe('títulos', () => {
  it('nome do site só quando cabe em 65 caracteres', () => {
    expect(tituloSeo('Agenda')).toEqual({ absolute: 'Agenda | Loyalty News' });
    const longo = 'x'.repeat(60);
    expect(tituloSeo(longo)).toEqual({ absolute: longo });
  });
  it('campanha leva mês e ano no fuso de São Paulo', () => {
    expect(tituloCampanha({ titulo: 'Compra de pontos Livelo', inicio: '2026-12-01T01:00:00Z' })).toBe('Compra de pontos Livelo (novembro de 2026)');
  });
});

describe('campanhas no índice', () => {
  const c = (slug: string, inicio: string, status: 'ativa' | 'encerrada', chave = 'k') => ({ slug, inicio, status, chave });
  const l = [c('a', '2026-01-01', 'encerrada'), c('b', '2026-03-01', 'encerrada'), c('d', '2026-02-01', 'ativa'), c('e', '2025-01-01', 'encerrada', 'outra')];
  it('padrão: todas continuam (regra do LN 2027)', () => expect(campanhasNoIndice(l, false)).toHaveLength(4));
  it('agrupado: ativas e a mais recente de cada combinação', () => expect(campanhasNoIndice(l, true).map((x) => x.slug)).toEqual(['b', 'd', 'e']));
});

describe('links internos da matéria', () => {
  const progs = [{ slug: 'smiles', nome: 'Smiles' }, { slug: 'esfera', nome: 'Esfera' }, { slug: 'km-de-vantagens', nome: 'KMV (Km de Vantagens)' }];
  it('primeira menção com maiúscula; palavra comum não vira link', () => {
    const r = regrasDeLink(['Na esfera federal, a Smiles mudou.', 'O Km de Vantagens e a Smiles.'], progs, []);
    expect(r.map((x) => x.href)).toEqual(['/programas/smiles', '/programas/km-de-vantagens']);
    const usados = new Set<string>();
    expect(linkTerms('Na esfera federal, a Smiles mudou.', r, usados)).toEqual(['Na esfera federal, a ', { text: 'Smiles', href: '/programas/smiles' }, ' mudou.']);
    expect(linkTerms('De novo a Smiles.', r, usados)).toEqual(['De novo a Smiles.']);
  });
  it('regra do Studio vence no termo e no destino; há limite de links automáticos', () => {
    expect(regrasDeLink(['Smiles'], progs, [{ term: 'smiles', href: '/x' }])).toEqual([{ term: 'smiles', href: '/x' }]);
    expect(regrasDeLink(['Smiles'], progs, [{ term: 'milhas', href: '/programas/smiles' }])).toHaveLength(1);
    // termo curto do Studio ganha do automático mais longo
    const latam = regrasDeLink(['O LATAM Pass mudou.'], [{ slug: 'latam-pass', nome: 'LATAM Pass' }], [{ term: 'LATAM', href: '/x' }]);
    expect(linkTerms('O LATAM Pass mudou.', latam, new Set())).toContainEqual({ text: 'LATAM', href: '/x' });
    const muitos = Array.from({ length: 9 }, (_, i) => ({ slug: `p${i}`, nome: `Prog${i}` }));
    expect(regrasDeLink([muitos.map((m) => m.nome).join(' ')], muitos, [])).toHaveLength(MAX_LINKS_AUTOMATICOS);
  });
});

describe('agenda: endereço legível', () => {
  const id = '50fb1c3b-1862-4c95-87fc-8f1fee9f5a7f';
  it('nome, ano sem repetir e código curto; ida e volta', () => {
    const s = slugEvento({ id, titulo: "NRF 2027: Retail's Big Show", inicio: '2027-01-10' });
    expect(s).toBe('nrf-retail-s-big-show-2027-50fb1c3b');
    expect(idCurtoDoSlug(s)).toBe('50fb1c3b');
    expect(idCurtoDoSlug(id)).toBeNull();
    expect(slugEvento({ id, titulo: '!!!', inicio: '2027-01-10' })).toBe('evento-2027-50fb1c3b');
    expect(slugEvento({ id: 'ev-1', titulo: 'X', inicio: '2027-01-10' })).toBe('ev-1');
  });
  it('título e frase só com o publicado', () => {
    const ev = { slug: 's', title: 'WTM', startsAt: '2020-04-01', dateOnly: true, city: 'São Paulo', place: 'Expo Center, São Paulo', status: 'validado' } as EventItem;
    expect(tituloEvento(ev)).toBe('WTM 2020 em São Paulo: data e local');
    expect(resumoEvento(ev)).toMatch(/^WTM aconteceu em .*2020, em Expo Center, São Paulo\.$/);
  });
  it('dados estruturados: descrição, imagem absoluta e endereço do que foi publicado; nada inventado', () => {
    const base = { slug: 'wtm-2027', title: 'WTM', startsAt: '2027-04-01', dateOnly: true, status: 'validado' } as EventItem;
    const ld = eventoLd({ ...base, city: 'São Paulo', country: 'Brasil', place: 'Expo Center, São Paulo, SP' });
    expect(ld).toMatchObject({
      description: expect.stringMatching(/^WTM .*São Paulo/),
      image: [expect.stringMatching(/^https?:\/\/[^/]+\/og\/evento\/wtm-2027\?v=/)],
      location: { '@type': 'Place', name: 'Expo Center, São Paulo, SP', address: { '@type': 'PostalAddress', addressLocality: 'São Paulo', addressCountry: 'Brasil' } },
    });
    for (const k of ['organizer', 'offers', 'performer', 'eventAttendanceMode']) expect(ld).not.toHaveProperty(k);
    expect(eventoLd({ ...base, place: 'A bordo' }).location).toEqual({ '@type': 'Place', name: 'A bordo', address: 'A bordo' });
    expect(eventoLd(base)).not.toHaveProperty('location');
    expect(eventoLd({ ...base, onlineDeclared: true, place: 'Online', officialUrl: 'https://e.test' }).location).toEqual({ '@type': 'VirtualLocation', url: 'https://e.test' });
  });
});

it('filtro na URL fica fora do índice; sem filtro herda', () => {
  expect(robotsDoFiltro([undefined, '', []])).toEqual({});
  expect(robotsDoFiltro([undefined, 'x'])).toEqual({ robots: { index: false, follow: true } });
});

describe('transferência bonificada: título, perguntas e ligações', () => {
  const p = (o: string | null, d: string, campanhas12m = 5, proprias = 5): ParPublico => ({
    ...identidadeDoPar(`transfer_bonus|${o ?? '*'}|${d}`), slug: `${o ?? 'todos'}-${d}`, chave: `transfer_bonus|${o ?? '*'}|${d}`, tipo: 'transfer_bonus', campanhas12m, proprias,
    veredito: { estado: 'media', frase: '', selo: '' }, minimoBonus12m: null, intervaloDias: null, diasDesdeUltima: null, mediaBonus12m: 70, maiorBonus12m: null, ultima: null, vigente: null, vigenteAte: null, proximoBonus30d: null,
  });
  const pares = [p(null, 'smiles', 20), p('livelo', 'smiles', 26), p('esfera', 'smiles', 24), p('itau', 'azul', 9), p('inter', 'azul', 8), p('nubank', 'smiles', 3, 1)];

  it('o título traz o termo da busca e cabe em 65 letras', () => {
    expect(tituloDeBuscaDoPar({ origem: 'Livelo', destino: 'Smiles' })).toBe('Transferência bonificada Livelo para Smiles: bônus hoje');
    for (const n of [{ origem: 'Banco do Brasil', destino: 'LATAM Pass' }, { origem: null, destino: 'LATAM Pass' }]) expect(tituloDeBuscaDoPar(n).length).toBeLessThanOrEqual(65);
  });
  it('"vale a pena" só com campanha no ar e histórico para comparar', () => {
    const noAr = par({ campanhas: [camp('2026-12-20T12:00:00Z', 90, { situacao: 'vigente' })], resumo: { ...resumo, veredito: { estado: 'bom', frase: 'Bom momento.', selo: '' } } });
    const perguntas = (d: ParDetalhe) => textosDoPar(d, nomesDoPar(d)).perguntas.map((x) => x.p);
    expect(perguntas(noAr)).toContain('Vale a pena transferir de Livelo para Smiles agora?');
    expect(perguntas(par()).join()).not.toContain('Vale a pena');
    expect(perguntas({ ...noAr, resumo: { ...noAr.resumo!, veredito: { estado: 'aprendendo', frase: 'x', selo: '' } } }).join()).not.toContain('Vale a pena');
  });
  it('a matéria leva aos pares que cita; sem origem, a "todos os parceiros"; fora do índice, nada', () => {
    const slugs = (titulo: string, resumo: string) => paresDaMateria({ titulo, resumo }, pares).map((x) => x.slug);
    expect(slugs('Smiles dá bônus', 'Vale para Livelo, Esfera e Nubank.')).toEqual(['livelo-smiles', 'esfera-smiles']);
    expect(slugs('Smiles dá bônus', 'Vale na esfera de todos os bancos.')).toEqual(['todos-smiles']);
    expect(slugs('Azul abre rota', 'O Itaú patrocina.')).toEqual([]);
    expect(slugs('Azul Fidelidade bonifica pontos do Itaú', 'A Inter de Milão não conta.')).toEqual(['itau-azul']);
  });
  it('só fala de transferência quando as duas ideias estão na mesma frase', () => {
    expect(falaDeTransferencia(['O bônus chega a 80% para quem transfere pontos.'])).toBe(true);
    expect(falaDeTransferencia(['O clube dá bônus. O transfer do aeroporto é pago.'])).toBe(false);
    expect(falaDeTransferencia(['O bônus não inclui transfer para o aeroporto.'])).toBe(false);
  });
  it('o quadro entra depois do 2º parágrafo', () => {
    const b = (type: string) => ({ type });
    expect(lugarDepoisDoParagrafo([b('paragraph'), b('heading'), b('paragraph'), b('paragraph')], 2)).toBe(2);
    expect(lugarDepoisDoParagrafo([b('paragraph')], 2)).toBe(0);
    expect(lugarDepoisDoParagrafo([b('quote')], 2)).toBe(-1);
  });
  it('a página do par aponta para outras origens do mesmo destino e para os dois programas', () => {
    const v = vizinhosDoPar({ chave: 'transfer_bonus|livelo|smiles', slug: 'livelo-smiles' }, pares);
    expect(v.pares.map((x) => x.slug)).toEqual(['todos-smiles', 'esfera-smiles']);
    expect(v.programas.map((x) => x.id)).toEqual(['livelo', 'smiles']);
    expect(vizinhosDoPar({ chave: 'x', slug: null }, pares)).toEqual({ pares: [], programas: [] });
  });
  it('termos do Market Data viram link uma vez por destino; a regra do Studio vence', () => {
    const t = ['A transferência bonificada voltou. O bônus de transferência é de 80%.', 'O milheiro sai a R$ 16.'];
    expect(regrasDoMercado(t, [])).toEqual([{ term: 'transferência bonificada', href: '/indicadores/transferencias' }, { term: 'milheiro', href: '/indicadores/milheiro' }]);
    expect(regrasDoMercado(t, [{ term: 'milheiro', href: '/x' }, { term: 'y', href: '/indicadores/transferencias' }])).toEqual([]);
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { mapArticle } from '../../(portal)/_lib/api-source';
import { ListaFontes } from '../../(portal)/_components/ListaFontes';
import { call, makeApp } from '../_lib/testkit';
import * as pubOne from '../publico/materias/[slug]/route';
import * as pubList from '../publico/materias/route';

// Parecer 88, item c: a página pública da matéria mostra o crédito que a fonte exige (não o nome do site), a autoria quando houver e a
// data de acesso. Percurso real: banco de teste → GET /api/publico/materias/{slug} → portal → HTML da lista.
let app: Awaited<ReturnType<typeof makeApp>>;

// Nomes de cadastro como os do registro da Fábrica e os do pacote de matérias do Studio; matérias e endereços de teste (MOCK).
const FONTES = [
  { id: 'camara-noticias', nome: 'Camara dos Deputados - Camara Noticias', url: 'https://www.camara.leg.br/noticias/1-mock' },
  { id: 'agencia-camara-camara-dos-deputados-noticias', nome: 'Agência Câmara (Câmara dos Deputados) — notícias', url: 'https://www.camara.leg.br/noticias/2-mock' },
  { id: 'presidencia-da-republica-planalto', nome: 'Presidência da República — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/mock-a.htm' },
  { id: 'presidencia-da-republica-planalto-decreto-revogado', nome: 'Presidência da República — Planalto (decreto revogado)', url: 'https://www.planalto.gov.br/ccivil_03/mock-b.htm' },
  { id: 'bcb', nome: 'Banco Central do Brasil', url: 'https://www.bcb.gov.br/detalhenoticia/1/noticia' },
  { id: 'banco-central-do-brasil-normativos', nome: 'Banco Central do Brasil — normativos', url: 'https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Mock&numero=1' },
  { id: 'bc-rapida', nome: 'BC (cadastro rápido)', url: 'https://www.bcb.gov.br/noticia-mock' },
] as const;

const linha = (nome: string, url: string) => `- ${nome}: ${url} (acessado em 2026-11-28)`;
const corpo = [
  'Texto próprio da redação (MOCK).',
  '',
  'Fontes:',
  linha('Camara dos Deputados - Camara Noticias, reportagem de Pessoa Fictícia', FONTES[0].url),
  // Texto livre no lugar do nome (parecer 104): não pode aparecer.
  linha(`${FONTES[1].nome}, reportagem de Ana Lima. O diretor Fulano desviou dinheiro dos clientes`, FONTES[1].url),
  ...FONTES.slice(2).map((f) => linha(f.nome, f.url)),
].join('\n');

beforeAll(async () => {
  app = await makeApp();
  await app.db.insert(schema.sources).values(FONTES.map((f) => ({ id: f.id, nome: f.nome, url: new URL(f.url).origin, tipo: 'site' })));
  await app.db.insert(schema.evidences).values(
    FONTES.map((f, i) => ({ id: `ev-${i}`, sourceId: f.id, url: f.url, capturadoEm: new Date('2026-11-28T13:45:00Z'), sha256: 'c'.repeat(64) })),
  );
  await app.db.insert(schema.articles).values({
    id: 'atrib', slug: 'atrib', titulo: 'Matéria de teste (MOCK)', resumo: 'Resumo (MOCK)', corpo, editoria: 'pontos', tipoConteudo: 'noticia',
    status: 'publicado', publicadoEm: new Date('2026-11-28T14:00:00Z'), classeDeDado: 'public',
  } as any);
  await app.db.insert(schema.articleSources).values(FONTES.map((_, i) => ({ articleId: 'atrib', evidenceId: `ev-${i}` })));
}, 120_000);
afterAll(async () => {
  await app.close();
});

const publica = async () => (await call(pubOne.GET, 'GET', { path: '/api/publico/materias/atrib', params: { slug: 'atrib' } })).body.data;

describe('crédito das fontes na matéria pública', () => {
  it('a API envia como nome o crédito do cadastro ou a assinatura exigida; a autoria sai no portal só quando a matéria a traz', async () => {
    const materia = await publica();
    const fontes = materia.fontes as { nome: string; url: string }[];
    const autores = new Map(mapArticle(materia).sources.map((s) => [s.url, s.author]));
    expect(fontes.map((f) => [f.nome, autores.get(new URL(f.url).href) ?? null])).toEqual([
      ['Agência Câmara (Câmara dos Deputados)', 'Pessoa Fictícia'],
      ['Agência Câmara (Câmara dos Deputados) — notícias', null],
      ['Presidência da República — Planalto', null],
      ['Presidência da República — Planalto (decreto revogado)', null],
      ['Banco Central do Brasil', null],
      ['Banco Central do Brasil — normativos', null],
      ['Banco Central do Brasil', null], // cadastro sem a assinatura exigida: vale a assinatura
    ]);
    // Só os três campos públicos: nada interno e nenhum texto da fonte.
    for (const f of fontes) expect(Object.keys(f).sort()).toEqual(['capturadoEm', 'nome', 'url']);
  });

  it('o cartão da listagem pública leva o mesmo nome de crédito da matéria', async () => {
    const lista = await call(pubList.GET, 'GET', { path: '/api/publico/materias' });
    const cartao = lista.body.data.find((m: any) => m.slug === 'atrib');
    expect(cartao.fontes.map((f: any) => f.nome)).toEqual((await publica()).fontes.map((f: any) => f.nome));
    expect(cartao.fontes.at(-1).nome).toBe('Banco Central do Brasil'); // cadastro "BC (cadastro rápido)"
  });

  it('a página mostra crédito, autoria, data de acesso e link; o nome do site não é o rótulo', async () => {
    const artigo = mapArticle(await publica());
    const html = renderToStaticMarkup(createElement(ListaFontes, { fontes: artigo.sources }));
    // Cada linha do item (nome, endereço, acesso, autoria) separada por " | ".
    const itens = [...html.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]!.replace(/<\/(a|span)>(?=<)/g, ' | ').replace(/<[^>]+>/g, ''));
    expect(itens).toHaveLength(FONTES.length);
    expect(itens[0]).toBe('Agência Câmara (Câmara dos Deputados) | camara.leg.br · 1-mock | Acessado em 28 de novembro de 2026 | Autoria: Pessoa Fictícia');
    expect(itens[1]).toBe('Agência Câmara (Câmara dos Deputados) — notícias | camara.leg.br · 2-mock | Acessado em 28 de novembro de 2026');
    expect(html).not.toMatch(/desviou|Ana Lima/);
    expect(itens[2]).toBe('Presidência da República — Planalto | planalto.gov.br · mock-a.htm | Acessado em 28 de novembro de 2026');
    expect(itens[4]).toBe('Banco Central do Brasil | bcb.gov.br · noticia | Acessado em 28 de novembro de 2026');
    expect(html).toContain(`<a href="${FONTES[0].url}" rel="noopener noreferrer" target="_blank">Agência Câmara (Câmara dos Deputados)</a>`);
    expect(html).not.toMatch(/>(www\.)?(camara\.leg\.br|planalto\.gov\.br|bcb\.gov\.br)</);
    // O bloco do corpo continua fora do texto corrido (não aparece em dobro).
    expect(JSON.stringify(artigo.body)).not.toContain('Fontes:');
  });
});

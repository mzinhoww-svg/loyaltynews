// Achado F1 da classificação: a rota pública da matéria não pode devolver metadados internos da fonte
// (`sourceId` e `sha256`). Só `nome`, `url` e `capturadoEm` são públicos.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp } from '../../_lib/testkit';
import { fontesPublicas } from '../../_lib/articles';
import * as materia from './[slug]/route';

let app: Awaited<ReturnType<typeof makeApp>>;

beforeAll(async () => {
  app = await makeApp();
  await app.db.insert(schema.sources).values({ id: 'fonte-interna', nome: 'Fonte', url: 'https://www.fonte.example', tipo: 'oficial' } as never);
  await app.db.insert(schema.evidences).values({
    id: 'ev-fontes-1',
    sourceId: 'fonte-interna',
    url: 'https://www.fonte.example/a',
    capturadoEm: new Date('2026-11-19T10:00:00Z'),
    sha256: 'a'.repeat(64),
  } as never);
  await app.db.insert(schema.articles).values({
    id: 'art-fontes-1',
    slug: 'fonte-publica',
    titulo: 'Matéria com fonte',
    resumo: 'Resumo',
    corpo: 'Corpo',
    editoria: 'pontos',
    tipoConteudo: 'noticia',
    status: 'publicado',
    publicadoEm: new Date('2026-11-20T10:00:00Z'),
    classeDeDado: 'public',
  } as never);
  await app.db.insert(schema.articleSources).values({ articleId: 'art-fontes-1', evidenceId: 'ev-fontes-1' } as never);
}, 180_000);
afterAll(async () => {
  await app?.close();
});

const CHAVES = ['capturadoEm', 'nome', 'url'];
const extras = (f: object) => Object.keys(f).filter((k) => !CHAVES.includes(k));

describe('fontes da matéria pública', () => {
  it('a resposta real traz em fontes[] apenas nome, url e capturadoEm', async () => {
    const r = await call(materia.GET, 'GET', { path: '/api/publico/materias/fonte-publica', params: { slug: 'fonte-publica' } });
    expect(r.status).toBe(200);
    const fontes = (r.body as { data: { fontes: Record<string, unknown>[] } }).data.fontes;
    expect(fontes).toHaveLength(1);
    expect(Object.keys(fontes[0]!).sort()).toEqual(CHAVES);
    expect(extras(fontes[0]!)).toEqual([]);
    const texto = JSON.stringify(r.body);
    expect(texto).not.toContain('sourceId');
    expect(texto).not.toContain('sha256');
    expect(texto).not.toContain('fonte-interna');
    expect(texto).not.toContain('a'.repeat(64));
  });

  it('controle negativo: a projeção remove campos internos e o verificador os acusaria', () => {
    // Entrada com metadados internos: a projeção devolve só os três campos públicos.
    const projetado = fontesPublicas([{ nome: 'Fonte', url: 'https://f.example/a', capturadoEm: new Date('2026-11-19T10:00:00Z'), sourceId: 's', sha256: 'h' }]);
    expect(Object.keys(projetado[0]!).sort()).toEqual(CHAVES);
    expect(extras(projetado[0]!)).toEqual([]);
    // O mesmo verificador acusa o objeto CRU: é ele que falha se a rota voltar a expor os internos.
    expect(extras({ nome: 'F', url: 'https://f.example/a', capturadoEm: 'x', sourceId: 's' })).toEqual(['sourceId']);
    expect(extras({ nome: 'F', url: 'https://f.example/a', capturadoEm: 'x', sha256: 'h' })).toEqual(['sha256']);
  });
});

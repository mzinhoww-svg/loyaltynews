/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { bodyToBlocks, mainBody, mapArticle } from '../../(portal)/_lib/api-source';
import { corpoAtualizacao, corpoCriacao, lerCampos } from '../../../lib/studio/cms/materia-form';
import { DraftIn } from '../_lib/editorial/correcao-schema';
import { call, makeApp, seedEvidence } from '../_lib/testkit';
import * as materias from './route';
import * as materia from './[id]/route';
import * as pubOne from '../publico/materias/[slug]/route';

// Matéria 08 no ar (28/11): o formulário do Studio envia CRLF, o portal só separava blocos por "\n\n" e o texto saiu num bloco
// único, com "###" visíveis. Corrigido na leitura (matéria já gravada) e na gravação (só LF).
const LINHAS = ['Abertura da matéria (MOCK).', '', '### Primeiro subtítulo', '', 'Primeiro parágrafo.', 'Mesma ideia, outra linha.', '', '### Segundo subtítulo', '', '> Citação de teste.'];
const LF = LINHAS.join('\n');
const CRLF = LINHAS.join('\r\n');
const CR = LINHAS.join('\r');
const BLOCOS = [
  { type: 'paragraph', text: 'Abertura da matéria (MOCK).' },
  { type: 'heading', text: 'Primeiro subtítulo' },
  { type: 'paragraph', text: 'Primeiro parágrafo.\nMesma ideia, outra linha.' },
  { type: 'heading', text: 'Segundo subtítulo' },
  { type: 'quote', text: 'Citação de teste.' },
];

describe('portal: corpo já gravado com CRLF ou CR', () => {
  it.each([['LF', LF], ['CRLF', CRLF], ['CR', CR]])('%s: subtítulos, parágrafos e citação separados, sem "###"', (_nome, corpo) => {
    expect(bodyToBlocks(corpo)).toEqual(BLOCOS);
  });

  it('os blocos "Avisos:" e "Fontes:" continuam fora do texto corrido', () => {
    for (const fim of ['\r\n', '\r']) {
      const avisos = ['Texto.', '', 'Avisos:', '- Errata (MOCK).', '', 'Fontes:', '- Fonte: https://example.org/a (acessado em 2026-11-28)'].join(fim);
      const fontes = ['Texto.', '', 'Fontes:', '- Fonte: https://example.org/a (acessado em 2026-11-28)'].join(fim);
      expect(mainBody(avisos)).toBe('Texto.');
      expect(mainBody(fontes)).toBe('Texto.');
    }
  });
});

describe('gravação pelo servidor: só LF', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;
  let editor: Awaited<ReturnType<typeof app.actor>>;
  let ev: string[];
  beforeAll(async () => {
    app = await makeApp({ publicacaoPortal: true });
    editor = await app.actor('editor');
    ev = await seedEvidence(app.db, 1);
  }, 120_000);
  afterAll(async () => {
    await app.close();
  });
  const linha = async (id: string) => (await app.db.select().from(schema.articles).where(eq(schema.articles.id, id)))[0]!;
  const formulario = (corpo: string, titulo: string) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ titulo, subtitulo: 'Linha um\r\nlinha dois', resumo: 'Resumo um\rresumo dois', editoria: 'pontos', tipoConteudo: 'analise', corpo })) fd.set(k, v);
    fd.append('evidenceIds', ev[0]!);
    return lerCampos(fd);
  };

  it('criar e editar com o corpo que o formulário do Studio monta (CRLF): banco com LF', async () => {
    const criada = await call(materias.POST, 'POST', { body: corpoCriacao(formulario(CRLF, 'Matéria CRLF')), as: editor });
    expect(criada.status, JSON.stringify(criada.body)).toBe(201);
    const id = criada.body.data.id as string;
    expect(await linha(id)).toMatchObject({ corpo: LF, subtitulo: 'Linha um\nlinha dois', resumo: 'Resumo um\nresumo dois' });

    const editada = await call(materia.PATCH, 'PATCH', { params: { id }, body: corpoAtualizacao(formulario(`${CRLF}\r\n\r\nFim.`, 'Matéria CRLF'), 1), as: editor });
    expect(editada.status, JSON.stringify(editada.body)).toBe(200);
    const salva = await linha(id);
    expect(salva.corpo).toBe(`${LF}\n\nFim.`);
    expect([salva.titulo, salva.subtitulo, salva.resumo, salva.corpo].join('')).not.toContain('\r');
  });

  it('o limite de tamanho conta depois da conversão', async () => {
    const resumo = `${'a'.repeat(149)}\r\n${'b'.repeat(150)}`; // 301 recebidos, 300 gravados
    const r = await call(materias.POST, 'POST', { body: { slug: 'limite', titulo: 'Limite', editoria: 'pontos', corpo: 'Texto.', resumo, evidenceIds: [ev[0]] }, as: editor });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect((await linha(r.body.data.id)).resumo).toHaveLength(300);
  });

  it('matéria já gravada com CRLF aparece formatada na página pública sem ser editada', async () => {
    await app.db.insert(schema.articles).values({
      id: 'antiga', slug: 'antiga-crlf', titulo: 'Antiga (MOCK)', resumo: 'Resumo', corpo: CRLF, editoria: 'pontos', tipoConteudo: 'analise',
      status: 'publicado', publicadoEm: new Date('2026-11-28T20:00:00Z'), classeDeDado: 'public',
    } as any);
    await app.db.insert(schema.articleSources).values({ articleId: 'antiga', evidenceId: ev[0]! });
    const r = await call(pubOne.GET, 'GET', { params: { slug: 'antiga-crlf' } });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(mapArticle(r.body.data).body).toEqual(BLOCOS);
    expect((await linha('antiga')).corpo).toBe(CRLF); // a leitura não altera o registro
  });

  it('correção de matéria da Fábrica: o rascunho recebido também é gravado com LF', () => {
    const campos = DraftIn.pick({ headline: true, body: true, resumo: true, subtitulo: true }).parse({ headline: 'T', body: CRLF, resumo: 'a\rb', subtitulo: 'c\r\nd' });
    expect(campos).toEqual({ headline: 'T', body: LF, resumo: 'a\nb', subtitulo: 'c\nd' });
  });
});

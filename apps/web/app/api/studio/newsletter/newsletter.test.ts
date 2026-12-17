// LN 2027, Fase 3 (LN-3.08): Studio > Newsletter. Edição nasce com blocos da base; prévia com descadastro; comercial só mexe no
// patrocínio e a redação não mexe nele; teste e agendamento ficam registrados e nada é enviado; flag lnConta desligada = 404.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import * as lista from './route';
import * as uma from './[id]/route';
import * as acao from './[id]/acao/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor, comercial: Actor, revisor: Actor;
beforeAll(async () => {
  app = await makeApp({ lnConta: true });
  [chefe, comercial, revisor] = [await app.actor('editor_chefe'), await app.actor('comercial'), await app.actor('revisor')];
});
afterAll(async () => app.close());

const P = '/api/studio/newsletter';

describe('Studio > Newsletter', () => {
  it('cria edição com blocos da base, mostra prévia com descadastro e versão texto', async () => {
    const r = await call(lista.POST, 'POST', { path: P, as: chefe, body: { newsletter: 'the_loyal' } });
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    const e = await call(uma.GET, 'GET', { path: `${P}/${id}`, as: chefe, params: { id } });
    expect(e.body.data.edicao.blocos.map((b: { tipo: string }) => b.tipo)).toEqual(['campanhas_ativas', 'agenda', 'noticias']);
    expect(e.body.data.previa.cabecalhos['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(e.body.data.previa.texto).toContain('Cancelar inscrição em um clique');
    expect((await call(lista.POST, 'POST', { path: P, as: chefe, body: { newsletter: 'the_loyal_pro' } })).status).toBe(404); // Pro desligada
    expect((await call(lista.POST, 'POST', { path: P, as: revisor, body: { newsletter: 'the_loyal' } })).status).toBe(403);
  });

  it('patrocínio só pelo comercial; o resto só pela redação', async () => {
    const id = (await call(lista.POST, 'POST', { path: P, as: chefe, body: { newsletter: 'the_loyal' } })).body.data.id;
    const base = (await call(uma.GET, 'GET', { path: `${P}/${id}`, as: chefe, params: { id } })).body.data.edicao.blocos;
    const pat = { tipo: 'patrocinio', anunciante: 'Marca X', texto: 'Oferta do mês.', href: 'https://marca.example/oferta' };
    expect((await call(uma.PATCH, 'PATCH', { path: `${P}/${id}`, as: chefe, params: { id }, body: { blocos: [...base, pat] } })).status).toBe(403);
    expect((await call(uma.PATCH, 'PATCH', { path: `${P}/${id}`, as: comercial, params: { id }, body: { blocos: [...base, pat] } })).status).toBe(200);
    expect((await call(uma.PATCH, 'PATCH', { path: `${P}/${id}`, as: comercial, params: { id }, body: { assunto: 'Outro' } })).status).toBe(403);
    const texto = { tipo: 'texto_livre', texto: 'Bom dia.' };
    expect((await call(uma.PATCH, 'PATCH', { path: `${P}/${id}`, as: chefe, params: { id }, body: { blocos: [texto, ...base, pat] } })).status).toBe(200);
    expect((await call(uma.PATCH, 'PATCH', { path: `${P}/${id}`, as: comercial, params: { id }, body: { blocos: [...base, pat] } })).status).toBe(403);
    expect((await call(uma.PATCH, 'PATCH', { path: `${P}/${id}`, as: chefe, params: { id }, body: { blocos: [{ tipo: 'patrocinio', anunciante: 'X', texto: 'y', href: 'javascript:alert(1)' }] } })).status).toBe(400);
  });

  it('teste e agendamento ficam registrados, nada é enviado; edição cancelada não muda', async () => {
    const id = (await call(lista.POST, 'POST', { path: P, as: chefe, body: { newsletter: 'the_loyal' } })).body.data.id;
    expect((await call(acao.POST, 'POST', { path: `${P}/${id}/acao`, as: chefe, params: { id }, body: { acao: 'teste' } })).body.data.envio).toBe('retido');
    expect((await call(acao.POST, 'POST', { path: `${P}/${id}/acao`, as: chefe, params: { id }, body: { acao: 'agendar', para: '2020-01-01T10:00:00Z' } })).status).toBe(400);
    expect((await call(acao.POST, 'POST', { path: `${P}/${id}/acao`, as: chefe, params: { id }, body: { acao: 'agendar', para: '2099-01-01T10:00:00Z' } })).body.data.status).toBe('agendada');
    expect((await call(acao.POST, 'POST', { path: `${P}/${id}/acao`, as: chefe, params: { id }, body: { acao: 'cancelar' } })).body.data.status).toBe('cancelada');
    expect((await call(uma.PATCH, 'PATCH', { path: `${P}/${id}`, as: chefe, params: { id }, body: { assunto: 'x' } })).status).toBe(409);
    const saida = await app.db.select().from(schema.lnEmailSaida);
    expect(saida.every((s) => s.estado === 'retido')).toBe(true);
    const painel = await call(lista.GET, 'GET', { path: P, as: chefe });
    expect(painel.body.data.funil).toHaveLength(5);
    expect(painel.body.data.retidos.teste_edicao).toBe(1);
  });

  it('flag lnConta desligada: 404', async () => {
    app.deps.flags = { ...app.deps.flags, lnConta: false };
    expect((await call(lista.GET, 'GET', { path: P, as: chefe })).status).toBe(404);
    app.deps.flags = { ...app.deps.flags, lnConta: true };
  });
});

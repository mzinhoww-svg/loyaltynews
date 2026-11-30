/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON da prova */
/**
 * Prova independente (auditoria fase 01, 29/11/2026) do item SEM EVIDENCIAS P46
 * (correcao/remocao de dado pessoal: formulario publico e fila no Studio).
 * Banco PGlite em memoria; rota publica real + fila real do Studio. Nada em producao.
 */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import { PRAZO_DIAS, protocoloDe } from '../../_lib/titular';
import * as publico from '../../publico/correcoes/route';
import * as fila from './[[...path]]/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor;
let admin: Actor;
let editor: Actor;

const enviar = (body: unknown) => call(publico.POST, 'POST', { path: '/api/publico/correcoes', body });
const lista = (as: Actor | null) => call(fila.GET as never, 'GET', { path: '/api/studio/correcoes', as, params: { path: [] } as never });
const detalhe = (id: string, as: Actor | null) => call(fila.GET as never, 'GET', { path: `/api/studio/correcoes/${id}`, as, params: { path: [id] } as never });

beforeAll(async () => {
  app = await makeApp();
  [chefe, admin, editor] = [await app.actor('editor_chefe'), await app.actor('admin'), await app.actor('editor')];
}, 120_000);
afterAll(async () => {
  await app.close();
});

describe('P46 - correcao/remocao de dado pessoal', () => {
  it('POST real -> 202 com protocolo e prazo de 15 dias; linha na fila; auditoria sem dado pessoal', async () => {
    const body = {
      nome: 'Maria Titular', contato: 'maria.titular@example.org', url: 'https://loyaltynews.example/intelligence/pessoas/maria',
      tipo: 'remocao', texto: 'Peco a remocao do meu nome e do meu cargo nesta pagina.',
    };
    const r = await enviar(body);
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ status: 'recebido', protocolo: expect.stringMatching(/^LN-[0-9A-F]{12}$/), prazoDias: PRAZO_DIAS, prazoEm: expect.any(String) });
    expect(JSON.stringify(r.body)).not.toContain('maria.titular');

    const [row] = await app.db.select().from(schema.titularPedidos).where(eq(schema.titularPedidos.contato, body.contato));
    expect(row).toMatchObject({ tipo: 'remocao', estado: 'recebido', nome: 'Maria Titular', url: body.url, alvoTipo: 'pessoa', alvoId: 'maria' });
    expect(r.body.protocolo).toBe(protocoloDe(row!.id));
    expect(new Date(r.body.prazoEm).getTime()).toBe(row!.prazoEm.getTime());
    expect(row!.prazoEm.getTime() - row!.recebidoEm.getTime()).toBe(PRAZO_DIAS * 86_400_000);
    expect(row!.recebidoEm.getTime()).toBe(app.clock.now.getTime());

    const [a] = await app.db.select().from(schema.auditLog).where(eq(schema.auditLog.resourceId, row!.id));
    expect(a).toMatchObject({ action: 'titular.pedido_recebido', resource: 'titular_pedidos', actorId: null, ip: null });
    const det = JSON.stringify(a!.detalhe);
    expect(det).toContain('remocao');
    for (const pii of [body.nome, body.contato, body.texto]) expect(det).not.toContain(pii);

    // A fila do Studio ve o mesmo protocolo e prazo; a lista nao expoe nome/contato/texto.
    const l = await lista(chefe);
    expect(l.status).toBe(200);
    const item = l.body.items.find((x: any) => x.protocolo === r.body.protocolo);
    expect(item).toMatchObject({ id: row!.id, estado: 'recebido', pedido: 'remocao', prazo_em: r.body.prazoEm, alvo: { tipo: 'pessoa', id: 'maria' } });
    expect(JSON.stringify(l.body)).not.toContain(body.contato);
    expect(JSON.stringify(l.body)).not.toContain(body.nome);

    // O detalhe (consulta auditada) traz os dados e a trilha.
    const d = await detalhe(row!.id, chefe);
    expect(d.status).toBe(200);
    expect(d.body).toMatchObject({ id: row!.id, protocolo: r.body.protocolo, prazo_em: r.body.prazoEm, contato: body.contato, nome: body.nome, texto: body.texto, url: body.url });
    expect(d.body.auditoria.map((x: any) => x.acao)).toEqual(expect.arrayContaining(['titular.pedido_recebido', 'titular.pedido_consultado']));
  }, 60_000);

  it('fila: editor 403, anonimo 401, chefe/admin 200; pedido repetido devolve o mesmo protocolo sem duplicar', async () => {
    expect((await lista(editor)).status).toBe(403);
    expect((await lista(null)).status).toBe(401);
    expect((await lista(chefe)).status).toBe(200);
    expect((await lista(admin)).status).toBe(200);

    const body = { nome: 'Joao Titular', contato: 'joao.titular@example.org', url: 'https://loyaltynews.example/intelligence/pessoas/joao', tipo: 'correcao', texto: 'O meu cargo nesta pagina esta desatualizado.' };
    const a = await enviar(body);
    const b = await enviar(body);
    expect(a.status).toBe(202);
    expect(b.status).toBe(202);
    expect(b.body.protocolo).toBe(a.body.protocolo);
    const doContato = await app.db.select().from(schema.titularPedidos).where(eq(schema.titularPedidos.contato, body.contato));
    expect(doContato).toHaveLength(1);
    expect(doContato[0]!.chaveDedupe).toBeTruthy();
  }, 60_000);
});

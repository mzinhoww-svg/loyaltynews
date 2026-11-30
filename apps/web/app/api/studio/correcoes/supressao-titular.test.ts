// G11: decidir `remover_pessoa` na fila do titular suprime a pessoa no domínio e bloqueia nova ingestão (dados fictícios; pessoas seguem
// desligadas no produto: aqui a ingestão é ligada só na configuração do teste, para provar o bloqueio).
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@ln/db';
import { addEvidence, addRole, DEFAULT_CONFIG, PersonSuppressedError, resolveOrCreatePerson, upsertOrganization } from '@ln/intelligence';
import { call, makeApp, type Actor } from '../../_lib/testkit';
import { intelDb } from '../../_lib/intelligence';
import * as publico from '../../publico/correcoes/route';
import * as fila from './[[...path]]/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor;
let seq = 0;
const ligada = { ...DEFAULT_CONFIG, personIngestion: true };
const AGORA = '2026-11-01T10:00:00Z';

beforeAll(async () => {
  app = await makeApp();
  chefe = await app.actor('editor_chefe');
}, 120_000);
afterAll(async () => app.close());
beforeEach(async () => {
  await q('TRUNCATE intelligence.person, intelligence.organization, intelligence.suppression_tombstone, intelligence.data_subject_request CASCADE');
});

const q = async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => (await intelDb(app.db).query<T>(sql, params)).rows;
const conta = async (tabela: string) => Number((await q<{ c: string }>(`SELECT count(*)::text c FROM intelligence.${tabela}`))[0]!.c);
const evidencia = (host: string) =>
  addEvidence(intelDb(app.db), { sourceUrl: `https://${host}/pagina/${++seq}`, sourceName: `Fonte fictícia ${host}`, retrievedAt: AGORA, isMock: true });

/** Tentativa de ingestão (como a coleta faria). Devolve o resultado ou lança PersonSuppressedError. */
async function ingerir(p: { nome: string; empresa: string; fonte: string; perfil?: string }) {
  const db = intelDb(app.db);
  const evidenceId = await evidencia(p.fonte);
  const organizationId = await upsertOrganization(db, { legalName: p.empresa, evidenceId, observedAt: AGORA });
  const r = await resolveOrCreatePerson(db, { fullName: p.nome, ...(p.perfil ? { publicProfileUrl: p.perfil } : {}), organizationId, evidenceId, observedAt: AGORA }, ligada);
  if (r.created) await addRole(db, { personId: r.id, organizationId, title: 'Diretora', validFrom: '2026-11-01', evidenceId, observedAt: AGORA });
  return r;
}
const FICTICIA = { nome: 'Pessoa Fictícia Alfa', empresa: 'Empresa Fictícia Um', fonte: 'um.example.invalid', perfil: 'https://perfil.example.invalid/alfa' };

async function pedido(alvo: string) {
  const contato = `g11-${++seq}@example.org`;
  const r = await call(publico.POST, 'POST', {
    path: '/api/publico/correcoes',
    body: { nome: 'Titular Fictício', contato, url: `https://ln.example/intelligence/pessoas/${alvo}`, tipo: 'remocao', texto: `Pedido fictício número ${seq} com texto suficiente.` },
  });
  expect(r.status).toBe(202);
  return (await app.db.select().from(schema.titularPedidos).where(eq(schema.titularPedidos.contato, contato)))[0]!.id;
}
const decidir = (id: string, body: unknown) =>
  call(fila.POST as never, 'POST', { path: `/api/studio/correcoes/${id}/decidir`, as: chefe, params: { path: [id, 'decidir'] } as never, body });
const estadoDe = async (id: string) => (await app.db.select().from(schema.titularPedidos).where(eq(schema.titularPedidos.id, id)))[0]!.estado;
const acoesDe = async (id: string) => (await app.db.select().from(schema.auditLog).where(eq(schema.auditLog.resourceId, id))).map((l) => l.action);
const suprimida = async (id: string) => (await q<{ s: unknown }>('SELECT suppressed_at s FROM intelligence.person WHERE id = $1', [id]))[0]!.s !== null;

describe('G11: remover_pessoa suprime no domínio', () => {
  it('marca a pessoa, grava as três marcas, encerra o pedido do domínio e registra na trilha', async () => {
    const { id: pessoa } = await ingerir(FICTICIA);
    const id = await pedido(pessoa);
    expect((await decidir(id, { acao: 'remover_pessoa', motivo: 'pedido do titular' })).status).toBe(200);
    expect(await suprimida(pessoa)).toBe(true);
    expect((await q<{ key_kind: string }>('SELECT key_kind FROM intelligence.suppression_tombstone ORDER BY key_kind')).map((r) => r.key_kind)).toEqual(['name_org', 'name_source', 'profile_url']);
    expect(await q('SELECT kind, status, person_id FROM intelligence.data_subject_request')).toEqual([{ kind: 'suppression', status: 'done', person_id: pessoa }]);
    expect(await acoesDe(id)).toContain('titular.supressao_aplicada');
    expect(JSON.stringify(await q('SELECT * FROM intelligence.suppression_tombstone'))).not.toContain('Fictícia Alfa');
  });

  it('a nova ingestão fica bloqueada por empresa, por fonte e por endereço de perfil, sem criar pessoa', async () => {
    const { id: pessoa } = await ingerir(FICTICIA);
    expect((await decidir(await pedido(pessoa), { acao: 'remover_pessoa' })).status).toBe(200);
    const antes = await conta('person');
    const tentativas = [
      { nome: FICTICIA.nome, empresa: FICTICIA.empresa, fonte: 'outra.example.invalid' },
      { nome: FICTICIA.nome, empresa: 'Empresa Fictícia Dois', fonte: FICTICIA.fonte },
      { nome: FICTICIA.nome, empresa: 'Empresa Fictícia Três', fonte: 'terceira.example.invalid', perfil: FICTICIA.perfil },
    ];
    for (const t of tentativas) await expect(ingerir(t), JSON.stringify(t)).rejects.toThrow(PersonSuppressedError);
    expect(await conta('person')).toBe(antes);
    // controle: outra pessoa continua entrando
    expect((await ingerir({ nome: 'Pessoa Fictícia Beta', empresa: FICTICIA.empresa, fonte: FICTICIA.fonte })).created).toBe(true);
  });

  it('negar, corrigir e remover_cargo não suprimem ninguém', async () => {
    const { id: pessoa } = await ingerir(FICTICIA);
    for (const body of [{ acao: 'negar', motivo: 'cargo confirmado na fonte' }, { acao: 'corrigir', campos: { cargo: 'CEO' } }, { acao: 'remover_cargo' }]) {
      const id = await pedido(pessoa);
      expect((await decidir(id, body)).status).toBe(200);
      expect((await acoesDe(id)).filter((a) => a.startsWith('titular.supressao'))).toEqual([]);
    }
    expect(await suprimida(pessoa)).toBe(false);
    expect(await conta('suppression_tombstone')).toBe(0);
  });

  it('alvo que não é uma pessoa existente: a decisão vale, nada é suprimido e a trilha avisa', async () => {
    const { id: pessoa } = await ingerir(FICTICIA);
    for (const alvo of ['p-sem-uuid', '00000000-0000-4000-8000-000000000000', `${pessoa}?cargo=c-1`]) {
      const id = await pedido(alvo);
      expect((await decidir(id, { acao: 'remover_pessoa' })).status, alvo).toBe(200);
      expect(await estadoDe(id)).toBe('removido');
      expect(await acoesDe(id)).toContain('titular.supressao_sem_alvo');
    }
    expect(await suprimida(pessoa)).toBe(false);
    expect(await conta('suppression_tombstone')).toBe(0);
  });

  it('se a supressão falha no meio, a decisão não fica registrada e nada muda; depois pode ser refeita', async () => {
    const { id: pessoa } = await ingerir(FICTICIA);
    const id = await pedido(pessoa);
    await q('ALTER TABLE intelligence.watchlist_item RENAME TO watchlist_item_fora');
    try {
      expect((await decidir(id, { acao: 'remover_pessoa' })).status).toBe(500);
      expect(await estadoDe(id)).toBe('recebido');
      expect(await suprimida(pessoa)).toBe(false);
      expect(await conta('suppression_tombstone')).toBe(0);
      expect(await conta('data_subject_request')).toBe(0);
    } finally {
      await q('ALTER TABLE intelligence.watchlist_item_fora RENAME TO watchlist_item');
    }
    expect((await decidir(id, { acao: 'remover_pessoa' })).status).toBe(200);
    expect(await suprimida(pessoa)).toBe(true);
  });
});

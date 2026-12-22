// Verificação por função da produção: acusa o que quebrou de verdade em 21/12/2026 e se cala quando está tudo certo. Dados MOCK.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vencida, verificar } from '../scripts/verificar-funcoes.mjs';

const AGORA = new Date('2026-12-21T23:00:00Z');
const bom = {
  '/api/health': { status: 'ok', version: 'a'.repeat(40) },
  '/api/status/fabrica': { estado: 'ok', motivos: [] },
  '/api/status/coleta': { estado: 'ok' },
  '/api/status/workers': { estado: 'ok' },
  '/api/status/conta': { estado: 'ok' },
  '/api/status/linkedin': { estado: 'ok' },
  '/api/publico/materias': { data: [{ publicadoEm: '2026-12-21T20:00:00Z' }] },
  '/api/publico/campanhas': { data: { pares: [{ slug: 'mock-a', vigente: { bonus: 80 }, vigenteAte: '2026-12-22T02:59:00Z' }, { slug: 'mock-b', vigente: null, vigenteAte: null }] } },
  '/api/publico/promocoes': { data: { campanhas: [{ slug: 'mock-c', status: 'encerrada', fim: '2026-01-01T00:00:00Z' }] } },
};
const site = (troca = {}) => async (u) => {
  const p = new URL(u).pathname;
  const t = p in troca ? troca[p] : bom[p] ?? '<html>';
  if (t instanceof Error) throw t;
  if (t instanceof Response) return t.clone();
  return new Response(typeof t === 'string' ? t : JSON.stringify(t));
};
const rodar = (troca, o = {}) => verificar({ url: 'https://portal.example', fetchImpl: site(troca), agora: () => AGORA, dormir: async () => {}, ...o });

test('tudo certo: nenhuma falha', async () => { assert.deepEqual((await rodar()).falhas, []); });

test('vencida: o último dia vale inteiro no fuso de São Paulo', () => {
  assert.equal(vencida('2026-12-22T02:59:00Z', AGORA), false); // 21/12 às 23:59 em SP
  assert.equal(vencida('2026-12-21T02:59:00Z', AGORA), true); // 20/12 às 23:59 em SP
  assert.equal(vencida(null, AGORA), false);
});

test('os defeitos de 21/12/2026 são acusados, cada um pela sua função', async () => {
  const r = await rodar({
    '/api/status/fabrica': Response.json({ estado: 'atrasada', motivos: ['atrasada'] }, { status: 424 }),
    '/api/status/coleta': new Response('<html>502</html>', { status: 503 }),
    '/api/status/conta': Response.json({ estado: 'fora' }, { status: 424 }),
    '/api/publico/campanhas': { data: { pares: [{ slug: 'mock-velha', vigente: { bonus: 90 }, vigenteAte: '2026-12-21T02:59:00Z' }] } },
    '/programas': new Response('', { status: 500 }),
    '/api/publico/materias': { data: [{ publicadoEm: '2026-12-19T00:00:00Z' }] },
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.falhas.map((f) => f.funcao), ['páginas abrem', 'fábrica de notícias', 'coleta das fontes', 'entrada na Conta (WhatsApp)', 'matéria nova', 'ofertas sem vencida (Market Data)']);
  assert.match(r.falhas[1].problema, /estado=atrasada/);
  assert.match(r.falhas[5].problema, /mock-velha/);
});

test('tropeço que passa na segunda leitura não vira alerta; site fora vira', async () => {
  let n = 0;
  const f = site();
  const instavel = async (u) => { if (u.endsWith('/api/health') && n++ === 0) throw new Error('rede'); return f(u); };
  assert.equal((await verificar({ url: 'https://portal.example', fetchImpl: instavel, agora: () => AGORA, dormir: async () => {} })).ok, true);
  assert.equal((await rodar({ '/api/health': new Error('rede') })).falhas[0].funcao, 'site no ar');
});

test('depois do deploy: versão no ar diferente da esperada é falha', async () => {
  assert.equal((await rodar({}, { commit: 'a'.repeat(40) })).ok, true);
  assert.match((await rodar({}, { commit: 'b'.repeat(40) })).falhas[0].problema, /esperada bbbbbbbb/);
});

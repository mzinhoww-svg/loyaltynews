// LN 2027, Fase 3: entrada da Conta LN pelo celular com código no WhatsApp (wa-gateway da Vertra). O código vai sempre ao telefone
// DIGITADO; sem opt-in o gateway devolve o link wa.me; 10 min, uso único, 5 tentativas; e-mail só para a newsletter. Banco em memória.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@ln/db';
import { call, makeApp, type Actor } from '../../../../_lib/testkit';
import { setGatewayParaTeste, type Gateway } from '../../../../_lib/whatsapp-gateway';
import { normalizarTelefone, formatarTelefone, formasNoWhatsapp } from '@/lib/ln/telefone';
import * as pedir from './route';
import * as codigo from '../codigo/route';
import * as conta from '../../route';
import * as consent from '../../consentimentos/route';

process.env.LN_CONTA_SEGREDO = 'segredo-de-teste-da-conta-ln-com-32-ou-mais';

let app: Awaited<ReturnType<typeof makeApp>>;
let agora = new Date('2026-12-17T12:00:00Z');
beforeAll(async () => { app = await makeApp({ lnConta: true }); app.deps.now = () => agora; });
afterAll(async () => app.close());
afterEach(() => setGatewayParaTeste(undefined));

const leitor = (cookie: string) => ({ cookie }) as unknown as Actor;
const cookieDe = (h: Headers) => (h.get('set-cookie') ?? '').split(';')[0]!;

function gatewayFalso(optins: Set<string>) {
  const enviados: { tel: string; texto: string }[] = [];
  const g: Gateway = {
    async enviar(tel, texto) { if (!optins.has(tel)) return 'sem_optin'; enviados.push({ tel, texto }); return 'enviado'; },
    async situacao() { return 'ok' as const; },
    async linkOptin() { return 'https://wa.me/5511900000000?text=Quero%20receber'; },
  };
  return { g, enviados };
}

describe('telefone', () => {
  it('normaliza celular brasileiro e recusa fixo ou sem DDD', () => {
    expect(normalizarTelefone('(11) 9 9999-8888')).toBe('+5511999998888');
    expect(normalizarTelefone('+55 21 98888-7777')).toBe('+5521988887777');
    expect(normalizarTelefone('011 99999 8888')).toBe('+5511999998888');
    expect(normalizarTelefone('11 3333-4444')).toBeNull();
    expect(normalizarTelefone('99999-8888')).toBeNull();
    expect(formatarTelefone('+5511999998888')).toBe('(11) 9 9999-8888');
  });
});

describe('entrar pelo WhatsApp', () => {
  it('sem gateway: código retido, conta criada só quando o código confere, sessão aberta', async () => {
    setGatewayParaTeste(null);
    const r = await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '(11) 9 9999-0001' } });
    expect(r.status).toBe(202);
    expect(r.body).toMatchObject({ status: 'recebido', telefone: '(11) 9 9999-0001' });
    expect(await app.db.select().from(schema.lnLeitores).where(eq(schema.lnLeitores.telefone, '+5511999990001'))).toHaveLength(0);
    const [saida] = await app.db.select().from(schema.lnWhatsappSaida);
    expect(saida).toMatchObject({ modelo: 'codigo_entrada', estado: 'retido' });
    const u = await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '11999990001', codigo: r.body.codigo_de_teste } });
    expect(u.status).toBe(200);
    expect(u.body.destino).toBe('/conta/cadastro');
    const v = await call(conta.GET, 'GET', { path: '/api/publico/conta', as: leitor(cookieDe(u.headers)) });
    expect(v.body.perfil).toMatchObject({ telefone: '(11) 9 9999-0001', email: null, etapa: 1 });
    // uso único
    expect((await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '11999990001', codigo: r.body.codigo_de_teste } })).status).toBe(400);
  });

  it('com gateway: sem opt-in devolve o link wa.me; depois do opt-in o código vai ao telefone digitado', async () => {
    const optins = new Set<string>();
    const { g, enviados } = gatewayFalso(optins);
    setGatewayParaTeste(g);
    const r1 = await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '21988880002' } });
    expect(r1.body).toMatchObject({ status: 'confirmar_whatsapp', wa_link: expect.stringMatching(/^https:\/\/wa\.me\//) });
    expect(r1.body.codigo_de_teste).toBeUndefined();
    optins.add('5521988880002');
    const r2 = await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '21988880002' } });
    expect(r2.body.status).toBe('enviado');
    expect(enviados).toEqual([{ tel: '5521988880002', texto: expect.stringContaining(r2.body.codigo_de_teste) }]);
    // o código do primeiro pedido não vale: só o mais recente
    expect((await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '21988880002', codigo: r2.body.codigo_de_teste } })).status).toBe(200);
  });

  it('conta de WhatsApp registrada sem o 9: o código sai pela forma sem o 9 do mesmo número', async () => {
    const optins = new Set<string>(['554187650007']);
    const { g, enviados } = gatewayFalso(optins);
    setGatewayParaTeste(g);
    const r = await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '(41) 9 8765-0007' } });
    expect(r.body.status).toBe('enviado');
    expect(enviados).toEqual([{ tel: '554187650007', texto: expect.stringContaining(r.body.codigo_de_teste) }]);
  });

  it('formas do mesmo celular no WhatsApp', () => {
    expect(formasNoWhatsapp('5511987654321')).toEqual(['5511987654321', '551187654321']);
    expect(formasNoWhatsapp('5511999998888')).toEqual(['5511999998888', '551199998888']);
    expect(formasNoWhatsapp('14155550000')).toEqual(['14155550000']);
  });

  it('o código de um telefone não abre outro; 5 erros invalidam; vence em 10 minutos', async () => {
    setGatewayParaTeste(null);
    const r = await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '31977770003' } });
    await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '31977770004' } });
    expect((await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '31977770004', codigo: r.body.codigo_de_teste } })).status).toBe(400);
    const errado = r.body.codigo_de_teste === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '31977770003', codigo: errado } });
    expect((await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '31977770003', codigo: r.body.codigo_de_teste } })).status).toBe(400);
    const r2 = await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '31977770005' } });
    agora = new Date(agora.getTime() + 11 * 60_000);
    expect((await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '31977770005', codigo: r2.body.codigo_de_teste } })).status).toBe(400);
  });

  it('celular inválido é recusado; e-mail só para a newsletter', async () => {
    setGatewayParaTeste(null);
    expect((await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '1133334444' } })).status).toBe(400);
    const r = await call(pedir.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', as: null, body: { telefone: '41966660006' } });
    const u = await call(codigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', as: null, body: { telefone: '41966660006', codigo: r.body.codigo_de_teste } });
    const eu = leitor(cookieDe(u.headers));
    expect((await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: eu, body: { finalidade: 'newsletter_the_loyal', aceito: true } })).status).toBe(400);
    expect((await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: eu, body: { finalidade: 'alertas_campanhas', aceito: true } })).status).toBe(200);
    expect((await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: eu, body: { email: 'Ana@Exemplo.org' } })).status).toBe(200);
    expect((await call(consent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: eu, body: { finalidade: 'newsletter_the_loyal', aceito: true } })).status).toBe(200);
    expect((await call(conta.GET, 'GET', { path: '/api/publico/conta', as: eu })).body.perfil.email).toBe('ana@exemplo.org');
  });
});

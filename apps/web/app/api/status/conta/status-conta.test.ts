// GET /api/status/conta: a sonda da entrada pelo WhatsApp (gateway fora do ar de 19 a 21/12/2026 sem aviso).
import { beforeEach, describe, expect, it } from 'vitest';
import { CACHE_FALHA_MS, CACHE_MS, limparCacheDaContaParaTeste, statusDaConta } from '../../_lib/status-conta';
import { criarGateway } from '../../_lib/whatsapp-gateway';

const AGORA = new Date('2026-12-21T23:00:00Z');
const cfg = { url: 'https://gateway.example', chave: 'chave-mock', instancia: 'mock-ln' };
beforeEach(limparCacheDaContaParaTeste);

function gateway(resposta: () => Response) {
  const pedidos: string[] = [];
  return { pedidos, gw: criarGateway(cfg, (async (u: string, o?: RequestInit) => { pedidos.push(`${o?.method ?? 'GET'} ${u}`); return resposta(); }) as unknown as typeof fetch) };
}
const ler = async (gw: Parameters<typeof statusDaConta>[0], agora = AGORA) => { const r = await statusDaConta(gw, agora); return { status: r.status, texto: await r.text() }; };

describe('GET /api/status/conta', () => {
  it('número conectado: 200 ok, sem mostrar o número e sem mandar mensagem', async () => {
    const { gw, pedidos } = gateway(() => Response.json({ id: 'mock-ln', state: 'open', phone: '5500000000000' }));
    expect(await ler(gw)).toEqual({ status: 200, texto: '{"estado":"ok"}' });
    expect(pedidos).toEqual(['GET https://gateway.example/v1/instances/mock-ln']);
  });

  it('sem número, gateway fora do ar (página 502 da hospedagem), sem rede e sem configuração: 424 com o motivo', async () => {
    const casos: Array<[() => Response, string]> = [
      [() => Response.json({ id: 'mock-ln', state: 'close', phone: null }), 'desconectado'],
      [() => new Response('<html>fora do ar</html>', { status: 502 }), 'fora'],
      [() => { throw new Error('ECONNREFUSED segredo-mock'); }, 'fora'],
    ];
    for (const [resposta, estado] of casos) {
      limparCacheDaContaParaTeste();
      expect(await ler(gateway(resposta).gw)).toEqual({ status: 424, texto: `{"estado":"${estado}"}` });
    }
    expect(await ler(null)).toEqual({ status: 424, texto: '{"estado":"desligado"}' });
  });

  it('guarda a leitura por 60 s; a falha, por 10 s', async () => {
    let bom = false;
    const { gw, pedidos } = gateway(() => bom ? Response.json({ phone: '5500000000000' }) : new Response('', { status: 502 }));
    await ler(gw); await ler(gw);
    expect(pedidos).toHaveLength(1);
    bom = true;
    const depois = new Date(AGORA.getTime() + CACHE_FALHA_MS);
    expect((await ler(gw, depois)).status).toBe(200);
    await ler(gw, new Date(depois.getTime() + CACHE_MS - 1));
    expect(pedidos).toHaveLength(2);
  });
});

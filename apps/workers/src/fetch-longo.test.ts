import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { fetchLongo } from './fetch-longo';

let srv: Server | null = null;
afterEach(() => new Promise<void>((r) => { if (srv) srv.close(() => r()); else r(); srv = null; }));
const subir = (h: Parameters<typeof createServer>[1]) => new Promise<string>((r) => { srv = createServer(h); srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${(srv!.address() as AddressInfo).port}`)); });

describe('fetchLongo (chamada longa de modelo sem o limite de 300 s do fetch nativo)', () => {
  it('POST com corpo e cabeçalhos; devolve Response com status e json', async () => {
    const url = await subir((req, res) => {
      let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
        res.writeHead(201, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ metodo: req.method, auth: req.headers['authorization'], corpo: JSON.parse(b) }));
      });
    });
    const r = await fetchLongo(`${url}/v1/chat`, { method: 'POST', headers: { authorization: 'Bearer x', 'content-type': 'application/json' }, body: JSON.stringify({ a: 'ç' }) });
    expect(r.status).toBe(201);
    expect(r.ok).toBe(true);
    expect(await r.json()).toEqual({ metodo: 'POST', auth: 'Bearer x', corpo: { a: 'ç' } });
  });

  it('respeita o AbortSignal (o prazo é o do sinal)', async () => {
    const url = await subir(() => { /* nunca responde */ });
    await expect(fetchLongo(url, { signal: AbortSignal.timeout(200) })).rejects.toThrow();
  });

  it('status de erro chega como Response (não lança)', async () => {
    const url = await subir((_q, res) => { res.writeHead(503); res.end('fora'); });
    const r = await fetchLongo(url);
    expect(r.status).toBe(503);
    expect(r.ok).toBe(false);
  });
});

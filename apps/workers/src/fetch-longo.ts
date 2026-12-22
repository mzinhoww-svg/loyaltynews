import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

/**
 * fetch para chamadas longas de modelo (22/12/2026). O fetch nativo do Node (undici) derruba a resposta que não manda
 * cabeçalhos em 300 s (headersTimeout), antes do prazo de 10 min pedido no AbortSignal: o OpenCode Go só responde no fim do
 * raciocínio e as chamadas caíam com "TypeError" exatamente 5 min depois. node:http não tem esse limite; o prazo é o do sinal.
 * Devolve um Response de verdade, com o corpo inteiro já lido.
 */
export async function fetchLongo(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal } = {}): Promise<Response> {
  const u = new URL(url);
  const req = u.protocol === 'http:' ? httpRequest : httpsRequest;
  return new Promise<Response>((resolve, reject) => {
    const r = req(u, {
      method: init.method ?? 'GET',
      headers: { ...(init.headers ?? {}), ...(init.body !== undefined ? { 'content-length': String(Buffer.byteLength(init.body)) } : {}) },
      ...(init.signal ? { signal: init.signal } : {}),
    }, (res) => {
      const partes: Buffer[] = [];
      res.on('data', (c: Buffer) => partes.push(c));
      res.on('error', reject);
      res.on('end', () => {
        const headers = new Headers();
        for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
        const status = res.statusCode ?? 0;
        const corpo = status === 204 || status === 304 ? null : Buffer.concat(partes);
        resolve(new Response(corpo, { status, statusText: res.statusMessage ?? '', headers }));
      });
    });
    r.on('error', reject);
    if (init.body !== undefined) r.write(init.body);
    r.end();
  });
}

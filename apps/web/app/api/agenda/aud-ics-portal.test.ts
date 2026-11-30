/**
 * Prova independente (auditoria fase 01, 29/11/2026) do item SEM EVIDENCIAS P33 (arquivo ICS da agenda).
 * Banco PGlite em memoria + um servidor HTTP local que serve as rotas publicas reais; nada em producao.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@ln/db';
import { makeApp } from '../_lib/testkit';
import * as pubLista from '../publico/agenda/route';
import * as pubUm from '../publico/agenda/[id]/route';
import { GET as ics } from '../../(portal)/agenda/[slug]/ics/route';

let app: Awaited<ReturnType<typeof makeApp>>;
let server: Server;
let down = false;

const get = (slug: string) => ics(new Request(`http://localhost:3000/agenda/${slug}/ics`), { params: Promise.resolve({ slug }) });

beforeAll(async () => {
  app = await makeApp();

  // Evento aprovado com fonte oficial; a rota publica 404 sem fonte valida.
  await app.db.insert(schema.agendaEvents).values({
    id: 'ev-ics',
    titulo: 'Congresso de Fidelizacao',
    inicio: '2099-05-01',
    fim: '2099-05-01',
    local: 'Sao Paulo',
    url: 'https://example.org/inscricao',
    fonteUrl: 'https://example.org/evento',
    editorias: ['pontos'],
    patrocinado: false,
    moderacao: 'aprovado',
  });

  // Servidor local que expoe as rotas publicas reais para o adaptador PORTAL_SOURCE=api.
  server = createServer(async (req, res) => {
    if (down) {
      res.statusCode = 503;
      res.end();
      return;
    }
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const id = /^\/api\/publico\/agenda\/([^/]+)$/.exec(url.pathname)?.[1];
      const r = id
        ? await pubUm.GET(new Request(url, { headers: { accept: 'application/json' } }), { params: Promise.resolve({ id: decodeURIComponent(id) }) })
        : await pubLista.GET(new Request(url, { headers: { accept: 'application/json' } }));
      res.statusCode = r.status;
      r.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch {
      res.statusCode = 500;
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  vi.stubEnv('PORTAL_SOURCE', 'api');
  vi.stubEnv('PORTAL_API_BASE_URL', `http://127.0.0.1:${port}`);
}, 120_000);

beforeEach(() => {
  down = false;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await app.close();
  vi.unstubAllEnvs();
});

describe('P33 - ICS da agenda', () => {
  it('evento aprovado no banco -> iCalendar valido (dia inteiro, DTEND exclusivo, sem ORGANIZER)', async () => {
    const res = await get('ev-ics');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/calendar');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="ev-ics.ics"');

    const text = await res.text();
    const linhas = text.split('\r\n');
    expect(linhas).toEqual(expect.arrayContaining([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Loyalty News//Agenda//PT-BR',
      'BEGIN:VEVENT',
      'UID:ev-ics@loyaltynews',
      'DTSTART;VALUE=DATE:20990501',
      'DTEND;VALUE=DATE:20990502',
      'SUMMARY:Congresso de Fidelizacao',
      'LOCATION:Sao Paulo',
      'URL:https://example.org/inscricao',
      'END:VEVENT',
      'END:VCALENDAR',
    ]));
    expect(text).toMatch(/DTSTAMP:\d{8}T\d{6}Z\r\n/);
    expect(text).not.toMatch(/ORGANIZER/);
  }, 60_000);

  it('evento desconhecido -> 404, sem retry-after', async () => {
    const res = await get('nao-existe');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('Evento');
    expect(res.headers.get('retry-after')).toBeNull();
  }, 60_000);

  it('API indisponivel -> 503 com retry-after, nunca 404', async () => {
    down = true;
    const res = await get('ev-ics');
    expect(res.status).toBe(503);
    expect(await res.text()).toContain('indispon');
    expect(res.headers.get('retry-after')).toBe('60');
  }, 60_000);
});

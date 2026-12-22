import * as redirecionamentos from '@/app/api/publico/site/redirects/route';
import { comCache } from '@/lib/cache-leitura';
import { regrasDoEnvelope, type RegraRedirect } from './redirects';

/** Regras que o proxy aplica (proxy.ts). Falha na leitura: vale a última lista boa; sem ela, nenhuma. */
export async function lerRedirecionamentos(): Promise<RegraRedirect[]> {
  try {
    return (await comCache('site:redirecionamentos', async () => {
      const r = await redirecionamentos.GET(new Request('http://127.0.0.1/api/publico/site/redirects'));
      if (!r.ok) throw new Error(`redirecionamentos: status ${r.status}`);
      return regrasDoEnvelope(await r.json());
    })) ?? [];
  } catch { return []; }
}

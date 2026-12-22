// Leitura dos executivos pelo portal: chama a rota pública no próprio processo (mesmo contrato de /api/publico/executivos).
// Falha ou rota desligada = null; a página decide entre 404 e estado de erro.
import { cache } from 'react';
import { comCache, TTL_MS } from '@/lib/cache-leitura';
import { executivosPublicosAtivos } from '@/lib/intelligence-diretorio';
import type { ExecutivoDetalhePublico, ExecutivoPublico } from '@/app/api/_lib/executivos-publicos';
import * as lista from '@/app/api/publico/executivos/route';
import * as um from '@/app/api/publico/executivos/[id]/route';

export type { ExecutivoDetalhePublico, ExecutivoPublico };

/**
 * Só para revisar telas fora de produção (mesmo recurso de campanhas.ts): com LN_DADOS_PUBLICOS_URL, lê a rota pública do site no ar
 * por GET, sem sessão, e aponta as fotos para lá. Em produção a variável é ignorada.
 */
async function remotoExecutivos(q?: string): Promise<{ items: ExecutivoPublico[]; total: number } | null | 'erro' | undefined> {
  const base = process.env.LN_DADOS_PUBLICOS_URL?.replace(/\/$/, '');
  if (!base || process.env.APP_ENV === 'production') return undefined;
  try {
    const r = await fetch(`${base}/api/publico/executivos${q ? `?q=${encodeURIComponent(q)}` : ''}`, { cache: 'no-store', headers: { accept: 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) return 'erro';
    const d = ((await r.json()) as { data: { items: ExecutivoPublico[]; total: number } }).data;
    return { ...d, items: d.items.map((x) => ({ ...x, foto: x.foto?.startsWith('/') ? base + x.foto : x.foto })) };
  } catch { return 'erro'; }
}

/** null = desligado (404); 'erro' = falha de leitura. */
export async function lerExecutivos(q?: string): Promise<{ items: ExecutivoPublico[]; total: number } | null | 'erro'> {
  const remoto = await remotoExecutivos(q);
  if (remoto !== undefined) return remoto;
  try {
    if (q) return await lerRotaExecutivos(q);
    // Dado de pessoa: a lista é a mesma para todos, mas sem dado velho. Quem pede remoção ou correção some em até 60 s, mesmo se o banco falhar.
    // Com a flag desligada, quem responde é a rota (404), sem olhar o cache.
    if (!executivosPublicosAtivos()) return await lerRotaExecutivos();
    return await comCache('executivos:lista', () => lerRotaExecutivos(), { velhoMs: TTL_MS });
  } catch { return 'erro'; }
}

async function lerRotaExecutivos(q?: string): Promise<{ items: ExecutivoPublico[]; total: number } | null> {
  const url = new URL('http://127.0.0.1/api/publico/executivos');
  if (q) url.searchParams.set('q', q);
  const r = await lista.GET(new Request(url));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`executivos: status ${r.status}`); // falha não fica guardada
  return ((await r.json()) as { data: { items: ExecutivoPublico[]; total: number } }).data;
}

/** Uma leitura por requisição (metadados e página compartilham). Nunca entra em cache entre visitantes. */
export const lerExecutivo = cache(async (id: string): Promise<ExecutivoDetalhePublico | null> => {
  const base = process.env.LN_DADOS_PUBLICOS_URL?.replace(/\/$/, '');
  if (base && process.env.APP_ENV !== 'production') {
    try {
      const r = await fetch(`${base}/api/publico/executivos/${encodeURIComponent(id)}`, { cache: 'no-store', headers: { accept: 'application/json' } });
      if (!r.ok) return null;
      const d = ((await r.json()) as { data: ExecutivoDetalhePublico }).data;
      return { ...d, imprensa: d.imprensa ?? [], foto: d.foto?.startsWith('/') ? base + d.foto : d.foto };
    } catch { return null; }
  }
  try {
    const r = await um.GET(new Request(`http://127.0.0.1/api/publico/executivos/${encodeURIComponent(id)}`), { params: Promise.resolve({ id }) });
    return r.ok ? ((await r.json()) as { data: ExecutivoDetalhePublico }).data : null;
  } catch { return null; }
});

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** '2024-03' → 'mar/2024'; null → 'atual' (fim) ou '—' (início). */
export function mesTxt(v: string | null, fim = false): string {
  if (!v) return fim ? 'atual' : '—';
  const [a, m] = v.split('-');
  return m ? `${MESES[Number(m) - 1] ?? m}/${a}` : (a ?? '—');
}

export function iniciais(nome: string): string {
  const p = nome.split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? (p[p.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

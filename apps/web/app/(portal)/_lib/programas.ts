// LN 2027, Fase 1: leitura da base de programas pelo portal. O detalhe chama a rota pública no próprio processo; a lista vem
// direto da função dela, sem ida e volta por JSON (só publicado e não exemplo).
// Fonte MOCK (dev, testes e vitrine do staging): programas FICTÍCIOS com selo de exemplo; o módulo de exemplo sai do bundle de produção.
import { cache } from 'react';
import { getDeps } from '@/app/api/_lib/deps';
import { lerProgramasDoSite, type DetalhePublico, type ListaPublica } from '@/app/api/_lib/ln-programas';
import * as item from '@/app/api/publico/programas/[slug]/route';
import { runtimeFlags } from '@/lib/runtime-flags';
import { isMockSource } from './source';

type Exemplos = typeof import('./fixtures/programas.mock');
function exemplos(): Exemplos | null {
  if (process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_PORTAL_DEMO === '1' || process.env.LN_E2E_BUILD === '1') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- require condicional elimina os exemplos do bundle de produção
    return require('./fixtures/programas.mock') as Exemplos;
  }
  return null;
}

/** Base de programas ligada no portal (flag lnProgramas, lida a cada chamada). */
export function programasLigados(): boolean {
  return runtimeFlags().lnProgramas === true;
}

/** true quando a página mostra programas fictícios (fonte MOCK). */
export function programasDeExemplo(): boolean {
  return isMockSource() && exemplos() !== null;
}

/**
 * Só para revisar telas fora de produção (mesmo recurso de campanhas-ln.ts): com LN_DADOS_PUBLICOS_URL, lê a lista da rota pública do
 * site no ar por GET, sem sessão. Em produção a variável é ignorada.
 */
async function listaRemota(): Promise<ListaPublica | null | undefined> {
  const base = process.env.LN_DADOS_PUBLICOS_URL?.replace(/\/$/, '');
  if (!base || process.env.APP_ENV === 'production') return undefined;
  try {
    const r = await fetch(`${base}/api/publico/programas`, { cache: 'no-store', headers: { accept: 'application/json' } });
    return r.ok ? ((await r.json()) as { data: ListaPublica }).data : null;
  } catch { return null; }
}

export async function lerListaProgramas(): Promise<ListaPublica | null> {
  if (!programasLigados()) return null;
  const remota = await listaRemota();
  if (remota !== undefined) return remota;
  if (programasDeExemplo()) return exemplos()!.listaExemplo();
  const deps = getDeps();
  if (!deps) return null;
  try { return await lerProgramasDoSite(deps.db, deps.now()); } catch { return null; }
}

/** Uma leitura por requisição (metadados e página compartilham). */
export const lerDetalhePrograma = cache(async (slug: string): Promise<DetalhePublico | null> => {
  if (!programasLigados() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  if (programasDeExemplo()) return exemplos()!.detalheExemplo(slug);
  try {
    const r = await item.GET(new Request(`http://127.0.0.1/api/publico/programas/${slug}`), { params: Promise.resolve({ slug }) });
    return r.ok ? ((await r.json()) as { data: DetalhePublico }).data : null;
  } catch { return null; }
});

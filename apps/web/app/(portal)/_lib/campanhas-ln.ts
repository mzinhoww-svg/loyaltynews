// LN 2027, Fase 2: leitura de /campanhas pelo portal. Detalhe e bloco do programa chamam a rota pública no próprio processo (sem as
// descartadas); a lista (640 KB) vem direto da função da rota, sem ida e volta por JSON a cada visita.
// Fonte MOCK (dev, testes e vitrine do staging): campanhas FICTÍCIAS com selo de exemplo. Só carregam com a fonte mock, que a produção recusa.
import { cache } from 'react';
import { getDeps } from '@/app/api/_lib/deps';
import { lerCampanhasDoSite, type DetalheCampanha, type ListaCampanhas, type ResumoDoPrograma } from '@/app/api/_lib/ln-campanhas';
import * as item from '@/app/api/publico/promocoes/[slug]/route';
import * as doPrograma from '@/app/api/publico/promocoes/programa/[programa]/route';
import { runtimeFlags } from '@/lib/runtime-flags';
import { isMockSource } from './source';

type Exemplos = typeof import('./fixtures/campanhas.mock');
const foraDaProducao = () => process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_PORTAL_DEMO === '1' || process.env.LN_E2E_BUILD === '1';
/** Import dinâmico (não require): o módulo de exemplo depende de @ln/intelligence, que é assíncrono no bundle do servidor. */
async function exemplos(): Promise<Exemplos> {
  return import('./fixtures/campanhas.mock');
}

/** /campanhas ligado no portal (flag lnCampanhas, lida a cada chamada). */
export function campanhasLigadas(): boolean {
  return runtimeFlags().lnCampanhas === true;
}

export function campanhasDeExemplo(): boolean {
  return isMockSource() && foraDaProducao();
}

/**
 * Só para revisar telas fora de produção (mesmo recurso de executivos.ts): com LN_DADOS_PUBLICOS_URL, lê a lista da rota pública do
 * site no ar por GET, sem sessão. Em produção a variável é ignorada.
 */
async function listaRemota(): Promise<ListaCampanhas | null | undefined> {
  const base = process.env.LN_DADOS_PUBLICOS_URL?.replace(/\/$/, '');
  if (!base || process.env.APP_ENV === 'production') return undefined;
  try {
    const r = await fetch(`${base}/api/publico/promocoes`, { cache: 'no-store', headers: { accept: 'application/json' } });
    return r.ok ? ((await r.json()) as { data: ListaCampanhas }).data : null;
  } catch { return null; }
}

export async function lerListaCampanhas(): Promise<ListaCampanhas | null> {
  if (!campanhasLigadas()) return null;
  const remota = await listaRemota();
  if (remota !== undefined) return remota;
  if (campanhasDeExemplo()) return (await exemplos()).listaExemplo();
  const deps = getDeps();
  if (!deps) return null;
  try { return await lerCampanhasDoSite(deps.db, deps.now()); } catch { return null; }
}

/** Uma leitura por requisição (metadados e página compartilham). */
export const lerDetalheCampanha = cache(async (slug: string): Promise<DetalheCampanha | null> => {
  if (!campanhasLigadas() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) return null;
  if (campanhasDeExemplo()) return (await exemplos()).detalheExemplo(slug);
  try {
    const r = await item.GET(new Request(`http://127.0.0.1/api/publico/promocoes/${slug}`), { params: Promise.resolve({ slug }) });
    return r.ok ? ((await r.json()) as { data: DetalheCampanha }).data : null;
  } catch { return null; }
});

/** Campanhas ativas e previsões de um programa: pelo id do motor (dado real) ou pelo endereço do programa de exemplo. */
export async function lerCampanhasDoPrograma(p: { slug: string; motorId?: string | null }): Promise<ResumoDoPrograma | null> {
  if (!campanhasLigadas()) return null;
  if (campanhasDeExemplo()) return (await exemplos()).doProgramaExemplo(p.slug);
  if (!p.motorId) return null;
  try {
    const r = await doPrograma.GET(new Request(`http://127.0.0.1/api/publico/promocoes/programa/${p.motorId}`), { params: Promise.resolve({ programa: p.motorId }) });
    return r.ok ? ((await r.json()) as { data: ResumoDoPrograma }).data : null;
  } catch { return null; }
}

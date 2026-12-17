// LN 2027, Fase 5 (flag lnPro): leitura do diretório de fornecedores pelo portal. Chama a rota pública no próprio processo
// (só publicados, ordem alfabética). Flag desligada ou leitura falhou: null.
import type { FornecedorPublico, FornecedorResumo, SolucaoFornecedor } from '@/app/api/_lib/ln-fornecedores';
import * as lista from '@/app/api/publico/fornecedores/route';
import * as item from '@/app/api/publico/fornecedores/[slug]/route';
import { runtimeFlags } from '@/lib/runtime-flags';

export function fornecedoresLigados(): boolean {
  return runtimeFlags().lnPro === true;
}

export async function lerFornecedores(solucao: SolucaoFornecedor | null): Promise<FornecedorResumo[] | null> {
  if (!fornecedoresLigados()) return null;
  try {
    const q = solucao ? `?solucao=${solucao}` : '';
    const r = await lista.GET(new Request(`http://127.0.0.1/api/publico/fornecedores${q}`));
    return r.ok ? ((await r.json()) as { data: { fornecedores: FornecedorResumo[] } }).data.fornecedores : null;
  } catch { return null; }
}

export async function lerFornecedor(slug: string): Promise<FornecedorPublico | null> {
  if (!fornecedoresLigados() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  try {
    const r = await item.GET(new Request(`http://127.0.0.1/api/publico/fornecedores/${slug}`), { params: Promise.resolve({ slug }) });
    return r.ok ? ((await r.json()) as { data: FornecedorPublico }).data : null;
  } catch { return null; }
}

import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { NO_STORE } from '@/lib/cache-60s';
import { acessoPremium } from '@/lib/ln/acesso-premium';
import { nomePlanilhaPar, planilhaDoPar } from '@/lib/ln/planilha-par';
import { lerPar } from '../../../../_lib/campanhas';

/**
 * Planilha do histórico do par: GET /indicadores/transferencias/<slug>/planilha (recurso LN Pro `md_exportacao`, aberto por enquanto).
 * Mesma leitura pública da página do par (lerPar), só com o que a página já mostra. 404 com o Market Data desligado ou par inexistente;
 * 403 só quando o corte premium estiver ligado e quem pede não tiver o nível. Sem cache e fora dos buscadores.
 */
export const dynamic = 'force-dynamic';

const base = { 'x-robots-tag': 'noindex', 'cache-control': NO_STORE } as const;
const texto = (corpo: string, status: number) => new Response(corpo, { status, headers: { ...base, 'content-type': 'text/plain; charset=utf-8' } });

export async function GET(_req: Request, { params }: { params: Promise<{ par: string }> }): Promise<Response> {
  if (!campanhasPublicasAtivas()) return texto('Não encontrado.', 404);
  const dado = decodeURIComponent((await params).par).slice(0, 200);
  const d = await lerPar(dado);
  if (!d) return texto('Não encontrado.', 404);
  if (!acessoPremium('md_exportacao').liberado) return texto('Recurso do LN Pro. Veja em /pro', 403);
  return new Response(planilhaDoPar(d.campanhas), {
    headers: {
      ...base,
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${nomePlanilhaPar(d.slug ?? dado)}"`,
    },
  });
}

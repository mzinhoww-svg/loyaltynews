import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { checkAccess } from '@/lib/studio/modules';
import { CMS_READ } from '@/lib/studio/cms/roles';
import { planilhaReavaliacaoCsv } from '@/lib/studio/cms/reavaliacao-planilha';
import { currentSession } from '../../../../_lib/guard';

/** Download da planilha completa da recuperação de barradas (todas as linhas, com os filtros da tela). CSV com ";" para o Excel. */
export const dynamic = 'force-dynamic';

const texto = (status: number, msg: string) =>
  new Response(msg, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export async function GET(req: Request) {
  const { session } = await currentSession();
  if (!session) return texto(401, 'Sessão necessária.');
  if (!checkAccess(session, [...CMS_READ]).ok) return texto(403, 'Seu papel não acessa o CMS editorial.');
  const sp = new URL(req.url).searchParams;
  const query: Record<string, string> = {};
  for (const k of ['faixa', 'proposta', 'editoria', 'motivo', 'fonte', 'decisao', 'q']) { const v = sp.get(k); if (v) query[k] = v; }
  const r = await api.editorial.exportarReavaliacao(query);
  if (ehErro(r)) return texto(r.status, mensagemErro(r));
  const dia = new Date().toISOString().slice(0, 10);
  return new Response(planilhaReavaliacaoCsv(r.body.items), {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="barradas-reavaliadas-${dia}.csv"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

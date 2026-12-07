// Fontes novas aprovadas por decisão registrada do proprietário, habilitadas na subida do worker pelo MESMO caminho do Studio
// (reviewSource + setSourceEnabled, via enableSources): mesmas recusas (revisor ≠ pesquisador, paywall/login, elegibilidade), auditoria
// gravada. Só age sobre fonte que NUNCA teve estado no CMS: uma fonte que alguém revisou, desabilitou ou mudou no Studio fica como está.
// Idempotente: na subida seguinte a fonte já tem estado e é ignorada.
import type { EditorialStore } from '@ln/editorial';
import { SEED_SOURCES, SourceRegistry } from '@ln/editorial';
import { enableSources, type SourcesEnableRow } from './sources-enable';

export interface AprovacaoFontes { decisao: string; revisor: string; nota: string; em: string; ids: readonly string[] }

/** DP-125 (07/12/2026): o proprietário mandou acrescentar as fontes oficiais pesquisadas nesta data. */
export const APROVACOES: readonly AprovacaoFontes[] = [
  {
    decisao: 'DP-125',
    revisor: 'proprietario-dp125',
    nota: 'DP-125: o proprietário aprovou em 07/12/2026 a inclusão destas fontes oficiais; robots, termos, ausência de login/paywall e leitura pelo coletor conferidos na pesquisa registrada no cadastro.',
    em: '2026-12-07T15:00:00Z',
    ids: ['agencia-sebrae', 'abear', 'cade'],
  },
  {
    decisao: 'DP-126',
    revisor: 'proprietario-dp126',
    nota: 'DP-126: o proprietário mandou ligar a Agência BNDES de Notícias em 07/12/2026 ("deixa ligado e rode normalmente"), ciente de que os termos do Portal BNDES vedam acesso automatizado sem autorização; coleta pequena (6 requisições/hora), robots respeitado.',
    em: '2026-12-07T18:13:00Z',
    ids: ['bndes-noticias'],
  },
];

export async function aplicarAprovacoes(store: EditorialStore, aprovacoes: readonly AprovacaoFontes[] = APROVACOES, registry = new SourceRegistry(SEED_SOURCES)): Promise<SourcesEnableRow[]> {
  const out: SourcesEnableRow[] = [];
  for (const a of aprovacoes) {
    const novas: string[] = [];
    for (const id of a.ids) {
      if (!registry.get(id)) { out.push({ sourceId: id, outcome: 'refused', reason: 'fonte não está no cadastro' }); continue; }
      if (await store.getSourceState(id)) continue; // já tem estado no CMS: decisão humana prevalece
      novas.push(id);
    }
    if (!novas.length) continue;
    out.push(...await enableSources(store, { reviewer: a.revisor, note: a.nota, at: new Date(a.em), apply: true, ids: novas }, registry));
  }
  return out;
}

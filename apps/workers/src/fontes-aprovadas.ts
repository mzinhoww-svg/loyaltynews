// Fontes novas aprovadas por decisão registrada do proprietário, habilitadas na subida do worker pelo MESMO caminho do Studio
// (reviewSource + setSourceEnabled, via enableSources): mesmas recusas (revisor ≠ pesquisador, paywall/login, elegibilidade), auditoria
// gravada. Só age sobre fonte que NUNCA teve estado no CMS: uma fonte que alguém revisou, desabilitou ou mudou no Studio fica como está.
// Idempotente: na subida seguinte a fonte já tem estado e é ignorada.
import type { EditorialStore } from '@ln/editorial';
import { SEED_SOURCES, SourceRegistry, sourceFingerprint } from '@ln/editorial';
import { enableSources, type SourcesEnableRow } from './sources-enable';

export interface AprovacaoFontes {
  decisao: string; revisor: string; nota: string; em: string; ids: readonly string[];
  /** Refaz a revisão de fonte que estava HABILITADA e cuja revisão perdeu a validade só porque o cadastro mudou (fingerprint). Fonte desligada no Studio continua desligada. */
  reRevisar?: boolean;
}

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
  {
    decisao: 'DP-127',
    revisor: 'proprietario-dp127',
    nota: 'DP-127: o proprietário mandou religar em 07/12/2026 as fontes dos programas, que passaram a ser lidas via provedor de leitura (robots e termos conferidos na pesquisa do cadastro; sem login/paywall).',
    em: '2026-12-07T21:00:00Z',
    ids: ['smiles-conteudo', 'latampass-novidades', 'latampass-regulamentos', 'livelo-programa', 'livelo-imprensa', 'dotz-site', 'km-de-vantagens', 'petrobras-premmia'],
    reRevisar: true,
  },
  {
    decisao: 'DP-134',
    revisor: 'proprietario-dp134',
    nota: 'DP-134: o proprietário mandou, em 08/12/2026, trocar o feed geral da InfoMoney pelo feed do tema Milhas (mesmo host, mesmos termos e robots já conferidos).',
    em: '2026-12-08T13:00:00Z',
    ids: ['infomoney'],
    reRevisar: true,
  },
  {
    decisao: 'editorias-2026-12-17',
    revisor: 'proprietario-editorias-1712',
    nota: 'Refino das editorias (17/12/2026): o proprietário pediu mais matérias em Bancos & Cartões e deu autonomia para executar. Banco Central: termos permitem reprodução citada a fonte; robots Allow /; feed oficial lido em 17/12 (Pix, Open Finance, crédito); feed sem ano fixo para não parar na virada; site em JS, lido pelo provedor. Mensagem do proprietário de 17/12 11:16Z: ler pelo provedor as fontes sem feed, trazer InfoMoney e Brazil Journal. ABECS, BB RI e Febraban (robots permite, sem login, sem feed) pelo provedor; Bradesco RI pelo sitemap de notícias; InfoMoney (milhas e cartão de crédito), Seu Dinheiro e Brazil Journal pelo feed, sem paywall nas matérias lidas em 17/12. Itaú e Santander RI (403 ao acesso automatizado), Finsiders e TI Inside (robots veda robôs de IA/LLM) ficam fora.',
    em: '2026-12-17T11:30:00Z',
    ids: ['bcb', 'abecs', 'bb-ri', 'bradesco-ri', 'febraban', 'infomoney-cartoes', 'seu-dinheiro', 'brazil-journal'],
    reRevisar: true,
  },
];

export async function aplicarAprovacoes(store: EditorialStore, aprovacoes: readonly AprovacaoFontes[] = APROVACOES, registry = new SourceRegistry(SEED_SOURCES)): Promise<SourcesEnableRow[]> {
  const out: SourcesEnableRow[] = [];
  for (const a of aprovacoes) {
    const novas: string[] = [];
    for (const id of a.ids) {
      if (!registry.get(id)) { out.push({ sourceId: id, outcome: 'refused', reason: 'fonte não está no cadastro' }); continue; }
      const st = await store.getSourceState(id);
      if (st) {
        // Já tem estado no CMS: decisão humana prevalece, salvo revisão vencida só por mudança de cadastro numa fonte que seguia habilitada.
        const vencida = a.reRevisar && st.enabled && st.review && st.review.fingerprint !== sourceFingerprint(registry.get(id)!);
        if (!vencida) continue;
      }
      novas.push(id);
    }
    if (!novas.length) continue;
    out.push(...await enableSources(store, { reviewer: a.revisor, note: a.nota, at: new Date(a.em), apply: true, ids: novas }, registry));
  }
  return out;
}

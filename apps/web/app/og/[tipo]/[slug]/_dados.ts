import type { DadosOg, TipoOg } from '@/lib/og-pagina';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { lerCampanhas, lerPar } from '../../../(portal)/_lib/campanhas';
import { campanhasDeExemplo, campanhasLigadas, lerDetalheCampanha, lerListaCampanhas } from '../../../(portal)/_lib/campanhas-ln';
import { ogDaCampanha, ogDoEvento, ogDoIndicador, ogDoPar, ogDoPrograma } from '../../../(portal)/_lib/og-dados';
import { lerProgramaIndicador } from '../../../(portal)/_lib/programa-indicador';
import { lerDetalhePrograma, lerListaProgramas, programasDeExemplo, programasLigados } from '../../../(portal)/_lib/programas';
import { getSource } from '../../../(portal)/_lib/source';

/**
 * O leitor da página devolve `null` tanto para "não existe" quanto para "o banco caiu". Lista fora do ar, ou que ainda traz o item, é
 * queda: vai para a imagem padrão, e não para um 404.
 */
async function ausente(ligado: boolean, lerNomes: () => Promise<readonly string[] | null>, slug: string): Promise<null> {
  if (!ligado) return null;
  const nomes = await lerNomes();
  if (!nomes || nomes.includes(slug)) throw new Error('leitura fora do ar');
  return null;
}
const doMercado = async () => (await lerCampanhas())?.pares.flatMap((p) => [p.slug, p.chave, p.origem?.id, p.destino?.id]).filter((x): x is string => Boolean(x)) ?? null;

/** As mesmas leituras e travas (flags) de cada página: o que não abre no site não tem imagem. `null` = não existe. */
export const LEITORES: Readonly<Record<TipoOg, (slug: string) => Promise<DadosOg | null>>> = {
  campanha: async (slug) => { const d = await lerDetalheCampanha(slug); return d ? ogDaCampanha(d.campanha, campanhasDeExemplo()) : ausente(campanhasLigadas(), async () => (await lerListaCampanhas())?.campanhas.map((c) => c.slug) ?? null, slug); },
  evento: async (slug) => {
    const { event, unavailable } = await getSource().getEvent(slug);
    if (!event && unavailable) throw new Error('agenda fora do ar');
    return event && ogDoEvento(event);
  },
  par: async (slug) => { const d = campanhasPublicasAtivas() ? await lerPar(slug) : null; return d ? ogDoPar(d) : ausente(campanhasPublicasAtivas(), doMercado, slug); },
  programa: async (slug) => { const d = await lerDetalhePrograma(slug); return d ? ogDoPrograma(d.programa, programasDeExemplo()) : ausente(programasLigados(), async () => (await lerListaProgramas())?.programas.map((p) => p.slug) ?? null, slug); },
  indicador: async (slug) => { const c = await lerProgramaIndicador(slug); return c ? ogDoIndicador(c) : ausente(campanhasPublicasAtivas(), doMercado, slug); },
};

import type { DadosOg, TipoOg } from '@/lib/og-pagina';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { lerPar } from '../../../(portal)/_lib/campanhas';
import { campanhasDeExemplo, lerDetalheCampanha } from '../../../(portal)/_lib/campanhas-ln';
import { ogDaCampanha, ogDoEvento, ogDoIndicador, ogDoPar, ogDoPrograma } from '../../../(portal)/_lib/og-dados';
import { lerProgramaIndicador } from '../../../(portal)/_lib/programa-indicador';
import { lerDetalhePrograma, programasDeExemplo } from '../../../(portal)/_lib/programas';
import { getSource } from '../../../(portal)/_lib/source';

/** As mesmas leituras e travas (flags) de cada página: o que não abre no site não tem imagem. `null` = não existe. */
export const LEITORES: Readonly<Record<TipoOg, (slug: string) => Promise<DadosOg | null>>> = {
  campanha: async (slug) => { const d = await lerDetalheCampanha(slug); return d && ogDaCampanha(d.campanha, campanhasDeExemplo()); },
  evento: async (slug) => {
    const { event, unavailable } = await getSource().getEvent(slug);
    if (!event && unavailable) throw new Error('agenda fora do ar');
    return event && ogDoEvento(event);
  },
  par: async (slug) => { const d = campanhasPublicasAtivas() ? await lerPar(slug) : null; return d && ogDoPar(d); },
  programa: async (slug) => { const d = await lerDetalhePrograma(slug); return d && ogDoPrograma(d.programa, programasDeExemplo()); },
  indicador: async (slug) => { const c = await lerProgramaIndicador(slug); return c && ogDoIndicador(c); },
};

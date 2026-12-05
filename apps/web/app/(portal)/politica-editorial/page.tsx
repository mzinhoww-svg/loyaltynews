import type { Metadata } from 'next';
import { InfoDocView } from '../_components/InfoDocView';
import { politicaEditorial } from '../_lib/institutional';
import { rotulagemIaAtiva } from '../_lib/rotulagem-ia';

/**
 * Política editorial. Rota própria (antes servida por [doc]) porque a seção "Uso de inteligência artificial" depende da flag
 * `rotulagemIa`, lida em execução (ADR-022): ligar ou desligar não exige refazer o build. Desligada, o conteúdo é o mesmo de antes.
 */
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  const d = politicaEditorial(false);
  return { title: d.title, description: d.lead, alternates: { canonical: `/${d.slug}` } };
}

export default function PoliticaEditorialPage() {
  return <InfoDocView d={politicaEditorial(rotulagemIaAtiva())} />;
}

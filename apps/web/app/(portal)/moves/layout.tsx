import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { diretorioIntelligenceAtivo } from '@/lib/intelligence-diretorio';

// Diretório do Intelligence fora do ar enquanto a flag `intelligenceDiretorio` estiver desligada (decisão do dono, 07/12/2026: só o radar por
// enquanto). A página responde 404, sem apagar dados; religar a flag traz tudo de volta.
export const dynamic = 'force-dynamic';

export default function Layout({ children }: { children: ReactNode }) {
  if (!diretorioIntelligenceAtivo()) notFound();
  return children;
}

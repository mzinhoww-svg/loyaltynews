// Blocos LN Pro do Market Data (variação C). Verificação no servidor: o bloco só aparece com acessoPremium(recurso).liberado
// (hoje sempre verdadeiro: corte desligado). Quando o corte ligar, quem não tiver o nível vê o texto de troca, com o link para /pro.
import type { ReactNode } from 'react';
import { acessoPremium, type RecursoPremium } from '@/lib/ln/acesso-premium';

export const TEXTO_TROCA_PRO = 'Recurso do LN Pro.';

/** Conteúdo Pro: mostra `children` se liberado; senão, o texto curto de troca (sem efeito enquanto o corte estiver desligado). */
export function BlocoPro({ recurso, children, troca = true }: { recurso: RecursoPremium; children: ReactNode; troca?: boolean }) {
  if (acessoPremium(recurso).liberado) return <>{children}</>;
  return troca ? <p className="mkp-ajuda">{TEXTO_TROCA_PRO} <a href="/pro">Veja em /pro</a>.</p> : null;
}

/** Caminho da planilha (CSV) do histórico do par. */
export const hrefPlanilhaPar = (slugOuChave: string): string => `/indicadores/transferencias/${encodeURIComponent(slugOuChave)}/planilha`;

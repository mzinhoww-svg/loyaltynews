// Páginas públicas de campanhas do Intelligence (Motor, Fase 2): histórico por par, mapa de parcerias e, depois do portão, o índice de
// agressividade. Construídas e DESLIGADAS: entram no ar junto com o Market Data do portal (`flags.marketData`, hoje false), decisão do
// dono. Desligado, a API pública e as páginas respondem 404. O índice ainda exige 4 semanas observadas e 28 dias de motor no ar.
import { flags } from '@/app/(portal)/_lib/flags';

let override: boolean | null = null;

export function campanhasPublicasAtivas(): boolean {
  return override ?? flags.marketData;
}

/** Só para testes. */
export function __forcarCampanhasPublicas(v: boolean | null): void {
  override = v;
}

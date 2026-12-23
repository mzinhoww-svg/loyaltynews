// O que vai para os lugares de destaque (Painel do mercado na home e abertura das seções). Regras puras, com teste.
import type { ParPublico } from '@/app/api/_lib/campanhas-publicas';
import type { CampanhaPublica } from './campanhas';

/** Pares com bônus no ar e percentual conhecido, do maior para o menor. Empate: o melhor em relação à própria média. */
export function noArPorBonus<P extends Pick<ParPublico, 'vigente' | 'mediaBonus12m' | 'chave'>>(pares: readonly P[]): P[] {
  const folga = (p: P) => (p.vigente?.bonus ?? 0) - (p.mediaBonus12m ?? 0);
  return pares.filter((p) => p.vigente?.bonus != null)
    .sort((a, b) => b.vigente!.bonus! - a.vigente!.bonus! || folga(b) - folga(a) || a.chave.localeCompare(b.chave));
}

/**
 * Campanhas ativas para o destaque: primeiro as que têm prazo, da que acaba antes para a que acaba depois; as sem data de fim completam,
 * da mais nova para a mais antiga. Um programa de destino aparece uma vez só, para a faixa não virar lista de uma marca.
 * Transferência bonificada fica de fora enquanto houver outra: ela já tem o bloco próprio.
 */
export function emDestaque<C extends Pick<CampanhaPublica, 'status' | 'prazoDias' | 'inicio' | 'tipo' | 'destino' | 'origem' | 'slug'>>(campanhas: readonly C[], n: number): C[] {
  const ordem = campanhas.filter((c) => c.status === 'ativa').sort((a, b) =>
    Number(a.tipo === 'transfer_bonus') - Number(b.tipo === 'transfer_bonus')
    || (a.prazoDias ?? 9999) - (b.prazoDias ?? 9999)
    || b.inicio.localeCompare(a.inicio) || a.slug.localeCompare(b.slug));
  const vistos = new Set<string>();
  const out: C[] = [];
  for (const c of ordem) {
    const p = c.destino?.id ?? c.origem?.id ?? c.slug;
    if (vistos.has(p)) continue;
    vistos.add(p);
    out.push(c);
    if (out.length === n) break;
  }
  return out;
}

/** "6,7 pontos acima da média" (de 12 meses). Sem média, ou igual a ela ao arredondar, não há o que dizer. */
export function distanciaDaMedia(bonus: number, media: number | null): string | null {
  if (media === null) return null;
  const d = Math.round((bonus - media) * 10) / 10;
  if (d === 0) return null;
  const n = Math.abs(d);
  return `${n.toLocaleString('pt-BR')} ${n < 2 ? 'ponto' : 'pontos'} ${d > 0 ? 'acima' : 'abaixo'} da média`;
}

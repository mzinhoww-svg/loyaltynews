import Link from 'next/link';
import type { ParPublico } from '@/app/api/_lib/campanhas-publicas';
import { bonusTxt } from '../_lib/campanhas';
import { nomeCurto } from '../_lib/seo-textos';

/** Histórico dos bônus citados na matéria: um link por par, com a média do próprio par. */
export function BonusDaMateria({ pares }: { pares: readonly ParPublico[] }) {
  if (!pares.length) return null;
  return (
    <aside className="pt-resumo" aria-labelledby="bonus-da-materia" data-testid="bonus-da-materia">
      <h2 id="bonus-da-materia">Bônus de transferência: o histórico</h2>
      {pares.map((p) => (
        <p key={p.slug}>
          <Link href={`/indicadores/transferencias/${p.slug}`}>
            {p.origem ? `Transferência bonificada ${nomeCurto(p.origem)} para ${nomeCurto(p.destino)}` : `Transferência bonificada para ${nomeCurto(p.destino)}`}
          </Link>
          {p.mediaBonus12m !== null && p.campanhas12m > 1 ? `: média de ${bonusTxt(p.mediaBonus12m)} em ${p.campanhas12m} campanhas nos últimos 12 meses.` : null}
        </p>
      ))}
    </aside>
  );
}

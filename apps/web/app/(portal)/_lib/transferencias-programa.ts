// Quem transfere pontos para o programa e para onde ele transfere, tirado dos pares do Market Data (campanhas registradas).
// Puro: valor ausente some da frase ou vira null, nunca palpite.
import type { ParPublico } from '@/app/api/_lib/campanhas-publicas';
import { diaSP } from './dia-sp';
import { nomeCurto } from './seo-textos';

export interface LinhaTransferencia { nome: string; href: string; ultimoBonus: number | null; ultimaEm: string | null; media12m: number | null; campanhas12m: number; noAr: boolean }
export interface TransferenciasDoPrograma { recebe: LinhaTransferencia[]; envia: LinhaTransferencia[]; abertura: string | null }

const bonusTxt = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const dia = (iso: string) => diaSP(iso).split('-').reverse().join('/');

function linha(p: ParPublico, lado: 'origem' | 'destino'): LinhaTransferencia | null {
  const outro = nomeCurto(p[lado]);
  if (!outro || !p.slug) return null;
  return {
    nome: outro, href: `/indicadores/transferencias/${p.slug}`,
    ultimoBonus: p.vigente ? p.vigente.bonus : p.ultima?.bonus ?? null, ultimaEm: p.ultima?.vistaEm ?? null,
    media12m: p.mediaBonus12m, campanhas12m: p.campanhas12m, noAr: Boolean(p.vigente),
  };
}

const ordem = (a: LinhaTransferencia, b: LinhaTransferencia) =>
  Number(b.noAr) - Number(a.noAr) || b.campanhas12m - a.campanhas12m || a.nome.localeCompare(b.nome, 'pt-BR');

export function transferenciasDoPrograma(id: string | null, nome: string, pares: readonly ParPublico[]): TransferenciasDoPrograma | null {
  if (!id) return null;
  const monta = (meu: 'origem' | 'destino', outro: 'origem' | 'destino') =>
    pares.filter((p) => p[meu]?.id === id).map((p) => linha(p, outro)).filter((l): l is LinhaTransferencia => l !== null).sort(ordem);
  const recebe = monta('destino', 'origem');
  const envia = monta('origem', 'destino');
  if (!recebe.length && !envia.length) return null;
  const noAr = recebe.filter((l) => l.noAr);
  const maior = noAr.reduce<number | null>((m, l) => (l.ultimoBonus !== null && (m === null || l.ultimoBonus > m) ? l.ultimoBonus : m), null);
  const recente = recebe.reduce<LinhaTransferencia | null>((m, l) => (l.ultimaEm && (!m?.ultimaEm || l.ultimaEm > m.ultimaEm) ? l : m), null);
  const abertura = !recebe.length ? null
    : noAr.length ? `Há bônus para transferir pontos para ${nome} agora${maior !== null ? `, de até ${bonusTxt(maior)}` : ''}.`
      : `Não há bônus para transferir pontos para ${nome} registrado no ar agora.${recente?.ultimaEm ? ` O último foi registrado em ${dia(recente.ultimaEm)}${recente.ultimoBonus !== null ? `, com até ${bonusTxt(recente.ultimoBonus)}` : ''}.` : ''}`;
  return { recebe, envia, abertura };
}

import type { UnavailableReason } from '../../_lib/types';

const FRASE: Record<UnavailableReason, string> = {
  recurso_desligado: 'Este recurso está desligado nesta versão do portal.',
  sem_item_publicavel: 'O recurso está ligado, mas ainda não há item que possa ser publicado.',
};

/** Por que a lista está indisponível, quando a API diz. Sem motivo (API anterior), nada é afirmado. */
export function Motivo({ motivo }: { motivo?: UnavailableReason }) {
  if (!motivo) return null;
  return <span data-testid="motivo-indisponivel" data-motivo={motivo} style={{ display: 'block' }}>{FRASE[motivo]}</span>;
}
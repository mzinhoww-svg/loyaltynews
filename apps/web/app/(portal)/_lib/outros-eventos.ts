import { comCache } from '@/lib/cache-leitura';
import { comparar, seguintesNoAnel, type Ordem } from './anel';
import { getSource } from './source';
import type { EventItem } from './types';

/** Com 3 seguintes no anel, todo evento da agenda recebe 3 links de outros eventos, além do que vem de /agenda (R3 pede 2). */
export const EVENTOS_NO_BLOCO = 3;

const ordemDosEventos: Ordem<EventItem> = (a, b) => comparar(a.startsAt, b.startsAt) || comparar(a.slug, b.slug);

/** Os próximos eventos depois deste, por data; os últimos do calendário voltam aos mais próximos de hoje. */
export function outrosEventos(atual: EventItem, eventos: readonly EventItem[]): EventItem[] {
  // só o que está no sitemap: eventos validados da agenda pública
  return seguintesNoAnel(eventos.filter((e) => e.status === 'validado').sort(ordemDosEventos), atual, ordemDosEventos, EVENTOS_NO_BLOCO);
}

/** Agenda indisponível = sem bloco. */
export async function lerOutrosEventos(atual: EventItem): Promise<EventItem[]> {
  try {
    const eventos = await comCache('agenda:lista', async () => {
      const r = await getSource().listEvents();
      if (r.unavailable) throw new Error('agenda indisponível'); // exceção não é guardada
      return r.items;
    });
    return outrosEventos(atual, eventos ?? []);
  } catch {
    return [];
  }
}

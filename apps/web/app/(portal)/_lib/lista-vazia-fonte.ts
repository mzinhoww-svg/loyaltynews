// Listas por formato (/flash, /analises, /entrevistas, /opiniao): mesma regra das demais listas vazias, com o total lido da fonte.
import type { Metadata } from 'next';
import { robotsDaLista } from './lista-vazia';
import { getSource } from './source';
import type { ContentType } from './types';

/** Tem matéria do formato? Fonte fora do ar conta como "tem": uma falha passageira nunca tira a página do índice. */
export async function formatoTemMateria(contentType: ContentType): Promise<boolean> {
  const r = await getSource().getLatest({ contentType, pageSize: 1 });
  return Boolean(r.unavailable) || r.total > 0;
}

export const robotsDoTipo = async (contentType: ContentType): Promise<Pick<Metadata, 'robots'>> => robotsDaLista((await formatoTemMateria(contentType)) ? 1 : 0);

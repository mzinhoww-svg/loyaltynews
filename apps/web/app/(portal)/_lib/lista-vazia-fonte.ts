// Listas por formato (/flash, /analises, /entrevistas, /opiniao): mesma regra das demais listas vazias, com o total lido da fonte.
import type { Metadata } from 'next';
import { robotsDaLista } from './lista-vazia';
import { getSource } from './source';
import type { ContentType } from './types';

/** Tem matéria do formato? Fonte fora do ar (`falhou`) conta como "tem": uma falha passageira nunca tira a página do índice. */
export async function lerFormato(contentType: ContentType): Promise<{ tem: boolean; falhou: boolean }> {
  const r = await getSource().getLatest({ contentType, pageSize: 1 });
  const falhou = Boolean(r.unavailable);
  return { tem: falhou || r.total > 0, falhou };
}

export const formatoTemMateria = async (contentType: ContentType): Promise<boolean> => (await lerFormato(contentType)).tem;

export const robotsDoTipo = async (contentType: ContentType): Promise<Pick<Metadata, 'robots'>> => robotsDaLista((await formatoTemMateria(contentType)) ? 1 : 0);

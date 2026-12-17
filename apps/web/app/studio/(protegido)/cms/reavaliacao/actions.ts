'use server';

import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../../_lib/guard';

const BASE = '/studio/cms/reavaliacao';
const ROTULO = { aprovar: 'aprovada(s) para voltar à Fábrica', recusar: 'recusada(s)', monitorar: 'em monitoramento' } as const;

/**
 * Decisão em lote na fila de reavaliação (17/12/2026). Aprovar NÃO publica: a matéria volta à Fábrica, que repete triagem, checagem e
 * revisão dentro do teto diário. Recusar e monitorar só registram. Tudo somente-acréscimo e auditado (vale a decisão mais recente).
 */
export async function decidirReavaliacaoAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'revisor']);
  const decisao = String(fd.get('decisao') ?? '');
  const volta = String(fd.get('volta') ?? '');
  const destino = volta.startsWith('?') ? `${BASE}${volta}` : BASE;
  const sep = destino.includes('?') ? '&' : '?';
  const ids = fd.getAll('ids').filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 100);
  const motivo = String(fd.get('motivo') ?? '').trim();
  if (decisao !== 'aprovar' && decisao !== 'recusar' && decisao !== 'monitorar') redirect(`${destino}${sep}tipo=err&aviso=${encodeURIComponent('Escolha aprovar, monitorar ou recusar.')}`);
  if (!ids.length) redirect(`${destino}${sep}tipo=err&aviso=${encodeURIComponent('Marque ao menos uma matéria.')}`);
  const r = await api.editorial.decidirReavaliacao({ articleIds: ids, decisao: decisao as 'aprovar' | 'recusar' | 'monitorar', ...(motivo ? { motivo } : {}) });
  const msg = ehErro(r) ? mensagemErro(r) : `${r.body.registradas} matéria(s) ${ROTULO[decisao as keyof typeof ROTULO]}.`;
  redirect(`${destino}${sep}tipo=${ehErro(r) ? 'err' : 'ok'}&aviso=${encodeURIComponent(msg)}`);
}

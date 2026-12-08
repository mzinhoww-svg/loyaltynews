'use server';

// Rótulo do editor sobre um contra-ataque (POST /api/studio/radar/rotulos): RBAC (entidades:update) e auditoria são os da API.
import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../_lib/guard';
import { texto } from '../../_lib/flash';

const ESCRITA = ['admin', 'editor_chefe', 'editor'] as const;
const ID = /^[0-9a-f]{16}$/;

function voltar(fd: FormData, ok: boolean, msg: string): never {
  const q = new URLSearchParams({ tipo: ok ? 'ok' : 'err', aviso: msg });
  const mes = texto(fd, 'mes'), visao = texto(fd, 'visao');
  if (/^\d{4}-\d{2}$/.test(mes)) q.set('mes', mes);
  if (['neutra', 'latam', 'gol', 'azul'].includes(visao)) q.set('visao', visao);
  redirect(`/studio/radar?${q.toString()}#contra-ataques`);
}

export async function rotularAction(fd: FormData): Promise<void> {
  await requireStudio(ESCRITA);
  const triggerId = texto(fd, 'gatilho'), responseId = texto(fd, 'resposta'), decisao = texto(fd, 'decisao');
  if (!ID.test(triggerId) || !ID.test(responseId) || !['sim', 'nao'].includes(decisao)) voltar(fd, false, 'Rótulo inválido.');
  const r = await api.radar.rotular({ triggerId, responseId, tactical: decisao === 'sim' });
  if (ehErro(r)) voltar(fd, false, mensagemErro(r));
  voltar(fd, true, decisao === 'sim' ? 'Contra-ataque confirmado. O motor já usa este rótulo.' : 'Par descartado. O motor já usa este rótulo.');
}

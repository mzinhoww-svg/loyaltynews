'use server';

// Paridade padrão de um par (POST /api/studio/radar/paridades): RBAC (entidades:update) e auditoria são os da API.
import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../../_lib/guard';
import { texto } from '../../../_lib/flash';

const ESCRITA = ['admin', 'editor_chefe', 'editor'] as const;

function voltar(ok: boolean, msg: string): never {
  redirect(`/studio/radar/produtos?${new URLSearchParams({ tipo: ok ? 'ok' : 'err', aviso: msg }).toString()}`);
}

export async function paridadeAction(fd: FormData): Promise<void> {
  await requireStudio(ESCRITA);
  const origin = texto(fd, 'origem'), destination = texto(fd, 'destino');
  const remover = texto(fd, 'acao') === 'remover';
  const pointsFrom = Number(texto(fd, 'pontos')), milesTo = Number(texto(fd, 'milhas'));
  const sourceUrl = texto(fd, 'fonte'), note = texto(fd, 'nota');
  if (!remover && (!Number.isInteger(pointsFrom) || !Number.isInteger(milesTo) || !sourceUrl.startsWith('https://'))) voltar(false, 'Informe pontos, milhas e o link https da fonte.');
  const r = await api.radar.paridade(remover ? { origin, destination, remover: true } : { origin, destination, pointsFrom, milesTo, sourceUrl, ...(note ? { note } : {}) });
  if (ehErro(r)) voltar(false, mensagemErro(r));
  voltar(true, remover ? 'Paridade removida.' : 'Paridade gravada. O mapa já mostra.');
}

export async function alertaVistoAction(fd: FormData): Promise<void> {
  await requireStudio(ESCRITA);
  const campaignId = texto(fd, 'campanha');
  if (!campaignId || campaignId.length > 80) voltar(false, 'Alerta inválido.');
  const r = await api.radar.alertaVisto({ campaignId });
  if (ehErro(r)) voltar(false, mensagemErro(r));
  voltar(true, 'Alerta marcado como visto.');
}

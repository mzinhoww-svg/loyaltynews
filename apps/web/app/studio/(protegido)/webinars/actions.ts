'use server';

import { redirect } from 'next/navigation';
import { apiWebinars, deLocalSP } from '@/lib/studio/rotas-webinars';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

// LN 2027, Fase 4: ações do módulo Webinars. Publicar (sair de rascunho) é conferido na API (webinars:publish).
const BASE = '/studio/webinars';
const ESCREVEM = ['admin', 'editor_chefe', 'editor', 'comercial'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });
const doWebinar = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

function campos(fd: FormData) {
  return {
    titulo: texto(fd, 'titulo'),
    slug: texto(fd, 'slug'),
    descricao: texto(fd, 'descricao'),
    inicio: deLocalSP(texto(fd, 'inicio')) ?? texto(fd, 'inicio'),
    duracaoMin: Number(texto(fd, 'duracaoMin') || 0),
    patrocinadorBrandId: texto(fd, 'patrocinadorBrandId') || null,
    urlTransmissao: texto(fd, 'urlTransmissao') || null,
    urlGravacao: texto(fd, 'urlGravacao') || null,
  };
}

export async function criarWebinarAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCREVEM]);
  const r = await apiWebinars.criar(campos(fd));
  if (ehErro(r)) voltar(`${BASE}/novo`, falha(r), '');
  redirect(`${doWebinar(r.body.data.id)}?tipo=ok&aviso=${encodeURIComponent('Rascunho criado. A chefia publica quando estiver pronto.')}`);
}

export async function editarWebinarAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCREVEM]);
  const id = texto(fd, 'id');
  const r = await apiWebinars.editar(id, campos(fd));
  voltar(doWebinar(id), ehErro(r) ? falha(r) : { ok: true }, 'Webinar salvo.');
}

const AVISO_STATUS: Record<string, string> = {
  rascunho: 'Webinar voltou para rascunho e saiu do site.', agendado: 'Webinar publicado como agendado.', ao_vivo: 'Webinar marcado como ao vivo.',
  gravado: 'Webinar marcado como gravado: vai para a seção Gravados.', cancelado: 'Webinar cancelado: saiu da lista e não aceita inscrição.',
};

export async function statusWebinarAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCREVEM]);
  const id = texto(fd, 'id');
  const status = texto(fd, 'status');
  const r = await apiWebinars.editar(id, { status });
  voltar(doWebinar(id), ehErro(r) ? falha(r) : { ok: true }, AVISO_STATUS[status] ?? 'Feito.');
}

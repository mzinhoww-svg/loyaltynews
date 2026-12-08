'use server';

// Despublicação pelo módulo Publicações (L-14): a MESMA rota e as mesmas regras do CMS (POST /api/materias/{id}/transicao, para = despublicado,
// nota obrigatória e versão vista). Editor-chefe ou admin: exigido aqui e de novo pela rota (sessão, MFA e materias:publish).
import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { PAPEIS_DESPUBLICAR, executarDespublicacao } from '@/lib/studio/cms/despublicar';
import { requireStudio } from '../../_lib/guard';
import { texto } from '../../_lib/flash';

export async function despublicarPublicacaoAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_DESPUBLICAR);
  const id = texto(fd, 'id');
  const r = await executarDespublicacao({ confirmar: texto(fd, 'confirmar'), nota: texto(fd, 'nota'), versao: Number(texto(fd, 'versao')) }, (corpo) => api.materias.transicao(id, corpo));
  // com erro a confirmação continua aberta; a nota nunca vai para a URL
  const q = new URLSearchParams({ ...(r.ok ? {} : { despublicar: '1', n: String(Date.now()) }), tipo: r.ok ? 'ok' : 'err', aviso: r.mensagem });
  redirect(`/studio/publicacoes/${encodeURIComponent(id)}?${q}`);
}

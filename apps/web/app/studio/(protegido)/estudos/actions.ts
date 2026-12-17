'use server';

import { redirect } from 'next/navigation';
import { apiEstudos } from '@/lib/studio/rotas-estudos';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { slugDe } from '@/lib/ln/programas';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

const BASE = '/studio/estudos';
const ESCRITA = ['admin', 'editor_chefe', 'editor'] as const;
const CHEFIA = ['admin', 'editor_chefe'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });
const doEstudo = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
const temArquivo = (f: FormDataEntryValue | null): f is File => f instanceof File && f.size > 0;

export async function criarEstudoAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const arquivo = fd.get('arquivo');
  if (!temArquivo(arquivo)) voltar(`${BASE}/novo`, { ok: false, erros: ['Escolha o PDF do estudo.'] }, '');
  const titulo = texto(fd, 'titulo');
  const form = new FormData();
  form.set('titulo', titulo);
  form.set('slug', texto(fd, 'slug') || slugDe(titulo));
  form.set('resumo', texto(fd, 'resumo'));
  form.set('acesso', texto(fd, 'acesso') || 'aberto_com_cadastro');
  form.set('patrocinadorBrandId', texto(fd, 'patrocinadorBrandId'));
  form.set('arquivo', arquivo as File);
  const r = await apiEstudos.criar(form);
  if (ehErro(r)) voltar(`${BASE}/novo`, falha(r), '');
  redirect(`${doEstudo(r.body.data.id)}?tipo=ok&aviso=${encodeURIComponent('Estudo salvo como rascunho. A chefia publica quando estiver pronto.')}`);
}

export async function editarEstudoAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const r = await apiEstudos.editar(id, {
    titulo: texto(fd, 'titulo'), slug: texto(fd, 'slug'), resumo: texto(fd, 'resumo'), acesso: texto(fd, 'acesso'),
    patrocinadorBrandId: texto(fd, 'patrocinadorBrandId') || null,
  });
  voltar(doEstudo(id), ehErro(r) ? falha(r) : { ok: true }, 'Dados do estudo salvos.');
}

export async function trocarArquivoAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const arquivo = fd.get('arquivo');
  if (!temArquivo(arquivo)) voltar(doEstudo(id), { ok: false, erros: ['Escolha o novo PDF.'] }, '');
  const form = new FormData();
  form.set('arquivo', arquivo as File);
  const r = await apiEstudos.trocarArquivo(id, form);
  voltar(doEstudo(id), ehErro(r) ? falha(r) : { ok: true }, 'PDF trocado. Os próximos downloads já recebem o arquivo novo.');
}

const AVISO: Record<string, string> = {
  publicado: 'Estudo publicado. Já aparece em /pro/estudos.', despublicado: 'Estudo despublicado. Saiu do site e o download parou.', rascunho: 'Estudo voltou a rascunho.',
};

export async function mudarStatusAction(fd: FormData): Promise<void> {
  const para = texto(fd, 'para');
  await requireStudio(para === 'rascunho' ? [...ESCRITA] : [...CHEFIA]);
  const id = texto(fd, 'id');
  const r = await apiEstudos.editar(id, { status: para });
  voltar(doEstudo(id), ehErro(r) ? falha(r) : { ok: true }, AVISO[para] ?? 'Feito.');
}

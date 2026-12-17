'use server';

import { redirect } from 'next/navigation';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { slugDe } from '@/lib/ln/programas';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

const BASE = '/studio/programas';
const ESCRITA = ['admin', 'editor_chefe', 'editor'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });
const opc = (fd: FormData, k: string) => (fd.has(k) ? texto(fd, k) || null : undefined);

export async function criarProgramaAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const nome = texto(fd, 'nome');
  const r = await apiLn.programas.criar({ nome, slug: texto(fd, 'slug') || slugDe(nome), tipo: texto(fd, 'tipo') });
  if (ehErro(r)) voltar(BASE, falha(r), '');
  redirect(`${BASE}/${r.body.data.id}?tipo=ok&aviso=${encodeURIComponent('Programa criado como rascunho.')}`);
}

/** Conteúdo do formulário de edição → corpo do PATCH (só os campos presentes no formulário). */
function corpoDe(fd: FormData) {
  const clube = texto(fd, 'temClube');
  return Object.fromEntries(Object.entries({
    nome: fd.has('nome') ? texto(fd, 'nome') : undefined,
    tipo: fd.has('tipo') ? texto(fd, 'tipo') : undefined,
    brandId: fd.has('brandId') ? texto(fd, 'brandId') || null : undefined,
    motorId: fd.has('motorId') ? texto(fd, 'motorId') || null : undefined,
    empresa: opc(fd, 'empresa'), site: opc(fd, 'site'), resumo: opc(fd, 'resumo'),
    temClube: fd.has('temClube') ? (clube === 'sim' ? true : clube === 'nao' ? false : null) : undefined,
    nomeClube: opc(fd, 'nomeClube'),
    niveis: fd.has('niveis') ? texto(fd, 'niveis').split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    parceiros: fd.has('parceirosEnviado') ? fd.getAll('parceiros').map(String) : undefined,
    acumulo: opc(fd, 'acumulo'), resgate: opc(fd, 'resgate'), validade: opc(fd, 'validade'), observacoes: opc(fd, 'observacoes'),
  }).filter(([, v]) => v !== undefined));
}

/** Autosave (chamado pelo formulário a cada pausa na digitação) e botão "Salvar rascunho". */
export async function salvarProgramaAction(fd: FormData): Promise<{ ok: boolean; mensagem: string }> {
  await requireStudio([...ESCRITA]);
  const r = await apiLn.programas.editar(texto(fd, 'id'), corpoDe(fd));
  if (ehErro(r)) return { ok: false, mensagem: mensagemErro(r) };
  const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(r.body.data.salvoEm));
  return { ok: true, mensagem: `Rascunho salvo às ${hora}.` };
}

export async function salvarESairAction(fd: FormData): Promise<void> {
  const r = await salvarProgramaAction(fd);
  voltar(`${BASE}/${texto(fd, 'id')}`, r.ok ? { ok: true } : { ok: false, erros: [r.mensagem] }, r.mensagem);
}

export async function adicionarFonteAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const r = await apiLn.programas.adicionarFonte(id, { bloco: texto(fd, 'bloco'), url: texto(fd, 'url'), titulo: texto(fd, 'titulo'), observacao: texto(fd, 'observacao') || null });
  voltar(`${BASE}/${id}`, ehErro(r) ? falha(r) : { ok: true }, 'Fonte adicionada ao bloco.');
}

export async function removerFonteAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const r = await apiLn.programas.removerFonte(id, texto(fd, 'fonte'), texto(fd, 'bloco'));
  voltar(`${BASE}/${id}`, ehErro(r) ? falha(r) : { ok: true }, 'Fonte removida do bloco.');
}

const AVISO_TRANSICAO: Record<string, string> = {
  em_revisao: 'Enviado para revisão da chefia.', publicado: 'Publicado. A página pública já mostra esta versão.', rascunho: 'Devolvido ao redator com o comentário.',
  despublicado: 'Despublicado. O programa saiu do site.',
};

export async function transitarProgramaAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'editor']);
  const id = texto(fd, 'id');
  const para = texto(fd, 'para');
  const r = await apiLn.programas.transitar(id, { para, comentario: texto(fd, 'comentario') || null });
  voltar(`${BASE}/${id}`, ehErro(r) ? falha(r) : { ok: true }, AVISO_TRANSICAO[para] ?? 'Feito.');
}

export async function criarMudancaAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const r = await apiLn.programas.criarMudanca(id, {
    data: texto(fd, 'data'), categoria: texto(fd, 'categoria'), resumo: texto(fd, 'resumo'), fonteUrl: texto(fd, 'fonteUrl'), fonteTitulo: texto(fd, 'fonteTitulo'),
    noticiaId: texto(fd, 'noticiaId') || null,
  });
  const msg = !ehErro(r) && r.body.data.status === 'publicado' ? 'Mudança registrada e publicada.' : 'Mudança registrada. Aguarda a chefia para aparecer no site.';
  voltar(`${BASE}/${id}?aba=historico`, ehErro(r) ? falha(r) : { ok: true }, msg);
}

export async function transitarMudancaAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe']);
  const id = texto(fd, 'id');
  const r = await apiLn.programas.transitarMudanca(id, texto(fd, 'mudanca'), { para: texto(fd, 'para') });
  voltar(`${BASE}/${id}?aba=historico`, ehErro(r) ? falha(r) : { ok: true }, 'Mudança atualizada.');
}

export async function definirNoticiasAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const r = await apiLn.programas.definirNoticias(id, { noticias: fd.getAll('noticias').map(String) });
  voltar(`${BASE}/${id}?aba=noticias`, ehErro(r) ? falha(r) : { ok: true }, 'Notícias ligadas atualizadas.');
}

'use server';
// LN 2027, Fase 5 (flag lnPro): ações do módulo Fornecedores. Todas passam pelas rotas da API (RBAC, validação e auditoria).
import { redirect } from 'next/navigation';
import { apiFornecedores } from '@/lib/studio/rotas-fornecedores';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { MAX_CASES } from '@/app/api/_lib/ln-fornecedores';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

const BASE = '/studio/fornecedores';
const ESCRITA = ['admin', 'editor_chefe', 'editor', 'comercial'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });

/** Campos do formulário → corpo da API. Casos vazios são ignorados; checkboxes só contam quando o formulário os enviou. */
function corpoDe(fd: FormData) {
  const cases = Array.from({ length: MAX_CASES }, (_, i) => ({ titulo: texto(fd, `case_titulo_${i}`), resumo: texto(fd, `case_resumo_${i}`), url: texto(fd, `case_url_${i}`) || null }))
    .filter((c) => c.titulo || c.resumo || c.url);
  return {
    brandId: texto(fd, 'brandId'),
    slug: texto(fd, 'slug'),
    descricao: texto(fd, 'descricao'),
    solucoes: fd.getAll('solucoes').map(String),
    cases,
    site: texto(fd, 'site') || null,
    destaquePago: fd.get('destaquePago') === 'on',
  };
}

export async function criarFornecedorAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const corpo = corpoDe(fd);
  if (!corpo.slug) {
    // endereço vazio: usa o da marca escolhida
    const l = await apiFornecedores.listar();
    corpo.slug = ehErro(l) ? '' : l.body.data.marcas.find((m) => m.id === corpo.brandId)?.slug ?? '';
  }
  const r = await apiFornecedores.criar(corpo);
  if (ehErro(r)) voltar(`${BASE}?novo=1#novo-fornecedor`, falha(r), '');
  redirect(`${BASE}/${r.body.data.id}?tipo=ok&aviso=${encodeURIComponent('Fornecedor criado como rascunho.')}`);
}

export async function salvarFornecedorAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const r = await apiFornecedores.editar(id, corpoDe(fd));
  voltar(`${BASE}/${id}`, ehErro(r) ? falha(r) : { ok: true }, 'Alterações salvas.');
}

const AVISO: Record<string, string> = {
  publicado: 'Publicado. O fornecedor já aparece no diretório.',
  despublicado: 'Despublicado. O fornecedor saiu do diretório.',
  rascunho: 'Voltou a rascunho.',
};

export async function transitarFornecedorAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const para = texto(fd, 'para');
  const r = await apiFornecedores.transitar(id, { para });
  voltar(`${BASE}/${id}`, ehErro(r) ? falha(r) : { ok: true }, AVISO[para] ?? 'Feito.');
}

export async function excluirFornecedorAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe']);
  const id = texto(fd, 'id');
  const r = await apiFornecedores.excluir(id);
  if (ehErro(r)) voltar(`${BASE}/${id}`, falha(r), '');
  voltar(BASE, { ok: true }, 'Rascunho excluído.');
}

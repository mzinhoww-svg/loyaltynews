'use server';

// Cadastro de cliente do piloto (POST /api/studio/radar/clientes): RBAC (entidades:update) e auditoria são os da API.
import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../../_lib/guard';
import { texto } from '../../../_lib/flash';
import { SITE_URL } from '../../../../(portal)/_lib/site';

const ESCRITA = ['admin', 'editor_chefe', 'editor'] as const;

function voltar(ok: boolean, msg: string, id?: string): never {
  const q = new URLSearchParams({ tipo: ok ? 'ok' : 'err', aviso: msg }).toString();
  redirect(id ? `/studio/radar/clientes/${id}?${q}` : `/studio/radar/clientes?${q}`);
}

export async function salvarClienteAction(fd: FormData): Promise<void> {
  await requireStudio(ESCRITA);
  const id = texto(fd, 'id') || undefined;
  const nome = texto(fd, 'nome');
  const programas = fd.getAll('programas').filter((x): x is string => typeof x === 'string');
  const concorrentes = fd.getAll('concorrentes').filter((x): x is string => typeof x === 'string');
  const ativo = texto(fd, 'ativo') !== 'nao';
  if (nome.length < 2 || !programas.length || !concorrentes.length) voltar(false, 'Informe o nome, ao menos um programa próprio e um concorrente.', id);
  const r = await api.radar.salvarCliente({ ...(id ? { id } : {}), nome, programas, concorrentes, ativo });
  if (ehErro(r)) voltar(false, mensagemErro(r), id);
  voltar(true, 'Cliente salvo. Briefing e painel recalculados.', r.body.data.id);
}

/** Resultado da ação do link do assinante, mostrado no próprio cartão. O endereço completo só existe nesta resposta. */
export interface ResultadoAcesso { ok: boolean; mensagem: string; link?: string; acesso?: { criadoEm: string; expiraEm: string } | null }

/**
 * Gera ou revoga o link do assinante NO LUGAR (useActionState): o endereço com o token nunca passa por URL, aviso de redirecionamento
 * ou log; aparece uma vez na tela de quem gerou. RBAC (entidades:update) e auditoria são os da API.
 */
export async function acessoClienteAction(_anterior: ResultadoAcesso | null, fd: FormData): Promise<ResultadoAcesso> {
  await requireStudio(ESCRITA);
  const id = texto(fd, 'id');
  if (texto(fd, 'op') === 'revogar') {
    const r = await api.radar.acessoCliente(id, { acao: 'revogar' });
    return ehErro(r) ? { ok: false, mensagem: mensagemErro(r) } : { ok: true, mensagem: 'Link revogado. Quem tinha o endereço não entra mais.', acesso: null };
  }
  const dias = Number(texto(fd, 'dias'));
  if (!Number.isInteger(dias) || dias < 1 || dias > 366) return { ok: false, mensagem: 'A validade vai de 1 a 366 dias.' };
  const r = await api.radar.acessoCliente(id, { acao: 'gerar', dias });
  if (ehErro(r)) return { ok: false, mensagem: mensagemErro(r) };
  const d = r.body.data;
  return {
    ok: true,
    mensagem: 'Link gerado. Copie agora: ele não aparece de novo. O link anterior, se havia, deixou de valer.',
    link: `${SITE_URL}${d.caminho}`,
    acesso: { criadoEm: new Date().toISOString(), expiraEm: d.expiraEm! },
  };
}

'use server';

// Cadastro de cliente do piloto (POST /api/studio/radar/clientes): RBAC (entidades:update) e auditoria são os da API.
import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../../_lib/guard';
import { texto } from '../../../_lib/flash';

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

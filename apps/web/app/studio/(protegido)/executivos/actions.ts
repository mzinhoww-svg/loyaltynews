'use server';

// Revisão do sinal mensal de troca de empresa (DP-138). A decisão é da rota do Backend (entidades:update, auditada);
// confirmar NÃO cria Move: a troca entra pela fila de cargos com fonte, como qualquer outro cargo.
import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../_lib/guard';
import { texto } from '../../_lib/flash';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function revisarSinalAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'editor']);
  const pessoa = texto(fd, 'pessoa');
  const status = texto(fd, 'status') === 'confirmado' ? 'confirmado' : 'descartado';
  const r = await api.intelligence.revisarSinalExecutivo(texto(fd, 'id'), status);
  const msg = ehErro(r) ? mensagemErro(r) : status === 'confirmado' ? 'Sinal confirmado. Registre o novo cargo com a fonte na fila de cargos.' : 'Sinal descartado.';
  const q = new URLSearchParams({ tipo: ehErro(r) ? 'err' : 'ok', aviso: msg });
  redirect(UUID.test(pessoa) ? `/studio/executivos/${pessoa}?${q}` : `/studio/executivos?${q}`);
}

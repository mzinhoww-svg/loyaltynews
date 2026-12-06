'use server';

// Retirada de item coletado pelo Studio (L-15): POST /api/studio/editorial/collected/withdraw, a mesma função de domínio do comando do operador.
// Chefia (admin, editor-chefe): exigido aqui e de novo pela rota (sessão, MFA, materias:publish e collected.withdraw). A rota audita.
import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { PAPEIS_RETIRADA, interpretarRetirada, pedidoDeRetirada } from '@/lib/studio/retirada-view';
import { requireStudio } from '../../../_lib/guard';
import { texto } from '../../../_lib/flash';

const PAGINA = '/studio/fontes/retirada';

function voltar(ok: boolean, aviso: string, extra: Record<string, string> = {}): never {
  // o motivo digitado nunca vai para a URL
  redirect(`${PAGINA}?${new URLSearchParams({ ...extra, tipo: ok ? 'ok' : 'err', aviso })}`);
}

async function enviar(fd: FormData, confirmar: boolean): Promise<never> {
  await requireStudio(PAPEIS_RETIRADA);
  const alvo = texto(fd, 'alvo');
  const valor = texto(fd, 'valor');
  const p = pedidoDeRetirada({ tipo: alvo, valor, confirmar, confirmo: texto(fd, 'confirmo'), motivo: texto(fd, 'motivo') });
  const manter: Record<string, string> = alvo === 'fonte' || alvo === 'url' ? { alvo, valor: valor.slice(0, 2048) } : {};
  if (!p.ok) voltar(false, p.erro, manter);
  const r = interpretarRetirada(await api.editorial.retirarColetado(p.corpo));
  // depois da simulação com itens, a página abre o passo de confirmação; depois da retirada, volta limpa
  voltar(r.ok, r.mensagem, !confirmar && r.ok && (r.itens ?? 0) > 0 ? { ...manter, simulado: String(r.itens) } : confirmar && r.ok ? {} : manter);
}

export async function simularRetiradaAction(fd: FormData): Promise<void> {
  await enviar(fd, false);
}

export async function retirarColetadoAction(fd: FormData): Promise<void> {
  await enviar(fd, true);
}

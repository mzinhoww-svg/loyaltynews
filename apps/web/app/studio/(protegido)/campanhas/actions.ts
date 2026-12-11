'use server';

import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { AVISO_VENDA_DESLIGADA_TELA, PAPEIS_APROVACAO, PAPEIS_COMERCIAIS, vendaLiberadaNoAmbiente } from '@/lib/studio/comercial';
import { requireStudio } from '../../_lib/guard';
import { readImageInfo } from '@/app/api/_lib/commercial/creative-file';
import { conferirDimensao, ehDispositivo } from '@/lib/studio/criativo-dispositivo';
import { texto, voltar } from '../../_lib/flash';

export async function criarCampanhaAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_COMERCIAIS);
  const r = await api.comercial.criarCampanha({
    name: texto(fd, 'nome'),
    accountId: texto(fd, 'conta'),
    formatId: texto(fd, 'formato'),
    startDate: texto(fd, 'inicio'),
    endDate: texto(fd, 'fim'),
    sponsoredLabel: fd.get('rotulo') === 'on',
  });
  if (ehErro(r)) return voltar('/studio/campanhas', { ok: false, erros: [mensagemErro(r)] }, '');
  const id = (r.body as { id: string }).id;
  redirect(`/studio/campanhas/${encodeURIComponent(id)}?tipo=ok&aviso=${encodeURIComponent('Campanha criada em rascunho.')}`);
}

export async function transicaoAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_COMERCIAIS);
  const id = texto(fd, 'id');
  const para = texto(fd, 'para');
  // DP-43: aprovar a campanha é do proprietário (admin)
  if (para === 'approved') await requireStudio(PAPEIS_APROVACAO);
  // DP-43 por ambiente: aprovar e ativar só onde a venda está liberada (staging)
  if ((para === 'approved' || para === 'active') && !vendaLiberadaNoAmbiente()) return voltar(`/studio/campanhas/${encodeURIComponent(id)}`, { ok: false, erros: [AVISO_VENDA_DESLIGADA_TELA] }, '');
  // 'reserved' exige as reservas da campanha: o domínio confere que existem, não estão canceladas e são desta campanha
  let reservationIds: string[] | undefined;
  if (para === 'reserved') {
    const d = await api.comercial.campanha(id);
    if (ehErro(d)) return voltar(`/studio/campanhas/${encodeURIComponent(id)}`, { ok: false, erros: [mensagemErro(d)] }, '');
    reservationIds = ((d.body as { reservations?: { id: string; status: string }[] }).reservations ?? []).filter((x) => x.status !== 'cancelled').map((x) => x.id);
  }
  const r = await api.comercial.transicaoCampanha({ campaignId: id, to: para, ...(reservationIds ? { reservationIds } : {}), ...(texto(fd, 'nota') ? { note: texto(fd, 'nota') } : {}) });
  voltarCampanha(id, r, 'Estado da campanha atualizado.');
}

/**
 * Volta à campanha com o aviso. Na recusa do domínio, leva também o CÓDIGO do erro (ex.: NO_CONFIRMED_RESERVATION) em `codigo`, só letras
 * maiúsculas, dígitos e "_": a tela o expõe em `data-erro-codigo` (para teste e suporte), sem mostrar nome técnico à pessoa.
 */
function voltarCampanha(id: string, r: Parameters<typeof ehErro>[0], ok: string): never {
  const caminho = `/studio/campanhas/${encodeURIComponent(id)}`;
  if (!ehErro(r)) return voltar(caminho, { ok: true }, ok);
  const codigo = (r.body as { error?: { code?: unknown } } | null)?.error?.code;
  const q = typeof codigo === 'string' && /^[A-Z0-9_]{1,60}$/.test(codigo) ? `&codigo=${codigo}` : '';
  redirect(`${caminho}?tipo=err&aviso=${encodeURIComponent(mensagemErro(r))}${q}`);
}

/** Posição da campanha: pré-reserva (held). Confirmar é venda e exige a flag adServerVendas (o domínio recusa sem ela). */
export async function reservarPosicaoAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_COMERCIAIS);
  const id = texto(fd, 'id');
  const r = await api.comercial.reservar({
    campaignId: id,
    accountId: texto(fd, 'conta'),
    positionId: texto(fd, 'posicao'),
    startDate: texto(fd, 'inicio'),
    endDate: texto(fd, 'fim'),
    confirm: fd.get('confirmar') === 'on' && vendaLiberadaNoAmbiente(), // em produção, sempre pré-reserva (DP-43)
  });
  voltarCampanha(id, r, 'Posição reservada.');
}

export async function cancelarReservaAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_COMERCIAIS);
  voltarCampanha(texto(fd, 'id'), await api.comercial.cancelarReserva(texto(fd, 'reserva')), 'Reserva cancelada.');
}

/** Criativo novo (ainda sem arquivo): posição, período, alt, anunciante e destino. Nasce não aprovado. */
export async function adicionarCriativoAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_COMERCIAIS);
  const id = texto(fd, 'id');
  const opc = (k: string, campo: string) => (texto(fd, k) ? { [campo]: texto(fd, k) } : {});
  const r = await api.comercial.adicionarCriativo({
    campaignId: id,
    positionId: texto(fd, 'posicao'),
    startDate: texto(fd, 'inicio'),
    endDate: texto(fd, 'fim'),
    ...opc('alt', 'altText'),
    ...opc('destino', 'destinationUrl'),
    ...opc('anunciante', 'advertiserName'),
  });
  voltarCampanha(id, r, 'Criativo adicionado (não aprovado).');
}

/** Arquivo do criativo: tipo, dimensões, peso e hash medidos no servidor; trocar o arquivo revoga a aprovação. */
export async function enviarArquivoCriativoAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_COMERCIAIS);
  const id = texto(fd, 'id');
  const arquivo = fd.get('arquivo');
  if (!(arquivo instanceof File) || arquivo.size === 0) return voltar(`/studio/campanhas/${encodeURIComponent(id)}`, { ok: false, erros: ['Escolha o arquivo do criativo.'] }, '');
  // desktop ou mobile: o arquivo é medido aqui no servidor (cabeçalho da imagem) e recusado se não for a dimensão desse dispositivo na posição;
  // a rota de upload mede de novo e o domínio valida (essa é a regra que vale)
  const dispositivo = texto(fd, 'dispositivo');
  if (!ehDispositivo(dispositivo)) return voltar(`/studio/campanhas/${encodeURIComponent(id)}`, { ok: false, erros: ['Escolha se o arquivo é desktop ou mobile.'] }, '');
  const info = readImageInfo(new Uint8Array(await arquivo.arrayBuffer()));
  if (!info) return voltar(`/studio/campanhas/${encodeURIComponent(id)}`, { ok: false, erros: ['Só JPEG, PNG ou GIF íntegros.'] }, '');
  const recusa = conferirDimensao(texto(fd, 'posicao'), dispositivo, info.width, info.height);
  if (recusa) return voltar(`/studio/campanhas/${encodeURIComponent(id)}`, { ok: false, erros: [recusa] }, '');
  const form = new FormData();
  form.set('creativeId', texto(fd, 'criativo'));
  form.set('arquivo', arquivo);
  voltarCampanha(id, await api.comercial.enviarArquivoCriativo(form), 'Arquivo do criativo enviado (precisa aprovar de novo).');
}

export async function aprovarCriativoAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_APROVACAO); // DP-43: cada imagem é aprovada pelo proprietário (admin)
  if (!vendaLiberadaNoAmbiente()) return voltar(`/studio/campanhas/${encodeURIComponent(texto(fd, 'id'))}`, { ok: false, erros: [AVISO_VENDA_DESLIGADA_TELA] }, '');
  voltarCampanha(texto(fd, 'id'), await api.comercial.aprovarCriativo(texto(fd, 'criativo')), 'Criativo aprovado.');
}

/** Posições da campanha (checkboxes). O domínio recusa fora de rascunho, posição não configurada ou formato indisponível. */
export async function definirPosicoesAction(fd: FormData): Promise<void> {
  await requireStudio(PAPEIS_COMERCIAIS);
  const id = texto(fd, 'id');
  const ids = fd.getAll('posicoes').filter((v): v is string => typeof v === 'string' && v.length > 0);
  voltarCampanha(id, await api.comercial.definirPosicoes(id, ids), 'Posições da campanha atualizadas.');
}

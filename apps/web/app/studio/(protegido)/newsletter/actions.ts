'use server';

import { redirect } from 'next/navigation';
import { apiLn, type EdicaoApi } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import type { BlocoEmail } from '@/lib/ln/emails';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

// LN 2027, Fase 3: ações do Studio > Newsletter. As regras finas (comercial só no patrocínio; redação não mexe no patrocínio) são da API.
const BASE = '/studio/newsletter';
const QUEM = ['admin', 'editor_chefe', 'editor', 'comercial'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });
const daEdicao = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export async function novaEdicaoAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'editor']);
  const r = await apiLn.newsletter.criar({ newsletter: texto(fd, 'newsletter') });
  if (ehErro(r)) voltar(BASE, falha(r), '');
  redirect(`${daEdicao(r.body.data.id)}?tipo=ok&aviso=${encodeURIComponent('Edição criada com os blocos da base.')}`);
}

async function blocosAtuais(id: string): Promise<EdicaoApi | null> {
  const r = await apiLn.newsletter.obter(id);
  return ehErro(r) ? null : r.body.data.edicao;
}

export async function cabecalhoAction(fd: FormData): Promise<void> {
  await requireStudio([...QUEM]);
  const id = texto(fd, 'id');
  const r = await apiLn.newsletter.editar(id, { assunto: texto(fd, 'assunto'), preCabecalho: texto(fd, 'preCabecalho') });
  voltar(daEdicao(id), ehErro(r) ? falha(r) : { ok: true }, 'Assunto salvo.');
}

export async function moverBlocoAction(fd: FormData): Promise<void> {
  await requireStudio([...QUEM]);
  const id = texto(fd, 'id');
  const i = Number(texto(fd, 'indice'));
  const acao = texto(fd, 'acao');
  const e = await blocosAtuais(id);
  if (!e) voltar(daEdicao(id), { ok: false, erros: ['Edição não encontrada.'] }, '');
  const bs = [...e!.blocos];
  if (acao === 'remover') bs.splice(i, 1);
  else {
    const j = acao === 'subir' ? i - 1 : i + 1;
    if (j < 0 || j >= bs.length) voltar(daEdicao(id), { ok: true }, 'Nada a mover.');
    [bs[i], bs[j]] = [bs[j]!, bs[i]!];
  }
  const r = await apiLn.newsletter.editar(id, { blocos: bs });
  voltar(daEdicao(id), ehErro(r) ? falha(r) : { ok: true }, acao === 'remover' ? 'Bloco removido.' : 'Ordem salva.');
}

export async function adicionarBlocoAction(fd: FormData): Promise<void> {
  await requireStudio([...QUEM]);
  const id = texto(fd, 'id');
  const tipo = texto(fd, 'tipo');
  const e = await blocosAtuais(id);
  if (!e) voltar(daEdicao(id), { ok: false, erros: ['Edição não encontrada.'] }, '');
  let b: BlocoEmail;
  if (tipo === 'patrocinio') b = { tipo, anunciante: texto(fd, 'anunciante'), texto: texto(fd, 'texto'), href: texto(fd, 'href') };
  else if (tipo === 'dado_semana') b = { tipo, texto: texto(fd, 'texto'), fonte: { nome: texto(fd, 'fonteNome'), url: texto(fd, 'fonteUrl') } };
  else if (tipo === 'webinar') b = { tipo, titulo: texto(fd, 'titulo'), detalhe: texto(fd, 'detalhe') || null, href: texto(fd, 'href') };
  else b = { tipo: 'texto_livre', titulo: texto(fd, 'titulo') || null, texto: texto(fd, 'texto') };
  const r = await apiLn.newsletter.editar(id, { blocos: [...e!.blocos, b] });
  voltar(daEdicao(id), ehErro(r) ? falha(r) : { ok: true }, 'Bloco adicionado.');
}

export async function acaoEdicaoAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'editor']);
  const id = texto(fd, 'id');
  const acao = texto(fd, 'acao');
  const quando = texto(fd, 'para');
  const corpo = acao === 'agendar' ? { acao, para: quando ? new Date(`${quando}:00-03:00`).toISOString() : '' } : { acao };
  const r = await apiLn.newsletter.acao(id, corpo);
  const ok = { teste: 'Teste registrado. O envio de e-mail está desligado: nada saiu.', agendar: 'Edição agendada. Ela só sai quando o envio for ligado.', cancelar: 'Edição cancelada.', puxar: 'Blocos atualizados com a base.' }[acao] ?? 'Feito.';
  voltar(daEdicao(id), ehErro(r) ? falha(r) : { ok: true }, ok);
}

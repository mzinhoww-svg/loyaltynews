'use server';

import { redirect } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { decisoesDaPlanilha } from '@/lib/studio/cms/reavaliacao-planilha';
import { requireStudio } from '../../../_lib/guard';

const BASE = '/studio/cms/reavaliacao';
const ROTULO = { aprovar: 'aprovada(s) para voltar à Fábrica', recusar: 'recusada(s)', monitorar: 'em monitoramento' } as const;

/**
 * Decisão em lote na fila de reavaliação (17/12/2026). Aprovar NÃO publica: a matéria volta à Fábrica, que repete triagem, checagem e
 * revisão dentro do teto diário. Recusar e monitorar só registram. Tudo somente-acréscimo e auditado (vale a decisão mais recente).
 */
export async function decidirReavaliacaoAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'revisor']);
  const decisao = String(fd.get('decisao') ?? '');
  const volta = String(fd.get('volta') ?? '');
  const destino = volta.startsWith('?') ? `${BASE}${volta}` : BASE;
  const sep = destino.includes('?') ? '&' : '?';
  const ids = fd.getAll('ids').filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 100);
  const motivo = String(fd.get('motivo') ?? '').trim();
  if (decisao !== 'aprovar' && decisao !== 'recusar' && decisao !== 'monitorar') redirect(`${destino}${sep}tipo=err&aviso=${encodeURIComponent('Escolha aprovar, monitorar ou recusar.')}`);
  if (!ids.length) redirect(`${destino}${sep}tipo=err&aviso=${encodeURIComponent('Marque ao menos uma matéria.')}`);
  const r = await api.editorial.decidirReavaliacao({ articleIds: ids, decisao: decisao as 'aprovar' | 'recusar' | 'monitorar', ...(motivo ? { motivo } : {}) });
  const msg = ehErro(r) ? mensagemErro(r) : `${r.body.registradas} matéria(s) ${ROTULO[decisao as keyof typeof ROTULO]}.`;
  redirect(`${destino}${sep}tipo=${ehErro(r) ? 'err' : 'ok'}&aviso=${encodeURIComponent(msg)}`);
}

/**
 * Planilha preenchida de volta (17/12/2026): lê a coluna "Sua decisão" e grava em lotes de 100 pela mesma rota das ações em lote
 * (somente-acréscimo e auditado). Linha em branco não muda nada; valor que não for aprovar, recusar ou monitorar é contado e ignorado.
 */
export async function subirPlanilhaReavaliacaoAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'revisor']);
  const volta = (ok: boolean, msg: string): never => redirect(`${BASE}?decisao=&tipo=${ok ? 'ok' : 'err'}&aviso=${encodeURIComponent(msg)}`);
  const arq = fd.get('planilha');
  if (!arq || typeof arq === 'string' || arq.size === 0) volta(false, 'Escolha o arquivo da planilha (CSV baixado aqui e preenchido).');
  const f = arq as File;
  if (f.size > 10 * 1024 * 1024) volta(false, 'Arquivo grande demais (máximo 10 MB).');
  if (/\.xlsx?$/i.test(f.name)) volta(false, 'Salve a planilha como CSV (Arquivo > Salvar como > CSV) e suba de novo.');
  const { porDecisao, invalidas, erro } = decisoesDaPlanilha(await f.text());
  if (erro) volta(false, erro);
  const feitas: string[] = []; let total = 0;
  for (const decisao of ['aprovar', 'recusar', 'monitorar'] as const) {
    const ids = porDecisao[decisao];
    let n = 0;
    for (let i = 0; i < ids.length; i += 100) {
      const r = await api.editorial.decidirReavaliacao({ articleIds: ids.slice(i, i + 100), decisao, motivo: 'planilha de validação do proprietário' });
      if (ehErro(r)) volta(false, `Parou em ${decisao}: ${mensagemErro(r)} (${total + n} já gravadas).`);
      else n += r.body.registradas;
    }
    if (n) feitas.push(`${n} ${ROTULO[decisao]}`);
    total += n;
  }
  volta(true, total ? `Planilha aplicada: ${feitas.join(', ')}.${invalidas ? ` ${invalidas} linha(s) com valor desconhecido ficaram de fora.` : ''}` : 'Nenhuma decisão preenchida na planilha.');
}

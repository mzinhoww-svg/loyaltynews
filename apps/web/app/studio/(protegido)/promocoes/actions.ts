'use server';

import { redirect } from 'next/navigation';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

// LN 2027, Fase 2: ações do módulo "Promoções dos programas". As permissões finas (comercial só marca patrocínio; só a chefia aprova)
// são conferidas na API; aqui só se exige um papel que escreve.
const BASE = '/studio/promocoes';
const REDACAO = ['admin', 'editor_chefe', 'editor'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });
const daCampanha = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
const numero = (fd: FormData, k: string) => (texto(fd, k) ? Number(texto(fd, k)) : null);

export async function conferirAction(fd: FormData): Promise<void> {
  await requireStudio([...REDACAO]);
  const id = texto(fd, 'id');
  const para = texto(fd, 'para');
  const r = await apiLn.promocoes.transitar(id, { para, motivo: texto(fd, 'motivo') || null });
  const ok = { verificada: 'Campanha conferida com a fonte.', descartada: 'Campanha descartada: saiu do site e da previsão.', para_verificar: 'Campanha voltou para verificar.' }[para] ?? 'Feito.';
  voltar(daCampanha(id), ehErro(r) ? falha(r) : { ok: true }, ok);
}

export async function editarAction(fd: FormData): Promise<void> {
  await requireStudio([...REDACAO]);
  const id = texto(fd, 'id');
  const r = await apiLn.promocoes.editar(id, {
    condicoes: texto(fd, 'condicoes') || null,
    comoParticipar: texto(fd, 'comoParticipar') || null,
    segmentos: texto(fd, 'segmentos').split(',').map((s) => s.trim()).filter(Boolean),
    observacao: texto(fd, 'observacao') || null,
  });
  voltar(daCampanha(id), ehErro(r) ? falha(r) : { ok: true }, 'Dados da campanha salvos.');
}

export async function patrocinioAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe', 'editor', 'comercial']);
  const id = texto(fd, 'id');
  const acao = texto(fd, 'acao');
  const corpo = acao === 'marcar' ? { acao, marcaId: texto(fd, 'marcaId') } : { acao };
  const r = await apiLn.promocoes.patrocinio(id, corpo);
  const ok = { marcar: 'Patrocínio marcado. A chefia aprova o selo.', aprovar: 'Patrocínio aprovado: o selo aparece no site.', retirar: 'Patrocínio retirado.' }[acao] ?? 'Feito.';
  voltar(daCampanha(id), ehErro(r) ? falha(r) : { ok: true }, ok);
}

export async function registrarAction(fd: FormData): Promise<void> {
  await requireStudio([...REDACAO]);
  const todos = texto(fd, 'todosOsParceiros') === 'sim';
  const r = await apiLn.promocoes.criar({
    tipo: texto(fd, 'tipo'), origem: todos ? null : texto(fd, 'origem') || null, destino: texto(fd, 'destino') || null, todosOsParceiros: todos,
    bonusMin: numero(fd, 'bonusMin'), bonusMax: numero(fd, 'bonusMax'), inicio: texto(fd, 'inicio'), fim: texto(fd, 'fim') || null,
    fonte: texto(fd, 'fonte'), confirmadaPeloPrograma: texto(fd, 'confirmada') === 'sim', condicoes: texto(fd, 'condicoes') || null,
    comoParticipar: texto(fd, 'comoParticipar') || null, segmentos: texto(fd, 'segmentos').split(',').map((s) => s.trim()).filter(Boolean),
    confirmarRepetida: texto(fd, 'confirmarRepetida') === 'sim',
  });
  if (ehErro(r)) {
    // Mantém o que foi digitado: volta para o formulário com os campos na URL (nada sensível aqui).
    const q = new URLSearchParams();
    // `tipo` na URL é o do aviso (ok/err); o da campanha volta como tipoCampanha.
    if (texto(fd, 'tipo')) q.set('tipoCampanha', texto(fd, 'tipo'));
    for (const k of ['origem', 'destino', 'bonusMin', 'bonusMax', 'inicio', 'fim', 'fonte', 'segmentos']) if (texto(fd, k)) q.set(k, texto(fd, k));
    if (r.status === 409) q.set('repetida', '1');
    voltar(`${BASE}/nova?${q.toString()}`, falha(r), '');
  }
  redirect(`${daCampanha(r.body.data.id)}?tipo=ok&aviso=${encodeURIComponent('Campanha registrada e conferida.')}`);
}

'use server';

import { apiPro } from '@/lib/studio/rotas-pro';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { centavosDeReais } from '@/lib/ln/pro';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

// LN 2027, Fase 5: ações do módulo "Planos e acesso Pro". As permissões finas (assinaturas, leads) são conferidas na API.
const BASE = '/studio/pro';
const PAPEIS = ['admin', 'editor_chefe', 'comercial'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });
const aba = (a: string) => `${BASE}?aba=${a}`;

export async function salvarPlanoAction(fd: FormData): Promise<void> {
  await requireStudio([...PAPEIS]);
  const preco = centavosDeReais(texto(fd, 'preco'));
  if (Number.isNaN(preco)) voltar(aba('planos'), { ok: false, erros: ['Confira o preço. Use reais com vírgula, por exemplo 49,90, ou deixe vazio.'] }, '');
  const r = await apiPro.planos.salvar({
    slug: texto(fd, 'slug'),
    nome: texto(fd, 'nome'),
    descricao: texto(fd, 'descricao'),
    beneficios: texto(fd, 'beneficios').split('\n').map((s) => s.trim()).filter(Boolean),
    precoCentavos: preco,
    periodicidade: texto(fd, 'periodicidade') || null,
    ativo: texto(fd, 'ativo') === 'sim',
  });
  voltar(aba('planos'), ehErro(r) ? falha(r) : { ok: true }, 'Plano salvo.');
}

export async function concederAcessoAction(fd: FormData): Promise<void> {
  await requireStudio([...PAPEIS]);
  const r = await apiPro.acesso.conceder({
    email: texto(fd, 'email'),
    plano: texto(fd, 'plano'),
    inicio: texto(fd, 'inicio'),
    fim: texto(fd, 'fim') || null,
    empresa: texto(fd, 'empresa') || undefined,
    observacao: texto(fd, 'observacao') || undefined,
  });
  const ok = !ehErro(r) && r.body.data.leitor ? 'Acesso concedido e ligado à Conta LN deste e-mail.' : 'Acesso concedido. Vale quando a pessoa criar a Conta LN com este e-mail.';
  voltar(aba('acesso'), ehErro(r) ? falha(r) : { ok: true }, ok);
}

export async function mudarAcessoAction(fd: FormData): Promise<void> {
  await requireStudio([...PAPEIS]);
  const status = texto(fd, 'status');
  const r = await apiPro.acesso.mudar(texto(fd, 'id'), { status });
  const ok = { ativa: 'Acesso reativado.', suspensa: 'Acesso suspenso.', cancelada: 'Acesso cancelado.' }[status] ?? 'Feito.';
  voltar(aba('acesso'), ehErro(r) ? falha(r) : { ok: true }, ok);
}

export async function pedidoAction(fd: FormData): Promise<void> {
  await requireStudio([...PAPEIS]);
  const acao = texto(fd, 'acao') === 'cancelar' ? 'cancelar' : 'baixa';
  const r = await apiPro.pedidos.acao(texto(fd, 'id'), acao);
  voltar(aba('pedidos'), ehErro(r) ? falha(r) : { ok: true }, acao === 'baixa' ? 'Pagamento registrado: o acesso Pro foi criado.' : 'Pedido cancelado.');
}

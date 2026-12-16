'use server';

import { redirect } from 'next/navigation';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { slugDe } from '@/lib/ln/programas';
import { requireStudio } from '../../_lib/guard';
import { texto, voltar } from '../../_lib/flash';

const BASE = '/studio/marcas';
const ESCRITA = ['admin', 'editor_chefe', 'editor', 'comercial'] as const;
const falha = (r: Parameters<typeof mensagemErro>[0]) => ({ ok: false as const, erros: [mensagemErro(r)] });
const daMarca = (id: string) => `${BASE}?marca=${encodeURIComponent(id)}`;

/** Marcas do modelo do pacote LN 2027 (02-design/marcas-template.csv): entram pendentes, sem arquivo e sem site (nada inventado). */
const MARCAS_INICIAIS = [
  { slug: 'livelo', nome: 'Livelo' }, { slug: 'esfera', nome: 'Esfera' }, { slug: 'smiles', nome: 'Smiles' },
  { slug: 'latam-pass', nome: 'LATAM Pass' }, { slug: 'azul-fidelidade', nome: 'Azul Fidelidade' },
] as const;

export async function criarMarcaAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const nome = texto(fd, 'nome');
  const r = await apiLn.marcas.criar({ nome, slug: texto(fd, 'slug') || slugDe(nome), site: texto(fd, 'site') || null, ondeProcurar: texto(fd, 'ondeProcurar') || null });
  if (ehErro(r)) voltar(BASE, falha(r), '');
  redirect(`${daMarca(r.body.data.id)}&tipo=ok&aviso=${encodeURIComponent('Marca cadastrada como pendente. Envie o arquivo oficial.')}`);
}

export async function carregarIniciaisAction(): Promise<void> {
  await requireStudio(['admin', 'editor_chefe']);
  const l = await apiLn.marcas.listar();
  if (ehErro(l)) voltar(BASE, falha(l), '');
  const existentes = new Set(l.body.data.map((m) => m.slug));
  let n = 0;
  for (const m of MARCAS_INICIAIS) {
    if (existentes.has(m.slug)) continue;
    const r = await apiLn.marcas.criar({ nome: m.nome, slug: m.slug });
    if (ehErro(r)) voltar(BASE, falha(r), '');
    n++;
  }
  voltar(BASE, { ok: true }, n ? `${n} marca(s) cadastrada(s) como pendentes. Falta o arquivo oficial de cada uma.` : 'As marcas iniciais já estavam cadastradas.');
}

export async function editarMarcaAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const tam = texto(fd, 'tamanhoMinimo');
  const r = await apiLn.marcas.editar(id, {
    nome: texto(fd, 'nome') || undefined, site: texto(fd, 'site') || null, origem: texto(fd, 'origem') || null, baixadoEm: texto(fd, 'baixadoEm') || null,
    regras: texto(fd, 'regras') || null, tamanhoMinimo: tam ? Number(tam) : null, ondeProcurar: texto(fd, 'ondeProcurar') || null,
  });
  voltar(daMarca(id), ehErro(r) ? falha(r) : { ok: true }, 'Dados da marca salvos.');
}

export async function enviarLogoAction(fd: FormData): Promise<void> {
  await requireStudio([...ESCRITA]);
  const id = texto(fd, 'id');
  const arquivo = fd.get('arquivo');
  if (!(arquivo instanceof File) || arquivo.size === 0) voltar(daMarca(id), { ok: false, erros: ['Escolha um arquivo SVG ou PNG.'] }, '');
  const form = new FormData();
  form.set('arquivo', arquivo as File);
  form.set('variante', texto(fd, 'variante') || 'principal');
  const r = await apiLn.marcas.enviarLogo(id, form);
  voltar(daMarca(id), ehErro(r) ? falha(r) : { ok: true }, 'Arquivo recebido. A marca volta a pendente até a chefia conferir.');
}

const AVISO: Record<string, string> = { aprovado: 'Logo aprovado. Já aparece no site.', retirado: 'Logo retirado. O site volta a mostrar o monograma.', pendente: 'Marca voltou a pendente.' };

export async function transitarMarcaAction(fd: FormData): Promise<void> {
  await requireStudio(['admin', 'editor_chefe']);
  const id = texto(fd, 'id');
  const para = texto(fd, 'para');
  const r = await apiLn.marcas.transitar(id, { para, comentario: texto(fd, 'comentario') || null });
  voltar(daMarca(id), ehErro(r) ? falha(r) : { ok: true }, AVISO[para] ?? 'Feito.');
}

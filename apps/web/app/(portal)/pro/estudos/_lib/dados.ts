// LN 2027, Fase 5 (flag lnPro): leitura dos estudos pelo portal. Chama a rota pública no próprio processo (só publicados, sem o PDF).
// O acesso Pro do leitor é conferido no servidor (grátis com a cobrança desligada; o download confere de novo na API).
import type { EstudoPublico } from '@/app/api/_lib/ln-estudos';
import { getDeps } from '@/app/api/_lib/deps';
import { temAcessoPro } from '@/app/api/_lib/ln-leads';
import * as lista from '@/app/api/publico/estudos/route';
import * as item from '@/app/api/publico/estudos/[slug]/route';
import { runtimeFlags } from '@/lib/runtime-flags';
import { leitorAtual } from '../../../_lib/conta-ln';

export type { EstudoPublico };
export type DetalheEstudo = EstudoPublico & { tamanho: number | null };

/** Estudos ligados no portal (flag lnPro, lida a cada chamada). */
export const estudosLigados = (): boolean => runtimeFlags().lnPro === true;

export async function lerEstudos(): Promise<EstudoPublico[] | null> {
  if (!estudosLigados()) return null;
  try {
    const r = await lista.GET(new Request('http://127.0.0.1/api/publico/estudos'));
    return r.ok ? ((await r.json()) as { data: { estudos: EstudoPublico[] } }).data.estudos : null;
  } catch {
    return null;
  }
}

/** undefined: não existe (404); null: erro de leitura. */
export async function lerEstudo(slug: string): Promise<DetalheEstudo | null | undefined> {
  if (!estudosLigados() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return undefined;
  try {
    const r = await item.GET(new Request(`http://127.0.0.1/api/publico/estudos/${slug}`), { params: Promise.resolve({ slug }) });
    if (r.status === 404) return undefined;
    return r.ok ? ((await r.json()) as { data: DetalheEstudo }).data : null;
  } catch {
    return null;
  }
}

/** Leitor da Conta LN (para preencher o formulário) e se ele tem acesso Pro. Nunca derruba a página. */
export async function leitorDoEstudo(): Promise<{ nome: string; email: string; empresa: string; cargo: string; pro: boolean } | null> {
  const l = await leitorAtual();
  const deps = getDeps();
  if (!l || !deps) return null;
  let pro: boolean;
  try {
    pro = await temAcessoPro(deps.db, l, deps.now(), runtimeFlags().planosPagos === true);
  } catch {
    pro = false;
  }
  return { nome: l.nome ?? '', email: l.email ?? '', empresa: l.empresa ?? '', cargo: l.cargo ?? '', pro };
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "17 de dezembro de 2026", no fuso de São Paulo. */
export function dataPorExtenso(iso: string): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)).split('-');
  return `${Number(p[2])} de ${MESES[Number(p[1]) - 1]} de ${p[0]}`;
}

/** "2,3 MB" ou "840 KB". */
export function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

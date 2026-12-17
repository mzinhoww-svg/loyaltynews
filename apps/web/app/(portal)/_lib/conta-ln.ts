// LN 2027, Fase 3: Conta LN no portal. Lê a sessão do leitor (cookie ln_leitor) no servidor. Flag lnConta desligada = páginas 404.
import { cookies } from 'next/headers';
import { getDeps } from '@/app/api/_lib/deps';
import { leitorDaSessao, programasComLogo, resumoDaConta, type Leitor } from '@/app/api/_lib/ln-conta';
import { COOKIE_LEITOR } from '@/lib/ln/conta';
import { tokenValido } from '@/lib/ln/conta-segredos';
import { runtimeFlags } from '@/lib/runtime-flags';
import { logoDe } from '../indicadores/_proposta/logos';

export const contaLigada = (): boolean => runtimeFlags().lnConta === true;
export const newsletterProLigada = (): boolean => runtimeFlags().lnNewsletterPro === true;

export async function leitorAtual(): Promise<Leitor | null> {
  if (!contaLigada()) return null;
  const deps = getDeps();
  if (!deps) return null;
  const t = (await cookies()).get(COOKIE_LEITOR)?.value ?? null;
  try {
    return await leitorDaSessao(deps.db, tokenValido(t) ? t : null, deps.now());
  } catch {
    return null; // sem banco ou erro: trata como visitante (a conta nunca derruba a página)
  }
}

export async function contaDoLeitor(l: Leitor) {
  const deps = getDeps();
  if (!deps) return null;
  return resumoDaConta(deps.db, l);
}

export type ResumoConta = NonNullable<Awaited<ReturnType<typeof contaDoLeitor>>>;

export interface ProgramaParaSeguir { slug: string; nome: string; logo: string | null }

/** Programas publicados que o leitor pode seguir: nome, endereço e logo (marca aprovada; senão o arquivo oficial
 *  versionado em public/brands, o mesmo do Market Data; sem nenhum, a tela mostra o monograma). */
export async function programasParaSeguir(): Promise<ProgramaParaSeguir[]> {
  const deps = getDeps();
  if (!deps) return [];
  try {
    return (await programasComLogo(deps.db)).map((p) => ({ slug: p.slug, nome: p.nome, logo: p.logo ?? logoDe(p.slug) ?? logoDe(p.nome) }));
  } catch {
    return [];
  }
}

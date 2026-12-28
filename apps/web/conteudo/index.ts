// Calendário de guias e estudos: só sai o que já chegou no dia.
import { readingTimeMinutes } from '@ln/contracts';
import { diaSP } from '@/app/(portal)/_lib/dia-sp';
import { contaNoAr, contasNoAr } from '@/lib/contas/calendario';
import { textoCorrido } from './corpo';
import { ESTUDOS } from './estudos';
import { GUIAS } from './guias';
import type { Conteudo, Estudo, Guia } from './tipos';

export type Secao = 'guias' | 'estudos';

const hoje = (agora: Date) => diaSP(agora.toISOString());
export const noAr = (c: Pick<Conteudo, 'publicarEm'>, agora = new Date()): boolean => c.publicarEm <= hoje(agora);
const maisNovo = (a: Conteudo, b: Conteudo) => b.publicarEm.localeCompare(a.publicarEm);

/** Do mais recente para o mais antigo; no mesmo dia, a ordem do arquivo. */
export const guiasNoAr = (agora = new Date()): Guia[] => GUIAS.filter((g) => noAr(g, agora)).sort(maisNovo);
export const estudosNoAr = (agora = new Date()): Estudo[] => ESTUDOS.filter((e) => noAr(e, agora)).sort(maisNovo);
/** Escritos e com dia marcado, do mais próximo para o mais distante. */
export const proximos = (lista: readonly Conteudo[], agora = new Date()): Conteudo[] => lista.filter((c) => !noAr(c, agora)).sort((a, b) => maisNovo(b, a));

export const lerGuia = (slug: string, agora = new Date()): Guia | null => guiasNoAr(agora).find((g) => g.slug === slug) ?? null;
export const lerEstudo = (slug: string, agora = new Date()): Estudo | null => estudosNoAr(agora).find((e) => e.slug === slug) ?? null;

export const minutosDe = (c: Conteudo): number => readingTimeMinutes([c.resposta, textoCorrido(c.corpo), ...c.perguntas.flatMap((q) => [q.p, q.r])].join('\n'));
export const atualizadoDe = (c: Conteudo): string => c.atualizadoEm ?? c.publicarEm;

/** Link interno para guia, estudo ou calculadora que ainda não saiu vira texto, para a página não apontar para um 404. */
export function linkValido(href: string, agora = new Date()): boolean {
  const conta = /^\/calculadoras(?:#(.+))?$/.exec(href);
  if (conta) return conta[1] ? contaNoAr(conta[1], agora) : contasNoAr(agora).length > 0;
  const m = /^\/(guias|estudos)\/([^/#?]+)$/.exec(href);
  if (!m) return true;
  return Boolean(m[1] === 'guias' ? lerGuia(m[2]!, agora) : lerEstudo(m[2]!, agora));
}

export { ESTUDOS, GUIAS };

// Rótulos do módulo Estudos (lista e detalhe).
import type { EstudoStudio } from '@/lib/studio/rotas-estudos';

export const ROTULO_STATUS: Record<EstudoStudio['status'], string> = { rascunho: 'Rascunho', publicado: 'Publicado', despublicado: 'Despublicado' };
export const COR_STATUS: Record<EstudoStudio['status'], string> = { rascunho: 'is-prevista', publicado: 'is-ativa', despublicado: 'is-encerrada' };
export const ROTULO_ACESSO: Record<EstudoStudio['acesso'], string> = { aberto_com_cadastro: 'Aberto com cadastro', pro: 'Pro (Conta LN)' };
export const OPCOES_ACESSO = [{ valor: 'aberto_com_cadastro', rotulo: 'Aberto com cadastro (nome e e-mail)' }, { valor: 'pro', rotulo: 'Pro (exige a Conta LN)' }];

export function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Publicado com data no futuro: o portal só mostra no dia. */
export const programado = (e: Pick<EstudoStudio, 'status' | 'publicadoEm'>, agora = new Date()): boolean =>
  e.status === 'publicado' && e.publicadoEm !== null && new Date(e.publicadoEm) > agora;

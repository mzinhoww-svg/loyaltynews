// Palavras para os códigos que a Fábrica grava (contrato interno em inglês). Código sem tradução aparece como veio, para não esconder nada.
import { EDITORIAS } from '@ln/contracts';

const BLOQUEIO: Record<string, string> = {
  duplicate: 'Repetida: o assunto já foi tratado',
  rights_unknown: 'Direito de uso da imagem não identificado',
  rights_basis_unresolved: 'Direito de uso da imagem não confirmado',
  suspicious_evidence: 'Fonte com conteúdo suspeito',
  not_relevant: 'Fora do tema do portal',
  unsupported_claim: 'Afirmação sem prova na fonte',
  copy_literal: 'Trecho copiado da fonte',
  cross_provider_check_failed: 'Sem segundo modelo para checar',
  approval_missing: 'Falta aprovação',
  budget_blocked: 'Parou por limite de uso do modelo',
  invalid_model_output: 'Resposta inválida do modelo',
  max_attempts: 'Tentativas esgotadas',
  no_image: 'Sem imagem',
  not_published: 'Ainda não publicada',
  stale_approval: 'Aprovação vencida: o texto mudou depois',
  unanchored: 'Falta fonte que sustente o fato',
  autoral_invalid: 'Fora das regras de conteúdo autoral',
  tone_lint: 'Fora do guia de tom',
  pending_timeout: 'Resposta do modelo demorou demais',
};
export const rotuloBloqueio = (c: string): string => BLOQUEIO[c] ?? c;

const VEREDITO: Record<string, string> = { pass: 'confirmada', fail: 'não confirmada', inconclusive: 'inconclusiva' };
export const rotuloVeredito = (v: string | null | undefined): string => (v ? (VEREDITO[v] ?? v) : 'sem veredito');

const TIPO: Record<string, string> = { fact: 'fato', number: 'número', quote: 'citação', date: 'data' };
export const rotuloTipoAfirmacao = (t: string): string => TIPO[t] ?? t;

export const nomeEditoria = (slug: string): string => EDITORIAS.find((e) => e.slug === slug)?.nome ?? slug;

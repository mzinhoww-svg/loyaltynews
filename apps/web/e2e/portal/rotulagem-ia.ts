import type { APIRequestContext } from '@playwright/test';

/**
 * Estado da flag `rotulagemIa` do SERVIDOR sob teste, lido de /api/health (nomes das flags ligadas, N8). Vale para os dois jeitos de
 * ligar: LN_FLAGS_ON no staging e a liberação por commit em produção (PRODUCTION_FLAGS_ON), que não passa por variável de ambiente.
 * Os specs que proíbem menção a IA só a proíbem com a flag desligada; ligada, exigem o selo e o rótulo "gerada por IA".
 */
export async function rotulagemIaLigada(request: APIRequestContext): Promise<boolean> {
  const r = await request.get('/api/health');
  if (!r.ok()) throw new Error(`/api/health respondeu ${r.status()}`);
  const body = (await r.json()) as { flags?: unknown };
  return Array.isArray(body.flags) && body.flags.includes('rotulagemIa');
}

export const ROTULO_ILUSTRACAO = 'Ilustração conceitual';
export const ROTULO_ILUSTRACAO_IA = 'Ilustração conceitual gerada por IA';
export const ROTULO_IA_MATERIA = 'Conteúdo produzido com IA e checagem automática · Loyalty News';
export const ROTULO_IA_CARD = 'Produzido com IA e checagem automática';

/** Rótulo esperado da ilustração GERADA (a ilustração padrão da vitrine, arte do Brandkit, é sempre "Ilustração conceitual"). */
export const rotuloIlustracaoGerada = (ia: boolean): string => (ia ? ROTULO_ILUSTRACAO_IA : ROTULO_ILUSTRACAO);

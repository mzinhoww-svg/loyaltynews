import type { Draft } from '../types';

/**
 * Independência da checagem de fatos e da revisão (DP-116, decisão do proprietário de 05/12/2026): conta como independente a resposta de um
 * MODELO diferente do que redigiu, mesmo no mesmo provedor (ex.: rascunho claude-sonnet-5-5, checagem claude-opus-5-5). Mesmo modelo = NÃO
 * independente. Rascunho antigo sem `modelId`: só provedor distinto prova (regra anterior, mais estrita).
 * A comparação ignora prefixo de provedor, caixa, ponto x hífen e sufixo de data (anthropic/claude-haiku-5.5 = claude-haiku-5-5-20261007).
 */
export function normalizeModelId(model: string): string {
  return model.trim().toLowerCase().replace(/^[a-z0-9_-]+\//, '').replace(/\./g, '-').replace(/-\d{8}$/, '');
}

export function isIndependentOf(draft: Pick<Draft, 'modelProvider' | 'modelId'>, other: { provider?: string | null; model?: string | null } | null | undefined): boolean {
  if (!other) return false;
  if (draft.modelId) {
    const a = normalizeModelId(draft.modelId);
    const b = normalizeModelId(other.model ?? '');
    return a !== '' && b !== '' && a !== b;
  }
  return !!other.provider && other.provider !== draft.modelProvider;
}

/** O que excluir na chamada de checagem/revisão: o modelo do redator (DP-116) ou, sem ele, o provedor (legado). */
export function exclusionFor(draft: Pick<Draft, 'modelProvider' | 'modelId'>): { excludeProviders: string[]; excludeModels: string[] } {
  return draft.modelId ? { excludeProviders: [], excludeModels: [draft.modelId] } : { excludeProviders: [draft.modelProvider], excludeModels: [] };
}

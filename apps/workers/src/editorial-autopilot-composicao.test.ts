// Composição de produção com modelo do OpenCode Go (proprietário, 21/12/2026: GLM no OpenCode Go).
import { describe, expect, it } from 'vitest';
import { productionComposition } from './editorial-autopilot';

const db = {} as never;
const messages = { create: async () => { throw new Error('sem rede'); } } as never;

describe('productionComposition com OpenCode Go', () => {
  it('GLM na redação e na triagem com a chave do OpenCode: compõe e liga o OpenCode', () => {
    const c = productionComposition({ db, anthropicMessages: messages }, {
      ANTHROPIC_API_KEY: 'x', LN_OPENCODE_API_KEY: 'y', LN_MODEL_DRAFT: 'glm-5.4', LN_MODEL_TRIAGE: 'glm-5.4', LN_MODEL_CHECK: 'claude-opus-5-5',
    });
    expect(c.problem).toBeUndefined();
    expect(c.anthropic?.draftModel).toBe('glm-5.4');
    expect(c.anthropic?.checkModel).toBe('claude-opus-5-5');
    expect(c.anthropic?.opencode?.session).toBe('ln-fabrica');
  });
  it('GLM sem a chave do OpenCode: bad_model_config, nada redigido', () => {
    const c = productionComposition({ db, anthropicMessages: messages }, { ANTHROPIC_API_KEY: 'x', LN_MODEL_DRAFT: 'glm-5.4' });
    expect(c.skip).toBe('bad_model_config');
  });
  it('só Anthropic: sem OpenCode na composição', () => {
    const c = productionComposition({ db, anthropicMessages: messages }, { ANTHROPIC_API_KEY: 'x', LN_OPENCODE_API_KEY: 'y' });
    expect(c.problem).toBeUndefined();
    expect(c.anthropic?.opencode).toBeUndefined();
  });
});

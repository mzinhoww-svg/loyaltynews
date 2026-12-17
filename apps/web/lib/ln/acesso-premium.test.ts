import { describe, expect, it } from 'vitest';
import { CORTE_PREMIUM_LIGADO, RECURSOS_PREMIUM, acessoPremium, recursosDoProduto, type RecursoPremium } from './acesso-premium';

describe('acesso premium (LN Pro)', () => {
  it('o corte está desligado no código: tudo liberado e marcado como aberto', () => {
    expect(CORTE_PREMIUM_LIGADO).toBe(false);
    for (const r of Object.keys(RECURSOS_PREMIUM) as RecursoPremium[]) {
      expect(acessoPremium(r)).toMatchObject({ recurso: r, premium: true, liberado: true, motivo: 'aberto' });
    }
  });

  it('com o corte ligado, só libera para quem tem o nível exigido', () => {
    expect(acessoPremium('md_historico', {}, true)).toMatchObject({ liberado: false, motivo: 'bloqueado', nivelExigido: 'pro' });
    expect(acessoPremium('md_historico', { nivel: 'cadastro' }, true).liberado).toBe(false);
    expect(acessoPremium('md_historico', { nivel: 'pro' }, true)).toMatchObject({ liberado: true, motivo: 'plano' });
  });

  it('agrupa recursos por produto para a vitrine', () => {
    expect(recursosDoProduto('campanhas')).toEqual(['campanhas', 'campanhas_pro']);
    expect(recursosDoProduto('market_data')).toContain('md_exportacao');
  });
});

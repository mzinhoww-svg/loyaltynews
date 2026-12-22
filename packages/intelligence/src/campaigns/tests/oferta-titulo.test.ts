import { describe, expect, it } from 'vitest';
import { bonusDaLeitura, isCampaignSignal } from '../extract';
import type { CampaignKind } from '../types';

// Títulos reais das fontes, conferidos em 22/12/2026 contra o que /campanhas mostrava.
const vale = (title: string, kind: CampaignKind, lido: number | null = null) => {
  const bonusPct = bonusDaLeitura(title, kind, lido);
  return { ok: isCampaignSignal({ title, kind, bonusPct }), bonusPct };
};

describe('só o título que anuncia a oferta vira campanha', () => {
  it.each<[string, CampaignKind, number | null]>([
    ['Latam absorve mais de US$ 2 bilhões em custos extras com combustível em 2026, diz CEO', 'accrual', null],
    ['Nubank anuncia Guilherme Espallargas como novo líder da área de investimentos', 'accrual', null],
    ['Sete loterias estão acumuladas e somam R$ 211 milhões', 'accrual', null],
    ['Resgate produtos com pontos Esfera diretamente pelo App Santander', 'award_sale', null],
    ['Resgate passagens aéreas na Livelo a partir de 5.300 pontos + taxas', 'award_sale', null],
    ['Compre Pontos Livelo e Acelere Seus Benefícios', 'transfer_bonus', 55],
    ['Compre Pontos Livelo e Acelere Seus Benefícios', 'club', 55],
    ['ALL Accor começa a creditar o bônus da campanha de transferência com a Azul', 'transfer_bonus', 30],
    ['Termina amanhã: Cartão LATAM Pass Itaú oferece anuidade grátis com meta de gastos reduzida e até 40 mil pontos bônus', 'transfer_bonus', 25],
  ])('fora: %s (%s)', (titulo, kind, lido) => { expect(vale(titulo, kind, lido).ok).toBe(false); });

  it.each<[string, CampaignKind, number | null, number | null]>([
    ['Festival de pontos! Livelo oferece até 17 pontos por real gasto em parceiros', 'accrual', null, null],
    ['Azul Fidelidade e Renner: ganhe até 11 pontos por real em compras', 'accrual', null, null],
    ['Livelo oferece 55% de desconto na compra de pontos - milheiro a partir de R$ 29,93', 'points_purchase', 55, null],
    ['Até 15h! Livelo oferece 55% de desconto na compra de pontos + 10% de bônus', 'points_purchase', 55, 10],
    ['Esfera oferece descontos de até 50 por cento na compra de pontos', 'points_purchase', 50, null],
    ['Itaú oferece o dobro de pontos em compras internacionais', 'accrual', null, null],
    ['Duas ofertas de transferência bonificada de até 120% para o Azul Fidelidade acabam hoje', 'transfer_bonus', 120, 120],
    ['Azul Fidelidade oferece até 320% de bônus na compra de pontos', 'points_purchase', 10, 320],
    ['Gere o milheiro Smiles a partir de R$ 16,34 transferindo pontos Livelo', 'transfer_bonus', 80, 80],
    ['Azul Fidelidade oferece até 100% de bônus no envio de pontos UAU Caixa', 'transfer_bonus', 100, 100],
    ['Ainda não faz parte do Clube Smiles? Assine agora e ganhe 10 mil milhas bônus assinando o Plano 1.000', 'club', null, null],
  ])('dentro: %s (%s)', (titulo, kind, lido, bonus) => { expect(vale(titulo, kind, lido)).toEqual({ ok: true, bonusPct: bonus }); });
});

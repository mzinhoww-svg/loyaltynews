import { describe, expect, it } from 'vitest';
import { cargoForaDoSetor } from './executivos-setor';

describe('cargoForaDoSetor', () => {
  it.each(['Leasing & Financing Director', 'Diretor de Frota', 'Diretor Jurídico', 'Diretor de Agronegócios e Agricultura Familiar', 'Chief Risk Officer', 'Diretor de Aeroportos LATAM Brasil', 'Superintendente de RH'])('%s sai da lista', (c) => {
    expect(cargoForaDoSetor(c)).toBe(true);
  });
  it.each([null, 'Diretor', 'CEO', 'Loyalty Strategy Director', 'Senior Engineering Manager - Clube iFood', 'Executive SVP of Financial Services, Risk and Data, Customer', 'Vice-Presidente de RH, Qualidade e Marketing', 'CFO | Legal | Payments Solutions', 'Líder Hilton Honors CALA', 'Gerente Sr Alianzas Estratégicas', 'Superintendente Nacional'])('%s fica', (c) => {
    expect(cargoForaDoSetor(c)).toBe(false);
  });
  it('empresa de fidelidade mostra a liderança inteira', () => {
    expect(cargoForaDoSetor('Diretora de Pessoas & Transformação', 'Livelo')).toBe(false);
    expect(cargoForaDoSetor('Diretora de Pessoas', 'Azul')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { notaEditorial, NOTA_VERSAO } from '../rules/nota-editorial';

const now = new Date('2026-12-17T12:00:00Z');
const longo = (s: string) => `${s} ${'Segundo a empresa, a mudança vale para todos os clientes que têm o cartão e que acumulam pontos no programa. '.repeat(5)}`;

describe('nota editorial 0-100 (reavaliacao-1.0)', () => {
  it('pauta de cartão com pontos no título fica na faixa alta, editoria bancos, e volta à Fábrica quando recente e completa', () => {
    const n = notaEditorial({ title: 'Itaú muda regra de pontos do cartão Personnalité e reduz anuidade em 50%', text: longo('O Itaú anunciou nesta terça.'),
      url: 'https://www.passageirodeprimeira.com/x', sourceId: 'passageiro-de-primeira', publishedAt: '2026-12-16T10:00:00Z' },
    { id: 'passageiro-de-primeira', host: 'passageirodeprimeira.com', editorias: ['pontos'], prioridade: 2.5 }, now);
    expect(n.versao).toBe(NOTA_VERSAO);
    expect(n.nota).toBeGreaterThanOrEqual(80);
    expect(n.faixa).toBe('alta');
    expect(n.editoria).toBe('bancos');
    expect(n.secundarias).toContain('pontos');
    expect(n.empresas).toContain('Itaú');
    expect(n.pais).toBe('BR');
    expect(n.proposta).toBe('reentrada');
    expect(n.justificativa).toMatch(/fidelidade \d+\/30/);
  });

  it('sem palavra de fidelidade, do exterior e de fonte comum NÃO zera: só perde os pontos de cada critério', () => {
    const n = notaEditorial({ title: 'Marriott announces new elite status benefits for members in 2027', text: longo('Marriott said the program will change.'),
      url: 'https://news.marriott.com/a', sourceId: 'x', publishedAt: '2026-12-16T00:00:00Z' }, undefined, now);
    expect(n.nota).toBeGreaterThan(39);
    expect(n.criterios.brasil.pontos).toBeGreaterThan(0);
    expect(n.criterios.fonte.pontos).toBeGreaterThan(0);
  });

  it('item antigo ou só com trecho (via provedor) nunca vai direto para a reentrada', () => {
    const base = { title: 'Smiles lança bônus de 100% na transferência de pontos do cartão Livelo', url: 'https://www.smiles.com.br/a', sourceId: 'smiles' };
    const fonte = { id: 'smiles', host: 'www.smiles.com.br', editorias: ['programas' as const], prioridade: 1 };
    const antiga = notaEditorial({ ...base, text: longo('A Smiles anunciou.'), publishedAt: '2026-11-01T00:00:00Z' }, fonte, now);
    expect(antiga.antiga).toBe(true);
    expect(antiga.proposta).not.toBe('reentrada');
    const trecho = notaEditorial({ ...base, text: 'trecho curto', publishedAt: '2026-12-17T00:00:00Z', acesso: 'via-provedor' }, fonte, now);
    expect(trecho.provisoria).toBe(true);
    expect(trecho.proposta).not.toBe('reentrada');
  });

  it('pauta fora do portal cai no descarte, com justificativa', () => {
    const n = notaEditorial({ title: 'Câmara aprova sessão solene em homenagem ao dia do agricultor', text: 'Sessão solene foi realizada.',
      url: 'https://www.camara.leg.br/a', sourceId: 'camara', publishedAt: '2026-12-01T00:00:00Z' }, { id: 'camara', host: 'www.camara.leg.br', prioridade: 4 }, now);
    expect(n.faixa).toBe('descarte');
    expect(n.proposta).toBe('descartar');
    expect(n.justificativa.length).toBeGreaterThan(20);
  });

  it('duplicata zera a novidade', () => {
    const n = notaEditorial({ title: 'Livelo amplia parceria', text: longo('x'), url: 'https://a.com.br', sourceId: 'a', publishedAt: '2026-12-17T00:00:00Z', findings: ['duplicate'] }, undefined, now);
    expect(n.criterios.novidade.pontos).toBe(0);
    expect(n.proposta).not.toBe('reentrada');
  });
});

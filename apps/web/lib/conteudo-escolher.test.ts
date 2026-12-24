import { describe, expect, it } from 'vitest';
import { ESTUDOS } from '../conteudo/estudos';
import { GUIAS } from '../conteudo/guias';
import { ASSUNTOS, conteudoDaBusca, conteudoDaCapa, conteudoDaMateria, conteudoDoPrograma } from '../conteudo/escolher';

const DEZ = new Date('2026-12-24T15:00:00Z');
const JAN = new Date('2027-02-01T15:00:00Z');
const m = (titulo: string, resumo = '', slug = 'x') => conteudoDaMateria({ slug, titulo, resumo }, DEZ).map((e) => `${e.secao}/${e.c.slug}`);

describe('guias e estudos ligados às outras páginas', () => {
  it('toda regra aponta para texto que existe', () => {
    const todos = new Set([...GUIAS.map((g) => `guias/${g.slug}`), ...ESTUDOS.map((e) => `estudos/${e.slug}`)]);
    expect(ASSUNTOS.flatMap((a) => a.href).filter((h) => !todos.has(h))).toEqual([]);
  });
  it('matéria leva aos textos do assunto dela, no máximo três e sem repetir', () => {
    expect(m('Livelo dá 100% de bônus em transferência para a Smiles')).toHaveLength(3);
    expect(m('Senado vota projeto de lei sobre milhas')[0]).toBe('guias/vender-milhas-e-permitido');
    const xs = m('Black Friday: transferência bonificada, clube Smiles e cartão');
    expect(new Set(xs).size).toBe(xs.length);
    expect(xs.length).toBeLessThanOrEqual(3);
  });
  it('matéria sem relação não ganha bloco; "caixa" comum não é o banco', () => {
    expect(m('Aeroporto de Florianópolis inaugura terminal')).toEqual([]);
    expect(m('Empresa reforça o caixa')).toEqual([]);
  });
  it('texto agendado só aparece depois da data', () => {
    const slugs = (d: Date) => [...conteudoDaBusca('glossário fidelidade', 20, d)].map((e) => e.c.slug);
    expect(slugs(DEZ)).not.toContain('glossario-de-fidelidade');
    expect(slugs(JAN)).toContain('glossario-de-fidelidade');
  });
  it('programa, capa e busca', () => {
    expect(conteudoDoPrograma('smiles', 5, DEZ).length).toBeGreaterThan(0);
    const c = conteudoDaCapa('2026-12-24', DEZ);
    expect([c.guias.length, c.estudos.length]).toEqual([3, 3]);
    expect(conteudoDaBusca('zzzz', 5, DEZ)).toEqual([]);
  });
});

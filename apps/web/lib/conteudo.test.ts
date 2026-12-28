// Regras editoriais dos guias e estudos: o que a busca lê, o calendário e os endereços internos.
import { describe, expect, it } from 'vitest';
import { ESTUDOS, GUIAS, estudosNoAr, guiasNoAr, linkValido, minutosDe, noAr } from '@/conteudo';
import { lerCorpo, lerTrechos, textoCorrido } from '@/conteudo/corpo';
import { DADOS, PROJETOS, tabelaDe } from '@/conteudo/dados';
import { distribuido } from '@/conteudo/distribuir';
import { CATEGORIAS_GUIA, type Conteudo } from '@/conteudo/tipos';

const TODOS: Array<[string, Conteudo]> = [...GUIAS.map((g) => [`guias/${g.slug}`, g] as [string, Conteudo]), ...ESTUDOS.map((e) => [`estudos/${e.slug}`, e] as [string, Conteudo])];
/** Único texto cujo assunto é a própria tecnologia; nos demais, a palavra não aparece. */
const TRATA_DE_IA = 'inteligencia-artificial-na-fidelizacao';
const ENDERECOS = new Set(TODOS.map(([k]) => `/${k}`));
const PECAS = new Set(['dado', 'bonus', 'milheiro', 'campanhas', 'eventos', 'executivos', 'calc-valor', 'calc-bonus', 'calc-clube', 'calc-transferencia', 'calc-campanha', 'calc-clube-meta', 'calc-caixa', 'calc-quebra', 'calc-jornada']);
const linksDe = (c: Conteudo) => [
  ...lerCorpo(c.corpo).flatMap((b) => (b.tipo === 'lista' ? b.itens : b.tipo === 'tabela' ? b.linhas.flat() : b.tipo === 'peca' ? [] : [b.texto])).flatMap(lerTrechos).flatMap((t) => (typeof t !== 'string' && t.tipo === 'link' ? [t.href] : [])),
  ...c.relacionados.map((r) => r.href),
];

describe('guias e estudos', () => {
  it('endereço, título de busca e descrição não se repetem', () => {
    for (const campo of [(c: Conteudo) => c.slug, (c: Conteudo) => c.tituloBusca ?? c.titulo, (c: Conteudo) => c.descricao]) {
      expect(new Set(TODOS.map(([, c]) => campo(c))).size).toBe(TODOS.length);
    }
  });

  it.each(TODOS)('%s segue as regras', (_, c) => {
    expect(c.slug).toMatch(/^[a-z0-9-]+$/);
    expect((c.tituloBusca ?? c.titulo).length).toBeLessThanOrEqual(65);
    expect(c.descricao.length).toBeGreaterThanOrEqual(70);
    expect(c.descricao.length).toBeLessThanOrEqual(160);
    expect(c.publicarEm).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(minutosDe(c)).toBeGreaterThan(5);
    expect(c.perguntas.length).toBeGreaterThanOrEqual(3);
    expect(c.fontes.length).toBeGreaterThan(0);
    expect(c.relacionados.length).toBeGreaterThanOrEqual(3);
    const texto = [c.titulo, c.descricao, c.resposta, textoCorrido(c.corpo), ...c.perguntas.flatMap((q) => [q.p, q.r])].join('\n');
    expect(texto).not.toMatch(/[—*[\]]/);
    if (c.slug !== TRATA_DE_IA) expect(texto).not.toMatch(/\bIA\b|intelig[êe]ncia artificial/);
    const ids = lerCorpo(c.corpo).flatMap((b) => (b.tipo === 'h2' || b.tipo === 'h3' ? [b.id] : []));
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of lerCorpo(c.corpo)) {
      if (b.tipo === 'peca') { expect(PECAS).toContain(b.nome); if (b.nome === 'dado') expect(tabelaDe(b.id), b.id).toBeTruthy(); }
      if (b.tipo === 'tabela') for (const l of b.linhas) expect(l.length).toBe(b.cabecalho.length);
    }
    for (const href of linksDe(c)) if (/^\/(guias|estudos)\/./.test(href)) expect(ENDERECOS, href).toContain(href);
  });

  it('todo estudo mostra as próprias tabelas e todo guia tem categoria', () => {
    for (const e of ESTUDOS) for (const t of e.tabelas) expect(tabelaDe(t), `${e.slug}: ${t}`).toBeTruthy();
    for (const c of CATEGORIAS_GUIA) expect(GUIAS.some((g) => g.categoria === c), c).toBe(true);
  });

  it('nenhuma tabela tem o mesmo nome nos dois arquivos de dados', () => {
    expect(Object.keys(PROJETOS.tabelas).filter((id) => id in DADOS.tabelas)).toEqual([]);
  });

  it('todo guia e estudo tem um número curto para a lista', () => {
    for (const c of [...GUIAS, ...ESTUDOS]) {
      expect(c.destaque.numero, c.slug).toMatch(/\d/);
      expect(c.destaque.numero.length, c.slug).toBeLessThanOrEqual(14);
      expect(c.destaque.texto.length, c.slug).toBeLessThanOrEqual(130);
    }
  });

  it('o calendário vira à meia-noite de São Paulo', () => {
    expect(noAr({ publicarEm: '2027-01-05' }, new Date('2027-01-05T02:59:00Z'))).toBe(false);
    expect(noAr({ publicarEm: '2027-01-05' }, new Date('2027-01-05T03:00:00Z'))).toBe(true);
    const natal = new Date('2026-12-24T15:00:00Z');
    expect(guiasNoAr(natal).length).toBeGreaterThan(10);
    expect(estudosNoAr(natal).length).toBeGreaterThanOrEqual(10);
    expect(linkValido('/guias/glossario-de-fidelidade', natal)).toBe(false);
    expect(linkValido('/programas/livelo', natal)).toBe(true);
    expect(linkValido('/calculadoras', natal)).toBe(false);
    const dia7 = new Date('2027-01-07T15:00:00Z');
    expect([linkValido('/calculadoras', dia7), linkValido('/calculadoras#campanha', dia7), linkValido('/calculadoras#caixa', dia7)]).toEqual([true, true, false]);
  });

  it('distribui os itens da lista sem repetir', () => {
    const lista = Array.from({ length: 40 }, (_, i) => i);
    const a = distribuido(lista, 'a', 5);
    expect(new Set(a).size).toBe(5);
    expect(distribuido(lista, 'a', 5)).toEqual(a);
    expect(distribuido([1, 2], 'x', 5)).toHaveLength(2);
  });
});

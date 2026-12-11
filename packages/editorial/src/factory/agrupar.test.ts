import { describe, expect, it } from 'vitest';
import { agruparPorAssunto, anterioresDoMesmoAssunto, mesmoAssunto, palavrasDoTitulo, MAX_JUNTOS } from './agrupar';
import type { Evidence } from '../types';

const ev = (over: Partial<Evidence> & { title: string; url: string }): Evidence => ({
  id: `ev_${over.url.length}`, sourceId: 'x', canonicalUrl: over.url, text: 'MOCK texto', sha256: 'h', fetchedAt: '2026-12-11T00:00:00Z',
  publishedAt: '2026-12-11T00:00:00Z', suspicious: false, sourceTier: 'primary', ...over,
} as Evidence);
const item = (id: string, sourceId: string, title: string, over: Partial<Evidence> = {}) =>
  ({ articleId: id, sourceId, evidence: ev({ title, url: `https://${sourceId}.test/${id}`, sourceId, ...over }) });

describe('agrupar itens do mesmo assunto (11/12/2026)', () => {
  it('palavras do título: sem acento, sem palavras vazias, números com 2+ dígitos', () => {
    expect([...palavrasDoTitulo('Smiles cria categorias vitalícias para clientes da Gol em 2027')].sort())
      .toEqual(['2027', 'categorias', 'cria', 'gol', 'smiles', 'vitalicias'].sort());
  });

  it('mesmo assunto em fontes diferentes: junta; assunto diferente: não junta', () => {
    const a = item('a', 'panrotas', 'Smiles cria categorias vitalícias e reforça fidelização de clientes Gol');
    const b = item('b', 'pontos-pra-voar', 'Smiles lança categorias vitalícias para clientes Diamante da Gol');
    const c = item('c', 'mestre-das-milhas', 'Azul Fidelidade e Netshoes dão até 16 pontos por real');
    expect(mesmoAssunto(a.evidence, b.evidence)).toBe(true);
    expect(mesmoAssunto(a.evidence, c.evidence)).toBe(false);
    const g = agruparPorAssunto([a, b, c]);
    expect(g.map((x) => [x.lider.articleId, x.juntos.map((j) => j.articleId)])).toEqual([['a', ['b']], ['c', []]]);
  });

  it('não junta itens da mesma fonte, nem fora da janela de 72 h', () => {
    const a = item('a', 'panrotas', 'Smiles cria categorias vitalícias e reforça fidelização de clientes Gol');
    const mesmaFonte = item('b', 'panrotas', 'Smiles lança categorias vitalícias para clientes Diamante da Gol');
    const antiga = item('c', 'pontos-pra-voar', 'Smiles lança categorias vitalícias para clientes Diamante da Gol', { publishedAt: '2026-12-01T00:00:00Z' });
    expect(agruparPorAssunto([a, mesmaFonte, antiga]).every((g) => g.juntos.length === 0)).toBe(true);
  });

  it('blog fora da lista DP-59 não lidera nem entra em grupo (continua só como pista)', () => {
    const a = item('a', 'panrotas', 'Smiles cria categorias vitalícias e reforça fidelização de clientes Gol');
    const blog = item('b', 'blog-qualquer', 'Smiles lança categorias vitalícias para clientes Diamante da Gol', { sourceTier: 'secondary', url: 'https://blog.example/b' });
    const g = agruparPorAssunto([blog, a]);
    expect(g.map((x) => [x.lider.articleId, x.juntos.length])).toEqual([['b', 0], ['a', 0]]);
  });

  it('o líder é o primeiro na ordem dada e recebe no máximo MAX_JUNTOS', () => {
    const titulo = 'LATAM Pass dá bônus de 25% nas transferências do Porto Bank';
    const itens = ['s1', 's2', 's3', 's4', 's5', 's6'].map((s, i) => item(`i${i}`, s, titulo));
    const g = agruparPorAssunto(itens);
    expect(g[0]!.lider.articleId).toBe('i0');
    expect(g[0]!.juntos).toHaveLength(MAX_JUNTOS);
    expect(g.slice(1).map((x) => [x.lider.articleId, x.juntos.map((j) => j.articleId)])).toEqual([['i4', ['i5']]]);
  });

  it('palavras do setor não bastam: dois títulos genéricos sobre programas de fidelidade não se juntam', () => {
    const a = item('a', 's1', 'ENSAIO: comissão fictícia aprova relatório sobre programas de fidelidade');
    const b = item('b', 's2', 'ENSAIO: associação fictícia publica guia de boas práticas para programas de fidelidade');
    const c = item('c', 's3', 'Livelo e Esfera mudam regras de pontos no cartão');
    const d = item('d', 's4', 'Inter e Nubank mudam regras de pontos no cartão');
    expect(mesmoAssunto(a.evidence, b.evidence)).toBe(false);
    expect(mesmoAssunto(c.evidence, d.evidence)).toBe(false);
  });

  it('entre rodadas: junta matéria barrada na checagem nas últimas 72 h, de outra fonte; nunca publicada nem barrada na triagem', () => {
    const agora = Date.parse('2026-12-11T06:00:00Z');
    const lider = item('novo', 'pontos-pra-voar', 'Smiles lança categorias vitalícias para clientes Diamante da Gol');
    const reg = (id: string, src: string, status: string, blockers: string[], updatedAt = '2026-12-11T03:35:00Z') => ({
      articleId: id, status, blockers, updatedAt, evidences: [item(id, src, 'Smiles cria categorias vitalícias e reforça fidelização de clientes Gol').evidence],
    });
    const out = anterioresDoMesmoAssunto(lider, [], [
      reg('barrada', 'panrotas', 'bloqueado', ['unsupported_claim']),
      reg('publicada', 'mestre-das-milhas', 'publicado', []),
      reg('triagem', 'melhores-destinos', 'bloqueado', ['not_relevant']),
      reg('velha', 'passageiro-de-primeira', 'bloqueado', ['unsupported_claim'], '2026-12-07T00:00:00Z'),
      reg('mesmafonte', 'pontos-pra-voar', 'bloqueado', ['unsupported_claim']),
    ], agora);
    expect(out.map((o) => o.articleId)).toEqual(['barrada']);
  });
});

// Telas do Market Data (variação C) e da home, renderizadas no servidor: o que aparece quando falta dado.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CampanhasPublicas, ParPublico } from '@/app/api/_lib/campanhas-publicas';
import { HubC } from '../../app/(portal)/indicadores/_proposta/hub';
import { CartaoParLn } from '../../app/(portal)/indicadores/_proposta/pecas';
import { TransferenciasProposta, lerFiltrosTransf } from '../../app/(portal)/indicadores/_proposta/transferencias';
import { CartaoPar } from '../../app/(portal)/_components/market';
import { ArticleGrid, Section } from '../../app/(portal)/_components/ui';
import { tituloProprio } from '../../app/(portal)/_lib/home';
import { nomesDoPar, textosDoPar } from '../../app/(portal)/_lib/seo-textos';
import type { Article } from '../../app/(portal)/_lib/types';

const par = (d: string, x: Partial<ParPublico> = {}): ParPublico => ({
  slug: `livelo-${d}`, chave: `transfer_bonus|livelo|${d}`, rotulo: `Livelo → ${d}`, tipo: 'transfer_bonus', origem: { id: 'livelo', nome: 'Livelo' }, destino: { id: d, nome: d },
  veredito: { estado: 'sem_campanha', frase: 'Sem campanha.', selo: 'Sem campanha agora' }, minimoBonus12m: null, mediaBonus12m: 80, maiorBonus12m: 100, campanhas12m: 6,
  intervaloDias: 20, diasDesdeUltima: 10, ultima: { bonus: 80, vistaEm: '2026-12-01T12:00:00.000Z' }, vigente: null, vigenteAte: null, proximoBonus30d: null, ...x,
});
const dados = (pares: ParPublico[]): CampanhasPublicas => ({ atualizadoEm: '2026-12-23T12:00:00.000Z', pares, mapa: { mes: '2026-12', ligacoes: [] }, indice: null });
const semRitmo = { intervaloDias: 3, diasDesdeUltima: 75 };
const hub = (camp: CampanhasPublicas | null) => renderToStaticMarkup(<HubC camp={camp} mil={null} car={null} />);
const decisao = (html: string) => html.slice(html.indexOf('id="decisao"'), html.indexOf('</section>', html.indexOf('id="decisao"')));

describe('HubC: "Vale transferir agora?"', () => {
  it('sem par no ar mostra o estado vazio com caminho para o retorno provável', () => {
    const html = decisao(hub(dados([par('smiles')])));
    expect(html).toContain('Nenhuma transferência bonificada no ar');
    expect(html).toContain('href="/indicadores/transferencias#g-voltam"');
    expect(html).not.toContain('0 pares');
    expect(html).not.toContain('mkp-colunas');
  });
  it('sem nenhum ritmo confirmado o caminho é a lista de pares', () => {
    const html = decisao(hub(dados([par('smiles', semRitmo)])));
    expect(html).toContain('href="/indicadores/transferencias"');
    expect(html).not.toContain('quando costuma voltar');
  });
  it('falha de leitura não vira "nenhuma no ar"', () => {
    const html = decisao(hub(null));
    expect(html).toContain('Campanhas indisponíveis no momento');
    expect(html).not.toContain('Nenhuma transferência');
  });
  it('par no ar com histórico curto também aparece', () => {
    const html = decisao(hub(dados([par('smiles', { vigente: { bonus: 70, posicao: null, nota: null, todosOsParceiros: false }, veredito: { estado: 'aprendendo', frase: 'x', selo: 'Ainda aprendendo' } })])));
    expect(html).toContain('Histórico ainda curto');
    expect(html).toContain('/indicadores/transferencias/livelo-smiles');
  });
});

describe('ritmo nas telas', () => {
  it('os cartões só dizem de quanto em quanto tempo volta com o ritmo confirmado', () => {
    expect(renderToStaticMarkup(<CartaoParLn p={par('smiles')} href="/x" />)).toContain('volta a cada ~20 dias');
    expect(renderToStaticMarkup(<CartaoParLn p={par('smiles', semRitmo)} href="/x" />)).not.toContain('volta a cada');
    expect(renderToStaticMarkup(<CartaoPar p={par('smiles')} agora="x" />)).toContain('costuma voltar a cada 20 dias');
    expect(renderToStaticMarkup(<CartaoPar p={par('smiles', semRitmo)} agora="x" />)).not.toContain('costuma voltar');
  });
  it('"Quando costuma voltar" traz só pares com ritmo; os demais são contados e ficam na própria seção', () => {
    const html = renderToStaticMarkup(<TransferenciasProposta p="c" f={lerFiltrosTransf({})} sp="" d={dados([
      par('smiles'), par('latam', semRitmo), par('azul', { intervaloDias: null }), par('all', { veredito: { estado: 'aprendendo', frase: 'x', selo: 'Ainda aprendendo' } }),
    ])} />);
    const secao = (id: string) => html.slice(html.indexOf(`aria-labelledby="${id}"`), html.indexOf('</section>', html.indexOf(`aria-labelledby="${id}"`)));
    expect(secao('g-voltam')).toContain('livelo-smiles');
    expect(secao('g-voltam')).not.toMatch(/livelo-(latam|azul|all)/);
    expect(secao('g-voltam')).toContain('Outros 2 pares não têm');
    expect(secao('g-semritmo')).toContain('Sem intervalo regular (2)');
    expect(secao('g-semritmo')).toMatch(/livelo-latam[\s\S]*livelo-azul|livelo-azul[\s\S]*livelo-latam/);
    expect(secao('g-outros')).toContain('livelo-all');
    expect(secao('g-outros')).not.toMatch(/livelo-(latam|azul|smiles)/);
  });
});

describe('textos da página do par', () => {
  const resumo = { campanhas12m: 6, media12m: 80, maximo12m: 100, minimo12m: 60, intervaloDias: 3, diasDesdeUltima: 5, proximoBonus30d: null, veredito: { estado: 'x', frase: 'x', selo: 'x' }, vigenteAte: null };
  const textos = (x: Partial<typeof resumo>) => {
    const d = { chave: 'transfer_bonus|livelo|smiles', slug: 'livelo-smiles', rotulo: 'Livelo → Smiles', campanhas: [], resumo: { ...resumo, ...x }, proprias: 5 };
    return textosDoPar(d, nomesDoPar(d));
  };
  it('"costuma aparecer a cada" e a pergunta só com o ritmo confirmado', () => {
    expect(textos({}).abertura).toContain('costuma aparecer a cada 3 dias');
    expect(textos({}).perguntas.some((q) => q.p === 'Quando costuma voltar?')).toBe(true);
    expect(textos({ diasDesdeUltima: 75 }).abertura).not.toContain('costuma aparecer');
    expect(textos({ diasDesdeUltima: 75 }).perguntas.some((q) => q.p === 'Quando costuma voltar?')).toBe(false);
  });
});

describe('seções da home', () => {
  const materia = { slug: 'm', title: 'Matéria', summary: 'Resumo', editoriaSlug: 'bancos', publishedAt: '2026-12-01T12:00:00.000Z', mock: true } as Article;
  it('esconder a editoria não esconde o selo de exemplo', () => {
    const html = renderToStaticMarkup(<ArticleGrid items={[materia]} hideEditoria />);
    expect(html).toContain('ln-mock');
    const selos = (x: string) => x.match(/class="ln-badge[ "]/g)?.length ?? 0;
    expect(selos(html)).toBe(selos(renderToStaticMarkup(<ArticleGrid items={[materia]} />)) - 1);
  });
  it('título escrito pela redação marca a seção; o padrão, não', () => {
    expect([undefined, '', '  ', 'Destaques', ' destaques '].map(tituloProprio)).toEqual([false, false, false, false, false]);
    expect(tituloProprio('Em foco')).toBe(true);
    expect(renderToStaticMarkup(<Section title="Em foco" id="destaques" tituloProprio>x</Section>)).toContain('class="pt-section pt-section--titulo-proprio"');
    expect(renderToStaticMarkup(<Section title="Destaques" id="destaques">x</Section>)).toContain('class="pt-section"');
  });
});

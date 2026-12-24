// Chamadas para guias e estudos fora das próprias seções: capa, matéria, programa e busca.
import Link from 'next/link';
import { minutosDe } from '@/conteudo';
import { conteudoDaBusca, conteudoDaCapa, conteudoDaMateria, conteudoDoPrograma, type Escolha } from '@/conteudo/escolher';
import type { Conteudo } from '@/conteudo/tipos';
import { diaSP } from '../../_lib/dia-sp';
import { Arrow } from '../ui';

const Linha = ({ secao, c }: Escolha) => (
  <li><Link href={`/${secao}/${c.slug}`}>{c.titulo}</Link><span>{secao === 'guias' ? 'Guia' : 'Estudo'}, {minutosDe(c)} min de leitura</span></li>
);

function Lista({ id, titulo, itens, nivel = 2 }: { id: string; titulo: string; itens: Escolha[]; nivel?: 2 | 3 }) {
  if (!itens.length) return null;
  const H = `h${nivel}` as const;
  return (
    <section className="ct-chama" aria-labelledby={id} data-testid={id}>
      <H id={id}>{titulo}</H>
      <ul>{itens.map((i) => <Linha key={i.c.slug} {...i} />)}</ul>
    </section>
  );
}

export const GuiasDaMateria = ({ slug, titulo, resumo }: { slug: string; titulo: string; resumo: string }) =>
  <Lista id="para-entender" titulo="Para entender o assunto" itens={conteudoDaMateria({ slug, titulo, resumo })} />;

export const GuiasDoPrograma = ({ slug, nome }: { slug: string; nome: string }) =>
  <Lista id="guias-do-programa" titulo={`Guias e estudos sobre ${nome}`} itens={conteudoDoPrograma(slug)} />;

export const GuiasNaBusca = ({ q }: { q: string }) => <Lista id="busca-guias" titulo="Guias e estudos" itens={conteudoDaBusca(q)} />;

const Coluna = ({ secao, titulo, itens, mais }: { secao: 'guias' | 'estudos'; titulo: string; itens: Conteudo[]; mais: string }) => (
  <div className="ct-chama">
    <h3>{titulo}</h3>
    <ul>{itens.map((c) => <li key={c.slug}><Link href={`/${secao}/${c.slug}`}>{c.titulo}</Link><span>{minutosDe(c)} min de leitura</span></li>)}</ul>
    <Link href={`/${secao}`} className="pt-more">{mais}<Arrow /></Link>
  </div>
);

/** Faixa da capa: três guias e três estudos. */
export function GuiasNaCapa() {
  const { guias, estudos } = conteudoDaCapa(diaSP(new Date().toISOString()));
  if (!guias.length && !estudos.length) return null;
  return (
    <section className="pt-section ct-capa" aria-labelledby="capa-guias" data-testid="capa-guias">
      <h2 id="capa-guias" className="pt-sr">Guias e estudos</h2>
      <Coluna secao="guias" titulo="Guias de pontos e milhas" itens={guias} mais="Ver todos os guias" />
      <Coluna secao="estudos" titulo="Estudos com dados próprios" itens={estudos} mais="Ver todos os estudos" />
    </section>
  );
}

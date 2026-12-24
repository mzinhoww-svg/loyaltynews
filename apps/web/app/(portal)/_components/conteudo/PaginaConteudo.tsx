// Página de guia e de estudo: a mesma coluna de leitura da matéria, com índice ao lado.
import { Breadcrumb } from '@ln/ui';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { atualizadoDe, linkValido, minutosDe, type Secao } from '@/conteudo';
import { lerCorpo } from '@/conteudo/corpo';
import type { Conteudo } from '@/conteudo/tipos';
import { NOME_SECAO, ldDoConteudo, materiasDoConteudo } from '../../_lib/conteudo';
import { formatDate } from '../../_lib/format';
import { INSTITUTIONAL_AUTHOR, SITE_URL } from '../../_lib/site';
import { Compartilhar } from '../Compartilhar';
import { ListaFontes } from '../ListaFontes';
import { ListaMaterias } from '../ListaMaterias';
import { DadosEstruturados } from '../PaginaLd';
import { Corpo } from './Corpo';

const dia = (d: string) => <time dateTime={d}>{formatDate(`${d}T12:00:00-03:00`)}</time>;

function Indice({ secao, c }: { secao: Secao; c: Conteudo }) {
  const titulos = lerCorpo(c.corpo).flatMap((b) => (b.tipo === 'h2' ? [b] : []));
  return (
    <nav className="ct-indice" aria-labelledby="ct-indice-t">
      <h2 id="ct-indice-t">{secao === 'guias' ? 'Neste guia' : 'Neste estudo'}</h2>
      <ol>
        {titulos.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.texto}</a></li>)}
        <li><a href="#perguntas">Perguntas frequentes</a></li>
      </ol>
    </nav>
  );
}

export async function PaginaConteudo({ secao, c, extrasLd = [], abertura, fecho }: { secao: Secao; c: Conteudo; extrasLd?: readonly object[]; abertura?: ReactNode; fecho?: ReactNode }) {
  const materias = await materiasDoConteudo(c);
  const relacionados = c.relacionados.filter((r) => linkValido(r.href));
  return (
    <>
      <DadosEstruturados ld={[...ldDoConteudo(secao, c), ...extrasLd]} />
      <div className="ct-pagina">
        <article className="pt-article">
          <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: NOME_SECAO[secao], href: `/${secao}` }, { label: c.titulo }]} />
          <h1>{c.titulo}</h1>
          <div className="pt-byline">
            <span>{INSTITUTIONAL_AUTHOR}</span>
            <span>{c.atualizadoEm ? 'Atualizado em ' : 'Publicado em '}{dia(atualizadoDe(c))}</span>
            <span>{minutosDe(c)} min de leitura</span>
          </div>
          <Compartilhar url={`${SITE_URL}/${secao}/${c.slug}`} titulo={c.titulo} />
          {abertura}
          <aside className="pt-resumo" aria-labelledby="em-resumo"><h2 id="em-resumo">Em resumo</h2><p>{c.resposta}</p></aside>
          <Corpo corpo={c.corpo} />
          <section className="ct-perguntas" aria-labelledby="perguntas">
            <h2 id="perguntas">Perguntas frequentes</h2>
            <dl>{c.perguntas.map((q) => <div key={q.p}><dt>{q.p}</dt><dd>{q.r}</dd></div>)}</dl>
          </section>
          {fecho}
          <section className="ct-liga" aria-labelledby="ct-continue">
            <h2 id="ct-continue">Continue por aqui</h2>
            <ul>{relacionados.map((r) => <li key={r.href}><Link href={r.href}>{r.rotulo}</Link>{r.nota ? <span>{r.nota}</span> : null}</li>)}</ul>
          </section>
          {materias.length ? <section className="ct-materias" aria-labelledby="ct-noticias"><h2 id="ct-noticias">Notícias sobre o assunto</h2><ListaMaterias itens={materias} /></section> : null}
          <section className="pt-sources" aria-labelledby="fontes"><h2 id="fontes">Fontes e referências</h2><ListaFontes fontes={c.fontes} /></section>
        </article>
        <Indice secao={secao} c={c} />
      </div>
    </>
  );
}

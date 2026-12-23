// LN 2027, Fase 5 (flag lnPro): página do fornecedor (descrição, soluções, cases, site) e o formulário "Pedir apresentação".
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Painel, Selo, SeloLogo } from '@ln/ui';
import { TopoSecao } from '../../../_components/secao/Secao';
import { ROTULO_SOLUCAO } from '@/app/api/_lib/ln-fornecedores';
import { textoPatrocinador } from '@/lib/ln/conta';
import { lerFornecedor } from '../_dados';
import { PedirApresentacao } from '../_components/PedirApresentacao';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = await lerFornecedor((await params).slug);
  if (!f) return { title: 'Página não encontrada' };
  return {
    title: `${f.nome}: fornecedor do mercado de fidelidade`,
    description: f.resumo,
    alternates: { canonical: `/pro/fornecedores/${f.slug}` },
  };
}

export default async function FornecedorPage({ params }: Props) {
  const f = await lerFornecedor((await params).slug);
  if (!f) notFound();
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      <TopoSecao titulo={f.nome} trilha={[{ label: 'Pro' }, { label: 'Fornecedores', href: '/pro/fornecedores' }, { label: f.nome }]} />
      <div className="lnf-cab">
        <SeloLogo nome={f.nome} src={f.logo} tamanho="grande" />
        {f.patrocinado ? <Selo tipo="patrocinado" /> : null}
        {f.site ? <a className="lnk-btn lnk-btn--quieto" href={f.site} target="_blank" rel="noopener noreferrer nofollow">Visitar o site</a> : null}
      </div>
      <div className="lnf-detalhe">
        <div className="lnk-pilha" style={{ gap: 24 }}>
          <Painel titulo="Sobre" id="sobre">
            <p className="lnf-texto">{f.descricao}</p>
          </Painel>
          <Painel titulo="Soluções" id="solucoes">
            <ul className="lnf-solucoes">
              {f.solucoes.map((s) => <li key={s}><a href={`/pro/fornecedores?solucao=${s}`}>{ROTULO_SOLUCAO[s]}</a></li>)}
            </ul>
          </Painel>
          {f.cases.length ? (
            <Painel titulo="Cases" id="cases">
              <ul className="lnf-cases">
                {f.cases.map((c) => (
                  <li key={c.titulo}>
                    <h3>{c.titulo}</h3>
                    <p>{c.resumo}</p>
                    {c.url ? <p><a href={c.url} target="_blank" rel="noopener noreferrer nofollow">Ver o case completo</a></p> : null}
                  </li>
                ))}
              </ul>
            </Painel>
          ) : null}
        </div>
        <Painel titulo="Pedir apresentação" id="pedir" subtitulo={`Conte o que você procura e a equipe da LN encaminha o pedido para ${f.nome}.`}>
          <PedirApresentacao slug={f.slug} nome={f.nome} textoConsentimento={textoPatrocinador(f.nome).texto} />
        </Painel>
      </div>
    </div>
  );
}

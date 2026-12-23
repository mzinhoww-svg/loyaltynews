// LN 2027, Fase 4 (flag lnPatrocinio): página do webinar com inscrição. Desligada, rascunho ou slug inexistente = 404.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EstadoErro, Selo, SeloLogo } from '@ln/ui';
import { TopoSecao } from '../../_components/secao/Secao';
import { Inscricao } from '../_components/Inscricao';
import { ROTULO_STATUS, dataHora, duracao, lerWebinar, logoDoPatrocinador, webinarsLigados } from '../_components/dados';
import '../webinars.css';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!webinarsLigados()) return { title: 'Página não encontrada' };
  const w = await lerWebinar((await params).slug);
  if (!w || w === 'erro') return { title: 'Webinar' };
  return {
    title: `${w.titulo} | Webinar`,
    description: w.descricao.slice(0, 160),
    alternates: { canonical: `/webinars/${w.slug}` },
    ...(w.status === 'cancelado' ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function WebinarPage({ params }: Props) {
  if (!webinarsLigados()) notFound();
  const w = await lerWebinar((await params).slug);
  if (w === 'erro') {
    return (
      <div data-estilo="ln" className="lnk-tela pes">
        <TopoSecao titulo="Webinar" trilha={[{ label: 'Webinars', href: '/webinars' }]} />
        <EstadoErro href="/webinars">Não foi possível carregar este webinar agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  if (!w) notFound();
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      <TopoSecao titulo={w.titulo} trilha={[{ label: 'Webinars', href: '/webinars' }, { label: w.titulo }]} />
      <div className="lnw-detalhe">
        <div className="lnk-pilha">
          <div className="lnw-cartao__topo">
            <span className={`lnw-status is-${w.status}`}>{ROTULO_STATUS[w.status]}</span>
            {w.patrocinador ? <Selo tipo="patrocinado" /> : null}
          </div>
          <p className="lnw-quando"><time dateTime={w.inicio}>{dataHora(w.inicio)}</time><span>Duração: {duracao(w.duracaoMin)}</span></p>
          {w.patrocinador ? (
            <p className="lnw-patrocinio">
              <SeloLogo nome={w.patrocinador.nome} src={logoDoPatrocinador(w.patrocinador)} tamanho="grande" />
              <span>Patrocínio de <strong>{w.patrocinador.nome}</strong></span>
            </p>
          ) : null}
          <div className="lnw-descricao">{w.descricao.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
        </div>
        <aside aria-label="Inscrição">
          {w.status === 'cancelado' ? (
            <div className="lnw-form" role="status">
              <h2 className="lnk-painel__titulo">Webinar cancelado</h2>
              <p>Este encontro não vai acontecer. Veja os <a href="/webinars">próximos webinars</a>.</p>
            </div>
          ) : (
            <Inscricao slug={w.slug} gravado={w.status === 'gravado'} patrocinador={w.patrocinador?.nome ?? null} textoConsentimento={w.consentimento?.texto ?? null} />
          )}
        </aside>
      </div>
    </div>
  );
}

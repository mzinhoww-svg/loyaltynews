// LN 2027, Fase 5 (flag lnPro): página do estudo com o formulário de download. Desligada, inexistente ou não publicado = 404.
// O PDF só sai pelo POST de download (formulário; estudo Pro exige a Conta LN). O consentimento ao patrocinador é separado e desmarcado.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BotaoLink, EstadoErro, Selo, SeloLogo } from '@ln/ui';
import { textoPatrocinador } from '@/lib/ln/conta';
import { TopoSecao } from '../../../_components/secao/Secao';
import { logoDe } from '../../../indicadores/_proposta/logos';
import { dataPorExtenso, estudosLigados, leitorDoEstudo, lerEstudo, tamanhoLegivel } from '../_lib/dados';
import { Baixar } from '../_components/Baixar';
import '../estudos.css';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const e = await lerEstudo(slug);
  if (!e) return { title: 'Página não encontrada' };
  return { title: e.titulo, description: e.resumo.slice(0, 160), alternates: { canonical: `/pro/estudos/${e.slug}` } };
}

export default async function EstudoPage({ params }: Props) {
  if (!estudosLigados()) notFound();
  const { slug } = await params;
  const e = await lerEstudo(slug);
  if (e === undefined) notFound();
  const crumbs = [{ label: 'Pro', href: '/pro' }, { label: 'Estudos', href: '/pro/estudos' }, { label: e?.titulo ?? 'Estudo' }];
  if (e === null) {
    return (
      <div data-estilo="ln" className="lnk-tela pes">
        <TopoSecao titulo="Estudo" trilha={crumbs} />
        <EstadoErro href={`/pro/estudos/${slug}`}>Não foi possível carregar o estudo agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  const leitor = await leitorDoEstudo();
  const precisaEntrar = e.acesso === 'pro' && !leitor?.pro;
  const consentimento = e.patrocinador ? textoPatrocinador(e.patrocinador.nome).texto : null;
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      <TopoSecao titulo={e.titulo} trilha={crumbs} />
      <div className="lne-detalhe">
        <section className="lnk-pilha" aria-labelledby="sobre-estudo">
          <h2 id="sobre-estudo" className="lnk-sr">Sobre o estudo</h2>
          <div className="lne-meta">
            {e.acesso === 'pro' ? <span className="lne-pro" title="Exclusivo para quem tem a Conta LN">Pro</span> : null}
            {e.publicadoEm ? <span>Publicado em {dataPorExtenso(e.publicadoEm)}</span> : null}
            {e.tamanho ? <span>PDF, {tamanhoLegivel(e.tamanho)}</span> : null}
          </div>
          <p className="lne-resumo">{e.resumo}</p>
          {e.patrocinador ? (
            <div className="lne-patrocinio">
              <SeloLogo nome={e.patrocinador.nome} src={e.patrocinador.logo ?? logoDe(e.patrocinador.nome)} tamanho="grande" />
              <p>Este estudo tem patrocínio de <strong>{e.patrocinador.nome}</strong>. A redação da LN escreve e decide o conteúdo.</p>
              <Selo tipo="patrocinado" />
            </div>
          ) : null}
        </section>
        {precisaEntrar ? (
          <section className="lne-form" aria-labelledby="entrar-estudo" data-testid="estudo-entrar">
            <h2 id="entrar-estudo">Estudo exclusivo do Pro</h2>
            <p>Entre na sua Conta LN para baixar este estudo. Por tempo limitado, o acesso Pro é grátis para quem tem a conta.</p>
            <div className="lnk-linha" style={{ gap: 12, flexWrap: 'wrap' }}>
              <BotaoLink href={`/conta/entrar?destino=${encodeURIComponent(`/pro/estudos/${e.slug}`)}`} variante="acao">Entrar na conta</BotaoLink>
            </div>
          </section>
        ) : (
          <Baixar
            slug={e.slug}
            titulo={e.titulo}
            consentimento={consentimento}
            inicial={leitor ? { nome: leitor.nome, email: leitor.email, empresa: leitor.empresa, cargo: leitor.cargo } : null}
          />
        )}
      </div>
    </div>
  );
}

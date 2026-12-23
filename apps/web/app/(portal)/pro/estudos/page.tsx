// LN 2027, Fase 5 (flag lnPro): lista de estudos publicados. Desligada = 404. Estudo patrocinado leva o selo "Patrocinado";
// estudo exclusivo do Pro leva a marca "Pro" (grátis para quem tem a Conta LN enquanto a cobrança está desligada).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EstadoErro, EstadoVazio, Selo, SeloLogo } from '@ln/ui';
import { TopoSecao } from '../../_components/secao/Secao';
import { logoDe } from '../../indicadores/_proposta/logos';
import { dataPorExtenso, estudosLigados, lerEstudos } from './_lib/dados';
import { robotsDaLista } from '../../_lib/lista-vazia';
import './estudos.css';

export const dynamic = 'force-dynamic';

const TITULO = 'Estudos';
const LEAD = 'Pesquisas e relatórios sobre fidelidade no Brasil, em PDF. Preencha um formulário curto e baixe na hora.';

export async function generateMetadata(): Promise<Metadata> {
  if (!estudosLigados()) return { title: 'Página não encontrada' };
  // Sem estudo publicado: fora do índice até a redação publicar o primeiro.
  const robots = robotsDaLista((await lerEstudos())?.length);
  return { title: 'Estudos sobre fidelidade', description: LEAD, alternates: { canonical: '/pro/estudos' }, ...robots };
}

export default async function EstudosPage() {
  if (!estudosLigados()) notFound();
  const estudos = await lerEstudos();
  const cabeca = <TopoSecao titulo={TITULO} lead={LEAD} trilha={[{ label: 'Pro', href: '/pro' }, { label: 'Estudos' }]} />;
  if (!estudos) {
    return (
      <div data-estilo="ln" className="lnk-tela pes">
        {cabeca}
        <EstadoErro href="/pro/estudos">Não foi possível carregar os estudos agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      {cabeca}
      {estudos.length === 0 ? (
        <EstadoVazio titulo="Nenhum estudo publicado ainda">Os primeiros estudos aparecem aqui assim que forem publicados.</EstadoVazio>
      ) : (
        <ul className="lne-lista" data-testid="lista-estudos">
          {estudos.map((e) => (
            <li key={e.slug} className="lne-cartao">
              <div className="lne-meta lne-cartao__data">
                {e.acesso === 'pro' ? <span className="lne-pro" title="Exclusivo para quem tem a Conta LN">Pro</span> : null}
                {e.publicadoEm ? <span>{dataPorExtenso(e.publicadoEm)}</span> : null}
              </div>
              <div>
                <h2><a href={`/pro/estudos/${e.slug}`}>{e.titulo}</a></h2>
                <p className="lne-resumo">{e.resumo}</p>
              </div>
              {e.patrocinador ? (
                <div className="lne-patrocinio">
                  <SeloLogo nome={e.patrocinador.nome} src={e.patrocinador.logo ?? logoDe(e.patrocinador.nome)} />
                  <p className="lne-meta">Patrocínio de {e.patrocinador.nome}</p>
                  <Selo tipo="patrocinado" />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

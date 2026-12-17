import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, Painel, TituloTela } from '@ln/ui';
import { findModule } from '@/lib/studio/modules';
import { apiWebinars } from '@/lib/studio/rotas-webinars';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireModule, requireStudio } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { CamposWebinar } from '../CamposWebinar';
import { criarWebinarAction } from '../actions';

export const metadata: Metadata = { title: 'Novo webinar', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function NovoWebinarPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  await requireModule(findModule('webinars')!);
  await requireStudio(['admin', 'editor_chefe', 'editor', 'comercial']);
  const { tipo, aviso } = await searchParams;
  const r = await apiWebinars.listar();
  const voltar = <BotaoLink href="/studio/webinars" variante="quieto" icone="arrow-left">Voltar</BotaoLink>;
  if (ehErro(r)) return <div data-estilo="ln" className="lnk-tela"><TituloTela titulo="Novo webinar" acao={voltar} /><EstadoErro href="/studio/webinars">{mensagemErro(r)}</EstadoErro></div>;
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela titulo="Novo webinar" subtitulo="Nasce como rascunho: não aparece no site até a chefia publicar." acao={voltar} />
      <Flash tipo={tipo} aviso={aviso} />
      <Painel titulo="Dados do webinar">
        <form action={criarWebinarAction} className="lnk-form">
          <CamposWebinar marcas={r.body.data.marcas} />
          <div className="lnk-barra-acoes">
            <span className="lnk-ajuda">Inscrição grátis, sem a Conta LN. Nada é enviado por e-mail.</span>
            <button className="lnk-btn lnk-btn--acao" type="submit">Criar rascunho</button>
          </div>
        </form>
      </Painel>
    </div>
  );
}

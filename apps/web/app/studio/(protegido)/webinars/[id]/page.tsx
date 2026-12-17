import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, Indicador, LinhaDeIndicadores, Painel, TituloTela } from '@ln/ui';
import { can } from '@ln/auth';
import { findModule } from '@/lib/studio/modules';
import { apiWebinars, linkExportacao } from '@/lib/studio/rotas-webinars';
import { ROTULO_STATUS_WEBINAR, type StatusWebinar } from '@/app/api/_lib/ln-webinars';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { CamposWebinar } from '../CamposWebinar';
import { editarWebinarAction, statusWebinarAction } from '../actions';

export const metadata: Metadata = { title: 'Webinar', robots: { index: false } };
export const dynamic = 'force-dynamic';

/** Próximos passos de status a partir do atual (sair de rascunho é da chefia; a API confere). */
const PROXIMOS: Record<StatusWebinar, { para: StatusWebinar; rotulo: string }[]> = {
  rascunho: [{ para: 'agendado', rotulo: 'Publicar como agendado' }],
  agendado: [{ para: 'ao_vivo', rotulo: 'Marcar como ao vivo' }, { para: 'gravado', rotulo: 'Marcar como gravado' }, { para: 'cancelado', rotulo: 'Cancelar' }, { para: 'rascunho', rotulo: 'Voltar para rascunho' }],
  ao_vivo: [{ para: 'gravado', rotulo: 'Marcar como gravado' }, { para: 'agendado', rotulo: 'Voltar para agendado' }],
  gravado: [{ para: 'rascunho', rotulo: 'Tirar do site (rascunho)' }],
  cancelado: [{ para: 'agendado', rotulo: 'Reabrir como agendado' }, { para: 'rascunho', rotulo: 'Voltar para rascunho' }],
};

export default async function WebinarStudioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('webinars')!);
  const { id } = await params;
  const { tipo, aviso } = await searchParams;
  const voltar = <BotaoLink href="/studio/webinars" variante="quieto" icone="arrow-left">Voltar</BotaoLink>;
  const r = await apiWebinars.obter(decodeURIComponent(id));
  if (ehErro(r)) {
    return <div data-estilo="ln" className="lnk-tela"><TituloTela titulo="Webinar" acao={voltar} /><EstadoErro href="/studio/webinars">{r.status === 404 ? 'Webinar não encontrado.' : `Não foi possível carregar o webinar. ${mensagemErro(r)}`}</EstadoErro></div>;
  }
  const w = r.body.data;
  const role = session.role;
  const escreve = can(role, 'webinars', 'update');
  const publica = can(role, 'webinars', 'publish');
  const exporta = can(role, 'leads', 'update');
  const passos = w.status === 'rascunho' && !publica ? [] : PROXIMOS[w.status];
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela titulo={w.titulo} subtitulo={`Status: ${ROTULO_STATUS_WEBINAR[w.status]}. Endereço: /webinars/${w.slug}`} acao={voltar} />
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Inscrições">
        <Indicador rotulo="Inscritos" valor={String(w.inscritos)} />
        <Indicador rotulo="Consentiram ao patrocinador" valor={w.patrocinador ? String(w.consentiram) : 'Não se aplica'} contexto={w.patrocinador ? `podem ir para ${w.patrocinador.nome}` : 'sem patrocinador'} />
      </LinhaDeIndicadores>
      {exporta ? (
        <Painel titulo="Exportar inscritos" subtitulo="CSV. Toda exportação fica registrada com quem baixou e quantas pessoas saíram.">
          <div className="lnk-linha" style={{ gap: 12 }}>
            <a className="lnk-btn lnk-btn--quieto" href={linkExportacao(w.id, false)} download>Exportar todos (uso interno)</a>
            {w.patrocinador ? <a className="lnk-btn lnk-btn--acao" href={linkExportacao(w.id, true)} download>Exportar para {w.patrocinador.nome} (só quem consentiu)</a> : null}
          </div>
        </Painel>
      ) : null}
      {escreve ? (
        <Painel titulo="Status">
          {passos.length ? (
            <div className="lnk-linha" style={{ gap: 12 }}>
              {passos.map((p) => (
                <form key={p.para} action={statusWebinarAction}>
                  <input type="hidden" name="id" value={w.id} />
                  <input type="hidden" name="status" value={p.para} />
                  <button className={`lnk-btn ${p.para === 'agendado' && w.status === 'rascunho' ? 'lnk-btn--acao' : 'lnk-btn--quieto'}`} type="submit">{p.rotulo}</button>
                </form>
              ))}
            </div>
          ) : (
            <p className="lnk-ajuda">Publicar é da chefia. Deixe o rascunho pronto e peça a publicação.</p>
          )}
        </Painel>
      ) : null}
      <Painel titulo="Dados do webinar">
        <form action={editarWebinarAction} className="lnk-form">
          <input type="hidden" name="id" value={w.id} />
          <fieldset disabled={!escreve} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 16 }}>
            <CamposWebinar w={w} marcas={w.marcas} />
          </fieldset>
          {escreve ? (
            <div className="lnk-barra-acoes">
              <span className="lnk-ajuda">Webinar publicado muda no site assim que salvar.</span>
              <button className="lnk-btn lnk-btn--acao" type="submit">Salvar</button>
            </div>
          ) : null}
        </form>
      </Painel>
    </div>
  );
}

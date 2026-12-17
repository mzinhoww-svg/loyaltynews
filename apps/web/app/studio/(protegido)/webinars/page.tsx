import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, Painel, TituloTela } from '@ln/ui';
import { can } from '@ln/auth';
import { findModule } from '@/lib/studio/modules';
import { apiWebinars, linkExportacao } from '@/lib/studio/rotas-webinars';
import { ROTULO_STATUS_WEBINAR } from '@/app/api/_lib/ln-webinars';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';

export const metadata: Metadata = { title: 'Webinars' };
export const dynamic = 'force-dynamic';

const DATA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const COR = { rascunho: 'is-prevista', agendado: 'is-ativa', ao_vivo: 'is-ativa', gravado: 'is-encerrada', cancelado: 'is-encerrada' } as const;

export default async function WebinarsStudioPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('webinars')!);
  const { tipo, aviso } = await searchParams;
  const r = await apiWebinars.listar();
  const cabeca = <TituloTela titulo="Webinars" subtitulo="Webinars gratuitos com inscrição sem conta. Rascunho primeiro; a chefia publica. Horários de Brasília." />;
  if (naoConfigurado(r)) return <div data-estilo="ln">{cabeca}<SemBanco modulo="Os webinars" /></div>;
  if (ehErro(r)) return <div data-estilo="ln">{cabeca}<EstadoErro href="/studio/webinars">Não foi possível carregar os webinars. {mensagemErro(r)}</EstadoErro></div>;
  const { itens } = r.body.data;
  const exporta = can(session.role, 'leads', 'update');
  const noAr = itens.filter((w) => w.status === 'agendado' || w.status === 'ao_vivo');
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Situação dos webinars">
        <Indicador rotulo="Próximos no site" valor={String(noAr.length)} />
        <Indicador rotulo="Rascunhos" valor={String(itens.filter((w) => w.status === 'rascunho').length)} />
        <Indicador rotulo="Inscritos" valor={String(itens.reduce((s, w) => s + w.inscritos, 0))} contexto="em todos os webinars" />
        <Indicador rotulo="Consentiram ao patrocinador" valor={String(itens.reduce((s, w) => s + w.consentiram, 0))} />
      </LinhaDeIndicadores>
      <Painel titulo="Webinars" acoes={<BotaoLink href="/studio/webinars/novo" variante="acao" icone="plus">Novo webinar</BotaoLink>}>
        {itens.length === 0 ? (
          <EstadoVazio titulo="Nenhum webinar ainda">Crie o primeiro pelo botão acima. Ele nasce como rascunho e só aparece no site depois de publicado.</EstadoVazio>
        ) : (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Webinars (role para o lado para ver todas as colunas)">
            <table className="lnk-tabela">
              <caption className="lnk-sr">Webinars</caption>
              <thead><tr><th scope="col" className="is-fixa">Webinar</th><th scope="col">Início</th><th scope="col">Status</th><th scope="col">Patrocinador</th><th scope="col">Inscritos</th><th scope="col">Consentiram</th><th scope="col">Ações</th></tr></thead>
              <tbody>
                {itens.map((w) => (
                  <tr key={w.id}>
                    <th scope="row" className="is-fixa">{w.titulo}<div className="lnk-ajuda">/webinars/{w.slug}</div></th>
                    <td>{DATA.format(new Date(w.inicio))}</td>
                    <td><span className={`lnk-status ${COR[w.status]}`}>{ROTULO_STATUS_WEBINAR[w.status]}</span></td>
                    <td>{w.patrocinador?.nome ?? 'Sem patrocinador'}</td>
                    <td className="lnk-num">{w.inscritos}</td>
                    <td className="lnk-num">{w.patrocinador ? w.consentiram : 'Não se aplica'}</td>
                    <td>
                      <div className="lnk-linha" style={{ gap: 8 }}>
                        <BotaoLink href={`/studio/webinars/${encodeURIComponent(w.id)}`} variante="quieto">Abrir</BotaoLink>
                        {exporta && w.inscritos > 0 ? <a className="lnk-btn lnk-btn--quieto" href={linkExportacao(w.id, false)} download>Exportar CSV</a> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </div>
  );
}

import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, Painel, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiEstudos, type EstudoStudio } from '@/lib/studio/rotas-estudos';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { dataCurta } from '@/lib/ln/programas';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { COR_STATUS, ROTULO_ACESSO, ROTULO_STATUS, programado } from './_rotulos';

export const metadata: Metadata = { title: 'Estudos' };
export const dynamic = 'force-dynamic';

export default async function EstudosStudioPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('estudos')!);
  const { tipo, aviso } = await searchParams;
  const r = await apiEstudos.listar();
  const cabeca = (
    <TituloTela
      titulo="Estudos"
      subtitulo="Estudos em PDF de /pro/estudos. O leitor baixa depois de preencher nome e e-mail; estudo Pro exige a Conta LN. A redação cria o rascunho e a chefia publica."
    />
  );
  if (naoConfigurado(r)) return <div data-estilo="ln">{cabeca}<SemBanco modulo="Os estudos" /></div>;
  if (ehErro(r)) return <div data-estilo="ln">{cabeca}<EstadoErro href="/studio/estudos">Não foi possível carregar os estudos. {mensagemErro(r)}</EstadoErro></div>;
  const itens = r.body.data;
  const podeCriar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const soma = (f: (e: EstudoStudio) => number) => itens.reduce((t, e) => t + f(e), 0);
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Estudos e downloads">
        <Indicador rotulo="Publicados" valor={String(itens.filter((e) => e.status === 'publicado' && !programado(e)).length)} />
        <Indicador rotulo="Rascunhos" valor={String(itens.filter((e) => e.status === 'rascunho').length)} />
        <Indicador rotulo="Downloads" valor={String(soma((e) => e.downloads))} contexto="pessoas únicas por estudo" />
        <Indicador rotulo="Consentiram ao patrocinador" valor={String(soma((e) => e.consentimentos))} />
      </LinhaDeIndicadores>
      <Painel titulo="Estudos" acoes={podeCriar ? <BotaoLink href="/studio/estudos/novo" variante="acao" icone="plus">Novo estudo</BotaoLink> : undefined}>
        {itens.length === 0 ? (
          <EstadoVazio titulo="Nenhum estudo cadastrado">{podeCriar ? 'Cadastre o primeiro estudo pelo botão acima, com o PDF.' : 'A redação cadastra os estudos. Eles aparecem aqui.'}</EstadoVazio>
        ) : (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Estudos (role para o lado para ver todas as colunas)">
            <table className="lnk-tabela">
              <caption className="lnk-sr">Estudos cadastrados</caption>
              <thead><tr><th scope="col" className="is-fixa">Estudo</th><th scope="col">Acesso</th><th scope="col">Status</th><th scope="col">Downloads</th><th scope="col">Consentiram</th><th scope="col">Ações</th></tr></thead>
              <tbody>
                {itens.map((e) => (
                  <tr key={e.id}>
                    <th scope="row" className="is-fixa">
                      {e.titulo}
                      <div className="lnk-ajuda">/pro/estudos/{e.slug}{e.patrocinador ? ` · patrocínio de ${e.patrocinador.nome}` : ''}</div>
                    </th>
                    <td>{ROTULO_ACESSO[e.acesso]}</td>
                    <td>
                      <span className={`lnk-status ${programado(e) ? COR_STATUS.rascunho : COR_STATUS[e.status]}`}>{programado(e) ? 'Programado' : ROTULO_STATUS[e.status]}</span>
                      {e.publicadoEm ? <div className="lnk-ajuda">{programado(e) ? 'sai em' : 'desde'} {dataCurta(e.publicadoEm)}</div> : null}
                    </td>
                    <td className="lnk-num">{e.downloads}</td>
                    <td className="lnk-num">{e.patrocinador ? e.consentimentos : 'Sem patrocinador'}</td>
                    <td><BotaoLink href={`/studio/estudos/${encodeURIComponent(e.id)}`} variante="quieto">Abrir</BotaoLink></td>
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

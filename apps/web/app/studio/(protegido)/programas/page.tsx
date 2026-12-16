import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, CampoTexto, EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, Painel, SegmentadoLinks, Selecao, SeloExemplo, SeloLogo, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiLn, type ProgramaItem } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { ROTULO_BLOCO, ROTULO_STATUS, ROTULO_TIPO, TIPOS_PROGRAMA, dataCurta } from '@/lib/ln/programas';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { criarProgramaAction } from './actions';

export const metadata: Metadata = { title: 'Programas' };
export const dynamic = 'force-dynamic';

const ABAS = { todos: 'Todos', publicados: 'Publicados', revisao: 'Em revisão', rascunhos: 'Rascunhos', semfonte: 'Sem fonte', desatualizados: 'Desatualizados' } as const;
type Aba = keyof typeof ABAS;
const filtro: Record<Aba, (p: ProgramaItem) => boolean> = {
  todos: () => true, publicados: (p) => p.noAr, revisao: (p) => p.status === 'em_revisao', rascunhos: (p) => p.status === 'rascunho',
  semfonte: (p) => p.semFonte.length > 0, desatualizados: (p) => p.desatualizado,
};
const COR_STATUS: Record<string, string> = { publicado: 'is-ativa', em_revisao: 'is-prevista', rascunho: 'is-encerrada', despublicado: 'is-encerrada' };

export default async function ProgramasStudioPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string; aba?: string }> }) {
  const { session } = await requireModule(findModule('programas')!);
  const { tipo, aviso, aba: abaQ } = await searchParams;
  const aba: Aba = abaQ && abaQ in ABAS ? (abaQ as Aba) : 'todos';
  const r = await apiLn.programas.listar();
  const cabeca = <TituloTela titulo="Programas" subtitulo="Base de programas de fidelidade. Todo bloco preenchido precisa de fonte oficial; só a chefia publica." />;
  if (naoConfigurado(r)) return <div data-estilo="ln">{cabeca}<SemBanco modulo="A base de programas" /></div>;
  if (ehErro(r)) return <div data-estilo="ln">{cabeca}<EstadoErro href="/studio/programas">Não foi possível carregar os programas. {mensagemErro(r)}</EstadoErro></div>;
  const { itens, indicadores } = r.body.data;
  const lista = itens.filter(filtro[aba]);
  const podeCriar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Situação da base">
        <Indicador rotulo="Publicados" valor={String(indicadores.publicados)} href="/studio/programas?aba=publicados" />
        <Indicador rotulo="Em revisão" valor={String(indicadores.emRevisao)} href="/studio/programas?aba=revisao" />
        <Indicador rotulo="Rascunhos" valor={String(indicadores.rascunhos)} href="/studio/programas?aba=rascunhos" />
        <Indicador rotulo="Sem fonte" valor={String(indicadores.semFonte)} href="/studio/programas?aba=semfonte" />
        <Indicador rotulo="Desatualizados" valor={String(indicadores.desatualizados)} contexto="mais de 90 dias sem verificação" href="/studio/programas?aba=desatualizados" />
      </LinhaDeIndicadores>
      <Painel titulo="Programas" acoes={podeCriar ? <BotaoLink href="#novo-programa" variante="acao" icone="plus">Novo programa</BotaoLink> : undefined}>
        <SegmentadoLinks rotulo="Filtrar programas" ativa={aba} abas={(Object.keys(ABAS) as Aba[]).map((k) => ({ id: k, rotulo: ABAS[k], contagem: itens.filter(filtro[k]).length }))} hrefs={Object.fromEntries((Object.keys(ABAS) as Aba[]).map((k) => [k, k === 'todos' ? '/studio/programas' : `/studio/programas?aba=${k}`]))} />
        {lista.length === 0 ? (
          <EstadoVazio titulo={itens.length ? 'Nada nesta aba' : 'Nenhum programa cadastrado'}>{itens.length ? 'Troque de aba para ver os outros programas.' : 'Comece pelo cadastro abaixo: nome, tipo e, depois, cada bloco com a fonte oficial.'}</EstadoVazio>
        ) : (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Programas (role para o lado para ver todas as colunas)">
            <table className="lnk-tabela">
              <caption className="lnk-sr">Programas cadastrados: {ABAS[aba]}</caption>
              <thead><tr><th scope="col" className="is-fixa">Programa</th><th scope="col">Tipo</th><th scope="col">Status</th><th scope="col">Atualizado</th><th scope="col">Pendências</th><th scope="col">Ações</th></tr></thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="is-fixa">
                      <span className="lnk-linha" style={{ flexWrap: 'nowrap' }}>
                        <SeloLogo nome={p.nome} src={p.marca?.status === 'aprovado' && p.marca.logo ? p.marca.logo : null} />
                        <span>{p.nome}{p.exemplo ? <> <SeloExemplo /></> : null}</span>
                      </span>
                    </th>
                    <td>{ROTULO_TIPO[p.tipo]}</td>
                    <td><span className={`lnk-status ${COR_STATUS[p.status]}`}>{ROTULO_STATUS[p.status]}</span>{p.noAr && p.status !== 'publicado' ? <div className="lnk-ajuda">Versão anterior no ar</div> : null}</td>
                    <td>{dataCurta(p.atualizadoEm)}</td>
                    <td>
                      {p.semFonte.length ? <span className="lnk-ajuda">Sem fonte: {p.semFonte.map((b) => ROTULO_BLOCO[b]).join(', ')}</span> : null}
                      {p.desatualizado ? <span className="lnk-ajuda">Verificar de novo (90 dias)</span> : null}
                      {!p.semFonte.length && !p.desatualizado ? <span className="lnk-ajuda">Nenhuma</span> : null}
                    </td>
                    <td><BotaoLink href={`/studio/programas/${p.id}`} variante="quieto">Abrir</BotaoLink></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
      {podeCriar ? (
        <Painel titulo="Novo programa" id="novo-programa">
          <form action={criarProgramaAction} className="lnk-form">
            <div className="lnk-campos-linha">
              <CampoTexto id="np-nome" rotulo="Nome oficial" name="nome" required minLength={2} maxLength={80} />
              <Selecao id="np-tipo" rotulo="Tipo" name="tipo" defaultValue="aerea" opcoes={TIPOS_PROGRAMA.map((t) => ({ valor: t, rotulo: ROTULO_TIPO[t] }))} />
              <CampoTexto id="np-slug" rotulo="Endereço (opcional)" name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" ajuda="Sem acento, com hífen. Vazio: sai do nome." />
            </div>
            <button className="lnk-btn lnk-btn--acao" type="submit">Criar rascunho</button>
          </form>
        </Painel>
      ) : <p className="lnk-ajuda">Seu papel só lê a base de programas.</p>}
    </div>
  );
}

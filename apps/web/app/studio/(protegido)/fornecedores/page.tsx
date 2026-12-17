// LN 2027, Fase 5 (flag lnPro): módulo Fornecedores do Studio. Lista, indicadores e cadastro.
import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, Painel, Selo, SeloLogo, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiFornecedores } from '@/lib/studio/rotas-fornecedores';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { ROTULO_SOLUCAO } from '@/app/api/_lib/ln-fornecedores';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { criarFornecedorAction } from './actions';
import { COR_STATUS, CamposFornecedor, ROTULO_STATUS } from './_campos';

export const metadata: Metadata = { title: 'Fornecedores' };
export const dynamic = 'force-dynamic';

export default async function FornecedoresStudioPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('fornecedores')!);
  const { tipo, aviso } = await searchParams;
  const r = await apiFornecedores.listar();
  const cabeca = <TituloTela titulo="Fornecedores" subtitulo="Diretório do Pro: cadastro ligado a uma marca. A ordem no site é sempre alfabética; o destaque pago só mostra o selo. Só a chefia publica." />;
  if (naoConfigurado(r)) return <div data-estilo="ln">{cabeca}<SemBanco modulo="O diretório de fornecedores" /></div>;
  if (ehErro(r)) return <div data-estilo="ln">{cabeca}<EstadoErro href="/studio/fornecedores">Não foi possível carregar os fornecedores. {mensagemErro(r)}</EstadoErro></div>;
  const { itens, indicadores, marcas } = r.body.data;
  const podeCriar = checkAccess(session, ['admin', 'editor_chefe', 'editor', 'comercial']).ok;
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Situação do diretório">
        <Indicador rotulo="Publicados" valor={String(indicadores.publicados)} />
        <Indicador rotulo="Rascunhos" valor={String(indicadores.rascunhos)} />
        <Indicador rotulo="Com destaque pago" valor={String(indicadores.comDestaque)} />
        <Indicador rotulo="Pedidos de apresentação" valor={String(indicadores.pedidos)} />
      </LinhaDeIndicadores>
      <Painel titulo="Fornecedores" acoes={podeCriar ? <BotaoLink href="#novo-fornecedor" variante="acao" icone="plus">Novo fornecedor</BotaoLink> : undefined}>
        {itens.length === 0 ? (
          <EstadoVazio titulo="Nenhum fornecedor cadastrado">Comece pelo cadastro abaixo. A marca precisa existir no módulo Marcas.</EstadoVazio>
        ) : (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Fornecedores (role para o lado para ver todas as colunas)">
            <table className="lnk-tabela">
              <caption className="lnk-sr">Fornecedores cadastrados</caption>
              <thead><tr><th scope="col" className="is-fixa">Fornecedor</th><th scope="col">Status</th><th scope="col">Soluções</th><th scope="col">Pedidos</th><th scope="col">Ações</th></tr></thead>
              <tbody>
                {itens.map((f) => (
                  <tr key={f.id}>
                    <th scope="row" className="is-fixa">
                      <span className="lnk-linha" style={{ flexWrap: 'nowrap' }}>
                        <SeloLogo nome={f.marca?.nome ?? f.slug} src={f.marca?.logo ?? null} />
                        <span>{f.marca?.nome ?? f.slug}{f.destaquePago ? <> <Selo tipo="patrocinado" dica={false} /></> : null}</span>
                      </span>
                    </th>
                    <td><span className={`lnk-status ${COR_STATUS[f.status]}`}>{ROTULO_STATUS[f.status]}</span></td>
                    <td>{f.solucoes.length ? f.solucoes.map((s) => ROTULO_SOLUCAO[s]).join(', ') : <span className="lnk-ajuda">Nenhuma</span>}</td>
                    <td>{f.pedidos.total}{f.pedidos.total ? <span className="lnk-ajuda"> ({f.pedidos.comConsentimento} autorizaram repasse)</span> : null}</td>
                    <td><BotaoLink href={`/studio/fornecedores/${f.id}`} variante="quieto">Abrir</BotaoLink></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
      {podeCriar ? (
        <Painel titulo="Novo fornecedor" id="novo-fornecedor">
          {marcas.length ? (
            <form action={criarFornecedorAction} className="lnk-form">
              <CamposFornecedor marcas={marcas} prefixo="nf" />
              <button className="lnk-btn lnk-btn--acao" type="submit">Criar rascunho</button>
            </form>
          ) : <p className="lnk-ajuda">Cadastre a marca primeiro no módulo <a href="/studio/marcas">Marcas</a>.</p>}
        </Painel>
      ) : null}
    </div>
  );
}

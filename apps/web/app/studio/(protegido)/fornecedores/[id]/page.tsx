// LN 2027, Fase 5 (flag lnPro): edição do fornecedor, publicação (chefia), pedidos de apresentação e exportação.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, EstadoVazio, Painel, Selo, SeloLogo, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiFornecedores, type PedidoFornecedor } from '@/lib/studio/rotas-fornecedores';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { SemBanco } from '../../../_components/SemBanco';
import { excluirFornecedorAction, salvarFornecedorAction, transitarFornecedorAction } from '../actions';
import { COR_STATUS, CamposFornecedor, ROTULO_STATUS } from '../_campos';

export const metadata: Metadata = { title: 'Fornecedor' };
export const dynamic = 'force-dynamic';

const dataHora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));

function Transicao({ id, para, rotulo, acao = false }: { id: string; para: string; rotulo: string; acao?: boolean }) {
  return (
    <form action={transitarFornecedorAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="para" value={para} />
      <button className={acao ? 'lnk-btn lnk-btn--acao' : 'lnk-btn lnk-btn--quieto'} type="submit">{rotulo}</button>
    </form>
  );
}

export default async function FornecedorStudioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('fornecedores')!);
  const { id } = await params;
  const { tipo, aviso } = await searchParams;
  const r = await apiFornecedores.obter(id);
  const voltar = <BotaoLink href="/studio/fornecedores" variante="quieto" icone="arrow-left">Todos os fornecedores</BotaoLink>;
  if (naoConfigurado(r)) return <div data-estilo="ln"><TituloTela titulo="Fornecedor" /><SemBanco modulo="O diretório de fornecedores" /></div>;
  if (r.status === 404) notFound();
  if (ehErro(r)) return <div data-estilo="ln"><TituloTela titulo="Fornecedor" acao={voltar} /><EstadoErro href={`/studio/fornecedores/${id}`}>Não foi possível carregar o fornecedor. {mensagemErro(r)}</EstadoErro></div>;
  const f = r.body.data;
  const nome = f.marca?.nome ?? f.slug;
  const publica = checkAccess(session, ['admin', 'editor_chefe']).ok;
  const lePedidos = checkAccess(session, ['admin', 'editor_chefe', 'comercial']).ok;
  const edita = checkAccess(session, ['admin', 'editor_chefe', 'editor', 'comercial']).ok && (f.status !== 'publicado' || publica);
  let pedidos: PedidoFornecedor[] | null = null;
  if (lePedidos) {
    const p = await apiFornecedores.pedidos(id);
    pedidos = ehErro(p) ? null : p.body.data.pedidos;
  }
  const csv = `/api/studio/fornecedores/${f.id}/leads`;
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela titulo={nome} subtitulo={<>Página: <a href={`/pro/fornecedores/${f.slug}`}>/pro/fornecedores/{f.slug}</a></>} acao={voltar} />
      <Flash tipo={tipo} aviso={aviso} />
      <Painel titulo="Situação" acoes={<span className={`lnk-status ${COR_STATUS[f.status]}`}>{ROTULO_STATUS[f.status]}</span>}>
        <div className="lnk-linha" style={{ gap: 12, alignItems: 'center' }}>
          <SeloLogo nome={nome} src={f.marca?.logo ?? null} />
          {f.destaquePago ? <Selo tipo="patrocinado" dica={false} /> : null}
          {f.marca && f.marca.status !== 'aprovado' ? <span className="lnk-ajuda">Logo da marca ainda não aprovado no módulo Marcas.</span> : null}
        </div>
        {publica ? (
          <div className="lnk-linha" style={{ gap: 8, marginTop: 12 }}>
            {f.status !== 'publicado' ? <Transicao id={f.id} para="publicado" rotulo="Publicar" acao /> : <Transicao id={f.id} para="despublicado" rotulo="Despublicar" />}
            {f.status === 'despublicado' ? <Transicao id={f.id} para="rascunho" rotulo="Voltar a rascunho" /> : null}
            {f.status === 'rascunho' && f.pedidos.total === 0 ? (
              <form action={excluirFornecedorAction}><input type="hidden" name="id" value={f.id} /><button className="lnk-btn lnk-btn--quieto" type="submit">Excluir rascunho</button></form>
            ) : null}
          </div>
        ) : <p className="lnk-ajuda" style={{ marginTop: 12 }}>Só a chefia publica e despublica.{f.status === 'publicado' ? ' Fornecedor publicado: peça à chefia para mudar.' : ''}</p>}
      </Painel>
      {edita ? (
        <Painel titulo="Cadastro" id="cadastro">
          <form action={salvarFornecedorAction} className="lnk-form">
            <input type="hidden" name="id" value={f.id} />
            <CamposFornecedor marcas={f.marcas} f={f} prefixo="ef" />
            <button className="lnk-btn lnk-btn--acao" type="submit">{f.status === 'publicado' ? 'Salvar (vai direto ao ar)' : 'Salvar'}</button>
          </form>
        </Painel>
      ) : null}
      {lePedidos ? (
        <Painel titulo="Pedidos de apresentação" id="pedidos" subtitulo={`${f.pedidos.total} ${f.pedidos.total === 1 ? 'pedido' : 'pedidos'}, ${f.pedidos.comConsentimento} com autorização para repassar ao fornecedor.`}
          acoes={f.pedidos.total ? (
            <div className="lnk-linha" style={{ gap: 8 }}>
              <a className="lnk-btn lnk-btn--quieto" href={csv} download>Exportar todos (CSV)</a>
              <a className="lnk-btn lnk-btn--acao" href={`${csv}?patrocinador=1`} download>Exportar para o fornecedor</a>
            </div>
          ) : undefined}>
          <p className="lnk-ajuda">O arquivo para o fornecedor leva só quem autorizou o repasse. Toda exportação fica registrada.</p>
          {pedidos === null ? <EstadoErro>Não foi possível carregar os pedidos.</EstadoErro> : pedidos.length === 0 ? (
            <EstadoVazio titulo="Nenhum pedido ainda">Os pedidos feitos na página do fornecedor aparecem aqui.</EstadoVazio>
          ) : (
            <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Pedidos (role para o lado para ver todas as colunas)">
              <table className="lnk-tabela">
                <caption className="lnk-sr">Pedidos de apresentação</caption>
                <thead><tr><th scope="col" className="is-fixa">Pessoa</th><th scope="col">Empresa e cargo</th><th scope="col">Mensagem</th><th scope="col">Repasse</th><th scope="col">Último pedido</th></tr></thead>
                <tbody>
                  {pedidos.map((p) => (
                    <tr key={p.id}>
                      <th scope="row" className="is-fixa">{p.nome}<div className="lnk-ajuda">{p.email}</div></th>
                      <td>{[p.empresa, p.cargo].filter(Boolean).join(', ') || <span className="lnk-ajuda">Não informado</span>}</td>
                      <td style={{ maxWidth: 360, whiteSpace: 'pre-line' }}>{p.mensagem ?? <span className="lnk-ajuda">Sem mensagem</span>}</td>
                      <td>{p.consentiu ? 'Autorizou' : 'Não autorizou'}</td>
                      <td>{dataHora(p.atualizadoEm)}{p.vezes > 1 ? <div className="lnk-ajuda">{p.vezes} pedidos</div> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Painel>
      ) : null}
    </div>
  );
}

import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { Caixa, CampoTexto, EstadoErro, EstadoVazio, Painel, SegmentadoLinks, Selecao, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { flagAtiva } from '@/lib/studio/flags';
import { apiPro, CSV_INTERESSE } from '@/lib/studio/rotas-pro';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import {
  PERIODICIDADES, PLANOS_PRO, ROTULO_ESTADO_PEDIDO, ROTULO_INTERESSE_PRO, ROTULO_PERIODICIDADE, ROTULO_PLANO, ROTULO_STATUS_ASSINATURA, reais,
  type EstadoPedido, type InteressePro, type Periodicidade, type PlanoPro, type StatusAssinatura,
} from '@/lib/ln/pro';
import { dataCurta } from '@/lib/ln/programas';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { concederAcessoAction, mudarAcessoAction, pedidoAction, salvarPlanoAction } from './actions';

// LN 2027, Fase 5 (flag lnPro): planos (sem preço enquanto tudo é grátis), acesso Pro concedido à mão, lista de interesse e,
// só com a cobrança ligada (planosPagos), pedidos com baixa manual.
export const metadata: Metadata = { title: 'Planos e acesso Pro' };
export const dynamic = 'force-dynamic';

type Aba = 'planos' | 'acesso' | 'interesse' | 'pedidos';
const ROTULO_ABA: Record<Aba, string> = { planos: 'Planos', acesso: 'Acesso', interesse: 'Interesse', pedidos: 'Pedidos' };
const rotuloPlano = (s: string) => ROTULO_PLANO[s as PlanoPro] ?? s;
const hoje = () => new Date().toISOString().slice(0, 10);

export default async function ProPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string; aba?: string }> }) {
  const { session } = await requireModule(findModule('pro')!);
  const { tipo, aviso, aba: abaQ } = await searchParams;
  const cobranca = flagAtiva('planosPagos');
  const abas: Aba[] = cobranca ? ['planos', 'acesso', 'interesse', 'pedidos'] : ['planos', 'acesso', 'interesse'];
  const aba: Aba = abas.includes(abaQ as Aba) ? (abaQ as Aba) : 'planos';
  const cabeca = (
    <TituloTela
      titulo="Planos e acesso Pro"
      subtitulo={cobranca
        ? 'A cobrança está ligada: o portal mostra o preço dos planos ativos e aceita pedidos. A baixa do pagamento é manual, aqui.'
        : 'Por decisão do dono, o Pro está grátis por tempo limitado: qualquer leitor com Conta LN tem acesso e o portal não mostra preço. Os planos ficam prontos aqui para quando a cobrança for ligada.'}
    />
  );
  const comercialOuChefia = checkAccess(session, ['admin', 'editor_chefe', 'comercial']).ok;
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <SegmentadoLinks
        rotulo="Seções do Pro"
        ativa={aba}
        abas={abas.map((k) => ({ id: k, rotulo: ROTULO_ABA[k] }))}
        hrefs={Object.fromEntries(abas.map((k) => [k, k === 'planos' ? '/studio/pro' : `/studio/pro?aba=${k}`]))}
      />
      {aba === 'planos' ? <Planos podeEditar={comercialOuChefia} cobranca={cobranca} /> : null}
      {aba === 'acesso' ? <Acesso /> : null}
      {aba === 'interesse' ? <Interesse /> : null}
      {aba === 'pedidos' && cobranca ? <Pedidos /> : null}
    </div>
  );
}

function Falha({ r, oque }: { r: Parameters<typeof mensagemErro>[0]; oque: string }) {
  if (naoConfigurado(r)) return <SemBanco modulo={oque} />;
  return <EstadoErro href="/studio/pro">Não foi possível carregar. {mensagemErro(r)}</EstadoErro>;
}

async function Planos({ podeEditar, cobranca }: { podeEditar: boolean; cobranca: boolean }) {
  const r = await apiPro.planos.listar();
  if (ehErro(r)) return <Falha r={r} oque="Os planos do Pro" />;
  return (
    <>
      {r.body.data.planos.map((p) => (
        <Painel key={p.slug} titulo={p.nome} subtitulo={`${p.ativo ? 'Ativo: aparece no portal' : 'Inativo: não aparece no portal'}. ${p.precoCentavos !== null ? `Preço ${reais(p.precoCentavos)}${p.periodicidade ? `, ${ROTULO_PERIODICIDADE[p.periodicidade as Periodicidade].toLowerCase()}` : ''}${cobranca ? '' : ' (não aparece enquanto a cobrança estiver desligada)'}` : 'Sem preço definido.'}`}>
          <form action={salvarPlanoAction} className="lnk-form">
            <input type="hidden" name="slug" value={p.slug} />
            <fieldset disabled={!podeEditar} className="lnk-form" style={{ border: 0, padding: 0, margin: 0 }}>
              <div className="lnk-campos-linha">
                <CampoTexto id={`nome-${p.slug}`} rotulo="Nome" name="nome" required minLength={2} maxLength={80} defaultValue={p.nome} />
                <CampoTexto id={`preco-${p.slug}`} rotulo="Preço em reais" name="preco" inputMode="decimal" maxLength={14} defaultValue={p.precoCentavos !== null ? (p.precoCentavos / 100).toFixed(2).replace('.', ',') : ''} ajuda="Ex.: 49,90. Vazio = sem preço. Nunca invente: só o comercial define." />
                <Selecao id={`periodicidade-${p.slug}`} rotulo="Periodicidade" name="periodicidade" defaultValue={p.periodicidade ?? ''} opcoes={[{ valor: '', rotulo: 'Não definida' }, ...PERIODICIDADES.map((x) => ({ valor: x, rotulo: ROTULO_PERIODICIDADE[x] }))]} />
              </div>
              <CampoTexto id={`descricao-${p.slug}`} rotulo="Descrição" name="descricao" multilinha rows={2} maxLength={600} defaultValue={p.descricao} />
              <CampoTexto id={`beneficios-${p.slug}`} rotulo="Benefícios" name="beneficios" multilinha rows={4} defaultValue={p.beneficios.join('\n')} ajuda="Um por linha, até 20." />
              <Caixa name="ativo" value="sim" defaultChecked={p.ativo} rotulo="Ativo (aparece na página Pro)" />
              {podeEditar ? <button className="lnk-btn lnk-btn--acao" type="submit">Salvar plano</button> : <p className="lnk-ajuda">Seu papel só lê os planos.</p>}
            </fieldset>
          </form>
        </Painel>
      ))}
    </>
  );
}

async function Acesso() {
  const r = await apiPro.acesso.listar();
  if (ehErro(r)) return <Falha r={r} oque="O acesso Pro" />;
  const lista = r.body.data;
  return (
    <>
      <Painel titulo="Conceder acesso" subtitulo="Por e-mail. Se já existe Conta LN com este e-mail, o acesso liga na hora; senão, vale quando a pessoa criar a conta.">
        <form action={concederAcessoAction} className="lnk-form">
          <div className="lnk-campos-linha">
            <CampoTexto id="email" rotulo="E-mail" name="email" type="email" required maxLength={320} />
            <Selecao id="plano" rotulo="Plano" name="plano" defaultValue="pro" opcoes={PLANOS_PRO.map((x) => ({ valor: x, rotulo: ROTULO_PLANO[x] }))} />
          </div>
          <div className="lnk-campos-linha">
            <CampoTexto id="inicio" rotulo="Início" name="inicio" type="date" required defaultValue={hoje()} />
            <CampoTexto id="fim" rotulo="Fim (opcional)" name="fim" type="date" ajuda="Vazio = sem data para acabar." />
            <CampoTexto id="empresa" rotulo="Empresa (opcional)" name="empresa" maxLength={120} />
          </div>
          <CampoTexto id="observacao" rotulo="Observação interna" name="observacao" maxLength={500} />
          <button className="lnk-btn lnk-btn--acao" type="submit">Conceder acesso</button>
        </form>
      </Painel>
      <Painel titulo="Acessos concedidos" subtitulo={`${lista.length} registro${lista.length === 1 ? '' : 's'}.`}>
        {lista.length === 0 ? (
          <EstadoVazio titulo="Nenhum acesso concedido">Enquanto a cobrança está desligada, todo leitor com Conta LN já tem acesso. Use esta lista para parceiros e para quando a cobrança ligar.</EstadoVazio>
        ) : (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Acessos (role para o lado para ver todas as colunas)">
            <table className="lnk-tabela">
              <caption className="lnk-sr">Acessos Pro concedidos</caption>
              <thead><tr><th scope="col" className="is-fixa">E-mail</th><th scope="col">Plano</th><th scope="col">Período</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
              <tbody>
                {lista.map((a) => (
                  <tr key={a.id}>
                    <th scope="row" className="is-fixa">{a.email ?? 'Sem e-mail'}{a.empresa ? <div className="lnk-ajuda">{a.empresa}</div> : null}{a.leitor ? <div className="lnk-ajuda">Ligado à Conta LN</div> : null}</th>
                    <td>{rotuloPlano(a.plano)}</td>
                    <td>{dataCurta(a.inicio)}{a.fim ? ` a ${dataCurta(a.fim)}` : ' (sem fim)'}</td>
                    <td>{ROTULO_STATUS_ASSINATURA[a.status as StatusAssinatura] ?? a.status}</td>
                    <td>
                      <div className="lnk-linha">
                        {a.status !== 'ativa' ? <form action={mudarAcessoAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="ativa" /><button className="lnk-btn lnk-btn--quieto" type="submit">Reativar</button></form> : null}
                        {a.status === 'ativa' ? <form action={mudarAcessoAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="suspensa" /><button className="lnk-btn lnk-btn--quieto" type="submit">Suspender</button></form> : null}
                        {a.status !== 'cancelada' ? <form action={mudarAcessoAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="cancelada" /><button className="lnk-btn lnk-btn--perigo" type="submit">Cancelar</button></form> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </>
  );
}

async function Interesse() {
  const r = await apiPro.interesse.listar();
  if (ehErro(r)) return <Falha r={r} oque="A lista de interesse do Pro" />;
  const lista = r.body.data;
  return (
    <Painel
      titulo="Lista de interesse"
      subtitulo={`${lista.length} pessoa${lista.length === 1 ? '' : 's'} pediram para saber do Pro. A exportação fica registrada.`}
      acoes={lista.length ? <a className="lnk-btn lnk-btn--acao" href={CSV_INTERESSE} download>Exportar CSV</a> : undefined}
    >
      {lista.length === 0 ? (
        <EstadoVazio titulo="Ninguém na lista ainda">O formulário da página Pro grava aqui o nome, o e-mail e o que mais interessa a cada pessoa.</EstadoVazio>
      ) : (
        <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Lista de interesse (role para o lado para ver todas as colunas)">
          <table className="lnk-tabela">
            <caption className="lnk-sr">Lista de interesse do Pro</caption>
            <thead><tr><th scope="col" className="is-fixa">Pessoa</th><th scope="col">Empresa e cargo</th><th scope="col">Interesses</th><th scope="col">Entrou em</th><th scope="col">Vezes</th></tr></thead>
            <tbody>
              {lista.map((l) => (
                <tr key={l.id}>
                  <th scope="row" className="is-fixa">{l.nome}<div className="lnk-ajuda">{l.email}{l.conta ? ' (tem Conta LN)' : ''}</div></th>
                  <td>{[l.empresa, l.cargo].filter(Boolean).join(', ') || 'Não informado'}</td>
                  <td>{l.interesses.length ? l.interesses.map((i) => ROTULO_INTERESSE_PRO[i as InteressePro] ?? i).join('; ') : 'Não marcou'}</td>
                  <td>{dataCurta(l.criadoEm)}</td>
                  <td className="lnk-num">{l.vezes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Painel>
  );
}

async function Pedidos() {
  const r = await apiPro.pedidos.listar();
  if (ehErro(r)) return <Falha r={r} oque="Os pedidos do Pro" />;
  const lista = r.body.data;
  return (
    <Painel titulo="Pedidos" subtitulo="Provedor manual: confira o pagamento fora do sistema e dê baixa aqui. A baixa cria o acesso Pro pelo período do plano.">
      {lista.length === 0 ? (
        <EstadoVazio titulo="Nenhum pedido">Os pedidos feitos no portal aparecem aqui.</EstadoVazio>
      ) : (
        <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Pedidos (role para o lado para ver todas as colunas)">
          <table className="lnk-tabela">
            <caption className="lnk-sr">Pedidos do Pro</caption>
            <thead><tr><th scope="col" className="is-fixa">E-mail</th><th scope="col">Plano</th><th scope="col">Valor</th><th scope="col">Criado em</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className="is-fixa">{p.email}{p.empresa ? <div className="lnk-ajuda">{p.empresa}</div> : null}</th>
                  <td>{rotuloPlano(p.plano)}</td>
                  <td className="lnk-num">{reais(p.valorCentavos)} ({ROTULO_PERIODICIDADE[p.periodicidade as Periodicidade]?.toLowerCase() ?? p.periodicidade})</td>
                  <td>{dataCurta(p.criadoEm)}</td>
                  <td>{ROTULO_ESTADO_PEDIDO[p.estado as EstadoPedido] ?? p.estado}{p.pagoEm ? <div className="lnk-ajuda">pago em {dataCurta(p.pagoEm)}</div> : null}</td>
                  <td>
                    {p.estado === 'aberto' ? (
                      <div className="lnk-linha">
                        <form action={pedidoAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="acao" value="baixa" /><button className="lnk-btn lnk-btn--acao" type="submit">Dar baixa</button></form>
                        <form action={pedidoAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="acao" value="cancelar" /><button className="lnk-btn lnk-btn--perigo" type="submit">Cancelar</button></form>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Painel>
  );
}

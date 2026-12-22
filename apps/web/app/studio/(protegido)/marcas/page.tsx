import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, CampoTexto, EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, Painel, SegmentadoLinks, Selecao, SeloLogo, TituloTela } from '@ln/ui';
import { can } from '@ln/auth';
import { findModule } from '@/lib/studio/modules';
import { apiLn, type MarcaItem } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { dataCurta } from '@/lib/ln/programas';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';
import { carregarIniciaisAction, criarMarcaAction, editarMarcaAction, enviarLogoAction, transitarMarcaAction } from './actions';

export const metadata: Metadata = { title: 'Marcas' };
export const dynamic = 'force-dynamic';

const ABAS = { todas: 'Todas', aprovado: 'Aprovadas', pendente: 'Pendentes', semarquivo: 'Sem arquivo', retirado: 'Retiradas' } as const;
type Aba = keyof typeof ABAS;
const filtro: Record<Aba, (m: MarcaItem) => boolean> = {
  todas: () => true, aprovado: (m) => m.status === 'aprovado', pendente: (m) => m.status === 'pendente', semarquivo: (m) => !m.logo, retirado: (m) => m.status === 'retirado',
};
const ROTULO: Record<MarcaItem['status'], string> = { aprovado: 'Aprovado', pendente: 'Pendente', retirado: 'Retirado' };
const COR: Record<MarcaItem['status'], string> = { aprovado: 'is-ativa', pendente: 'is-prevista', retirado: 'is-encerrada' };
const logoStudio = (m: MarcaItem, variante = 'principal') => `/api/studio/marcas/${m.id}/logo?variante=${variante}&v=${encodeURIComponent(m.atualizadoEm)}`;

function Detalhe({ m, podeEditar, podeAprovar }: { m: MarcaItem; podeEditar: boolean; podeAprovar: boolean }) {
  const falta = [!m.logo && 'o arquivo do logo', !m.origem && 'a URL oficial de origem', !m.baixadoEm && 'a data do download'].filter(Boolean) as string[];
  return (
    <Painel titulo={m.nome} subtitulo={`/${m.slug} · usada em ${m.programas} programa(s)`} id="detalhe" acoes={<span className={`lnk-status ${COR[m.status]}`}>{ROTULO[m.status]}</span>}>
      <div className="lnk-pilha">
        <section className="lnk-secao" aria-labelledby="prev-tit">
          <h3 id="prev-tit">Como aparece</h3>
          <div className="lnk-previa-logo">
            <div className="lnk-previa-logo__fundo">{m.logo ? <img src={logoStudio(m)} alt={`Logo ${m.nome} em fundo claro`} /> : <SeloLogo nome={m.nome} src={null} tamanho="grande" />}</div>
            <div className="lnk-previa-logo__fundo is-escuro">{m.logoNegativo ? <img src={logoStudio(m, 'negativo')} alt={`Logo ${m.nome} em fundo escuro`} /> : m.logo ? <img src={logoStudio(m)} alt={`Logo ${m.nome} em fundo escuro`} /> : <SeloLogo nome={m.nome} src={null} tamanho="grande" />}</div>
            <div className="lnk-previa-logo__fundo" style={{ width: 64, height: 64 }}><SeloLogo nome={m.nome} src={m.logo ? logoStudio(m) : null} /></div>
          </div>
          <p className="lnk-ajuda">{m.status === 'aprovado' ? 'O site mostra este logo.' : 'Enquanto não for aprovado, o site mostra o logo que já vem no próprio site ou, sem ele, as iniciais.'}</p>
        </section>

        {podeEditar ? (
          <section className="lnk-secao" aria-labelledby="arq-tit">
            <h3 id="arq-tit">Arquivo oficial</h3>
            <form action={enviarLogoAction} className="lnk-form">
              <input type="hidden" name="id" value={m.id} />
              <div className="lnk-campos-linha">
                <div className="lnk-campo">
                  <label htmlFor="mc-arquivo" className="lnk-campo__rotulo">Arquivo (SVG ou PNG, até 512 KB)</label>
                  <input id="mc-arquivo" name="arquivo" type="file" accept=".svg,.png,image/svg+xml,image/png" required className="lnk-entrada" />
                </div>
                <Selecao id="mc-variante" rotulo="Variante" name="variante" defaultValue="principal" opcoes={[{ valor: 'principal', rotulo: 'Principal' }, { valor: 'negativo', rotulo: 'Negativo (fundo escuro)' }, { valor: 'mono', rotulo: 'Monocromático' }]} />
              </div>
              <p className="lnk-ajuda">Baixe só do kit de imprensa ou do site oficial da empresa. Arquivo novo volta a marca para pendente.</p>
              <button type="submit" className="lnk-btn lnk-btn--quieto">Enviar arquivo</button>
            </form>
          </section>
        ) : null}

        <section className="lnk-secao" aria-labelledby="dados-tit">
          <h3 id="dados-tit">Origem e regras de uso</h3>
          {podeEditar ? (
            <form action={editarMarcaAction} className="lnk-form">
              <input type="hidden" name="id" value={m.id} />
              <div className="lnk-campos-linha">
                <CampoTexto id="mc-nome" rotulo="Nome oficial" name="nome" defaultValue={m.nome} required minLength={2} maxLength={80} />
                <CampoTexto id="mc-site" rotulo="Site oficial" name="site" type="url" defaultValue={m.site ?? ''} placeholder="https://" />
              </div>
              <div className="lnk-campos-linha">
                <CampoTexto id="mc-origem" rotulo="URL oficial de onde o arquivo foi baixado" name="origem" type="url" defaultValue={m.origem ?? ''} placeholder="https://" />
                <CampoTexto id="mc-data" rotulo="Data do download" name="baixadoEm" type="date" defaultValue={m.baixadoEm ?? ''} />
              </div>
              <div className="lnk-campos-linha">
                <CampoTexto id="mc-onde" rotulo="Onde procurar (kit de imprensa)" name="ondeProcurar" type="url" defaultValue={m.ondeProcurar ?? ''} placeholder="https://" />
                <CampoTexto id="mc-tam" rotulo="Tamanho mínimo (px)" name="tamanhoMinimo" type="number" min={8} max={512} defaultValue={m.tamanhoMinimo ?? ''} />
              </div>
              <CampoTexto id="mc-regras" rotulo="Regras do manual da marca" name="regras" multilinha defaultValue={m.regras ?? ''} maxLength={1000} ajuda="Área de respiro, cores proibidas, fundos permitidos." />
              <button type="submit" className="lnk-btn lnk-btn--quieto">Salvar dados</button>
            </form>
          ) : (
            <dl className="lnk-pilha" style={{ margin: 0 }}>
              <div><dt className="lnk-ajuda">Origem</dt><dd style={{ margin: 0 }}>{m.origem ?? 'Não informada'}</dd></div>
              <div><dt className="lnk-ajuda">Baixado em</dt><dd style={{ margin: 0 }}>{m.baixadoEm ? dataCurta(m.baixadoEm) : 'Não informado'}</dd></div>
              <div><dt className="lnk-ajuda">Regras</dt><dd style={{ margin: 0 }}>{m.regras ?? 'Não informadas'}</dd></div>
            </dl>
          )}
        </section>

        {podeAprovar ? (
          <div className="lnk-barra-acoes">
            {m.status !== 'aprovado' ? (
              <form action={transitarMarcaAction}>
                <input type="hidden" name="id" value={m.id} /><input type="hidden" name="para" value="aprovado" />
                <button type="submit" className="lnk-btn lnk-btn--acao" disabled={falta.length > 0}>Aprovar logo</button>
              </form>
            ) : null}
            {m.status !== 'retirado' ? (
              <form action={transitarMarcaAction}>
                <input type="hidden" name="id" value={m.id} /><input type="hidden" name="para" value="retirado" />
                <button type="submit" className="lnk-btn lnk-btn--perigo">Retirar do site</button>
              </form>
            ) : (
              <form action={transitarMarcaAction}>
                <input type="hidden" name="id" value={m.id} /><input type="hidden" name="para" value="pendente" />
                <button type="submit" className="lnk-btn lnk-btn--quieto">Voltar a pendente</button>
              </form>
            )}
            {falta.length && m.status !== 'aprovado' ? <p className="lnk-ajuda" style={{ margin: 0 }}>Para aprovar, falta {falta.join(', ')}.</p> : null}
          </div>
        ) : null}
      </div>
    </Painel>
  );
}

export default async function MarcasStudioPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string; aba?: string; marca?: string }> }) {
  const { session } = await requireModule(findModule('marcas')!);
  const { tipo, aviso, aba: abaQ, marca } = await searchParams;
  const aba: Aba = abaQ && abaQ in ABAS ? (abaQ as Aba) : 'todas';
  const r = await apiLn.marcas.listar();
  const cabeca = <TituloTela titulo="Marcas" subtitulo="O site já mostra os logos que vêm no próprio site. Aqui você cadastra uma marca nova ou troca um logo: o arquivo só vale depois de aprovado pela chefia." />;
  if (naoConfigurado(r)) return <div data-estilo="ln">{cabeca}<SemBanco modulo="As marcas" /></div>;
  if (ehErro(r)) return <div data-estilo="ln">{cabeca}<EstadoErro href="/studio/marcas">Não foi possível carregar as marcas. {mensagemErro(r)}</EstadoErro></div>;
  const itens = r.body.data;
  const lista = itens.filter(filtro[aba]);
  const atual = marca ? itens.find((m) => m.id === marca) : undefined;
  const podeEditar = can(session.role, 'marcas', 'update');
  const podeAprovar = can(session.role, 'marcas', 'publish');
  const href = (k: Aba) => (k === 'todas' ? '/studio/marcas' : `/studio/marcas?aba=${k}`);
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Situação das marcas">
        <Indicador rotulo="Aprovadas" valor={String(itens.filter(filtro.aprovado).length)} href={href('aprovado')} />
        <Indicador rotulo="Pendentes" valor={String(itens.filter(filtro.pendente).length)} href={href('pendente')} />
        <Indicador rotulo="Sem arquivo" valor={String(itens.filter(filtro.semarquivo).length)} contexto="valem os do próprio site" href={href('semarquivo')} />
      </LinhaDeIndicadores>
      {atual ? <Detalhe m={atual} podeEditar={podeEditar} podeAprovar={podeAprovar} /> : null}
      <Painel titulo="Marcas cadastradas" acoes={podeEditar ? <BotaoLink href="#nova-marca" variante="acao" icone="plus">Nova marca</BotaoLink> : undefined}>
        <SegmentadoLinks rotulo="Filtrar marcas" ativa={aba} abas={(Object.keys(ABAS) as Aba[]).map((k) => ({ id: k, rotulo: ABAS[k], contagem: itens.filter(filtro[k]).length }))} hrefs={Object.fromEntries((Object.keys(ABAS) as Aba[]).map((k) => [k, href(k)]))} />
        {lista.length === 0 ? (
          <EstadoVazio
            titulo={itens.length ? 'Nada neste filtro' : 'Nenhuma marca cadastrada'}
            acao={!itens.length && podeAprovar ? <form action={carregarIniciaisAction}><button type="submit" className="lnk-btn lnk-btn--acao">Cadastrar as 5 marcas iniciais</button></form> : undefined}
          >
            {itens.length ? 'Troque de filtro para ver as outras marcas.' : 'Livelo, Esfera, Smiles, LATAM Pass e Azul Fidelidade entram pendentes, sem arquivo. O logo de cada uma vem do kit de imprensa oficial.'}
          </EstadoVazio>
        ) : (
          <div className="lnk-grade-marcas">
            {lista.map((m) => (
              <a key={m.id} href={`/studio/marcas?${aba !== 'todas' ? `aba=${aba}&` : ''}marca=${m.id}#detalhe`} className={`lnk-marca-card${atual?.id === m.id ? ' is-ativo' : ''}`} aria-current={atual?.id === m.id ? 'true' : undefined}>
                <SeloLogo nome={m.nome} src={m.logo ? logoStudio(m) : null} />
                <strong>{m.nome}</strong>
                <span className={`lnk-status ${COR[m.status]}`}>{ROTULO[m.status]}</span>
                <span className="lnk-ajuda" style={{ margin: 0 }}>{m.logo ? `Atualizada em ${dataCurta(m.atualizadoEm)}` : 'Sem arquivo'}</span>
              </a>
            ))}
          </div>
        )}
      </Painel>
      {podeEditar ? (
        <Painel titulo="Nova marca" id="nova-marca">
          <form action={criarMarcaAction} className="lnk-form">
            <div className="lnk-campos-linha">
              <CampoTexto id="nm-nome" rotulo="Nome oficial" name="nome" required minLength={2} maxLength={80} />
              <CampoTexto id="nm-slug" rotulo="Endereço (opcional)" name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" ajuda="Pasta /brands/<endereço>/. Vazio: sai do nome." />
            </div>
            <div className="lnk-campos-linha">
              <CampoTexto id="nm-site" rotulo="Site oficial (opcional)" name="site" type="url" placeholder="https://" />
              <CampoTexto id="nm-onde" rotulo="Onde procurar o logo (opcional)" name="ondeProcurar" type="url" placeholder="https://" />
            </div>
            <button className="lnk-btn lnk-btn--acao" type="submit">Cadastrar como pendente</button>
          </form>
        </Painel>
      ) : null}
    </div>
  );
}

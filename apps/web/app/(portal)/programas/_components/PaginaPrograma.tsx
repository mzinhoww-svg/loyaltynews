// Página de um programa (wireframe W3). Usada no portal (/programas/<slug>) e na pré-visualização do Studio: o mesmo componente
// garante que a prévia é igual à página pública. Cada bloco mostra a fonte oficial e a data de verificação.
import { logoDe, logoDoCadastro } from '../../indicadores/_proposta/logos';
import type { ReactNode } from 'react';
import { AvisosFlutuantes, BotaoLink, Icone, Painel, SeloExemplo, SeloLogo, linkFiltro } from '@ln/ui';
import { CriarAlerta, SeguirPrograma } from '../../conta/_components/AcoesConta';
import type { MudancaPublica } from '@/app/api/_lib/ln-programas';
import type { ResumoDoPrograma } from '@/app/api/_lib/ln-campanhas';
import { ListaCampanhas, PrevisaoCampanha } from '../../campanhas/_components/Campanhas';
import type { LinhaTransferencia, TransferenciasDoPrograma } from '../../_lib/transferencias-programa';
import { ROTULO_CATEGORIA, ROTULO_TIPO, dataCurta, type Bloco, type CategoriaMudanca, type ProgramaPublico } from '@/lib/ln/programas';

function Fontes({ p, bloco }: { p: ProgramaPublico; bloco: Bloco }) {
  const fs = p.fontes[bloco];
  if (!fs?.length) return null;
  return (
    <p className="lnk-ajuda dd-fonte">
      Fonte: {fs.map((f, i) => (
        <span key={f.url}>{i ? '; ' : ''}<a href={f.url} rel="noopener noreferrer nofollow" target="_blank" data-ln-evento="fonte_clicada" data-ln-props={JSON.stringify({ entidade: 'programa', bloco })}>{f.titulo}</a> (verificada em {dataCurta(f.verificadoEm)})</span>
      ))}
    </p>
  );
}

function Bloco({ titulo, p, bloco, children, id }: { titulo: string; p: ProgramaPublico; bloco: Bloco; children: ReactNode; id?: string }) {
  return (
    <section className="lnk-secao" aria-labelledby={id ?? `b-${bloco}`}>
      <h3 id={id ?? `b-${bloco}`}>{titulo}</h3>
      <div className="dd-bloco__txt">{children}</div>
      <Fontes p={p} bloco={bloco} />
    </section>
  );
}

const ou = (v: string | null) => (v && v.trim() ? <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{v}</p> : <p className="lnk-ajuda" style={{ margin: 0 }}>Não informado</p>);

const pct = (v: number | null) => (v === null ? 'não informado' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);

/** Campanhas de transferência registradas, um programa por linha, com ligação para a página do par. */
function TabelaTransferencias({ linhas, rotulo, coluna }: { linhas: LinhaTransferencia[]; rotulo: string; coluna: string }) {
  return (
    <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label={`${rotulo} (role para o lado)`}>
      <table className="lnk-tabela">
        <thead><tr><th scope="col">{coluna}</th><th scope="col">Último bônus</th><th scope="col">Média em 12 meses</th><th scope="col">Campanhas em 12 meses</th></tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.href}>
              <th scope="row"><a href={l.href}>{l.nome}</a></th>
              <td>{l.noAr ? `${pct(l.ultimoBonus)}, no ar` : l.ultimaEm ? <>{pct(l.ultimoBonus)} <span style={{ whiteSpace: 'nowrap' }}>em {dataCurta(l.ultimaEm)}</span></> : 'não informado'}</td>
              <td className="num">{pct(l.media12m)}</td>
              <td className="num">{l.campanhas12m}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Linhas da tabela-resumo: só o que a ficha publicada informa. */
export function resumoDaFicha(p: ProgramaPublico): [string, string][] {
  const linhas: [string, string | null][] = [
    ['Tipo', ROTULO_TIPO[p.tipo]],
    ['Empresa', p.empresa],
    ['Clube de assinatura', p.temClube === null ? null : p.temClube ? p.nomeClube ?? 'Sim' : 'Não'],
    ['Níveis', p.niveis.length ? p.niveis.join(', ') : null],
    ['Transfere pontos para', p.parceiros.length ? p.parceiros.map((x) => x.nome).join(', ') : null],
    ['Conferido em', dataCurta(p.verificadoEm)],
  ];
  return linhas.filter((l): l is [string, string] => Boolean(l[1]));
}

export function PaginaPrograma({ p, mudancas, noticias, exemplo, campanhas, transferencias, outros = [], conta, linkPrograma = (slug) => `/programas/${slug}` }: {
  p: ProgramaPublico;
  /** Conta LN ligada (flag lnConta): mostra "Seguir programa" e "Criar alerta". */
  conta?: boolean;
  /** Campanhas ativas e previsões do programa (só com /campanhas ligado). */
  campanhas?: (ResumoDoPrograma & { calendario: string; transferencias?: string | null }) | null;
  /** Quem transfere para o programa e para onde ele transfere, pelas campanhas registradas no Market Data. */
  transferencias?: TransferenciasDoPrograma | null;
  /** Programas do mesmo tipo, para seguir navegando. */
  outros?: ProgramaPublico[];
  mudancas: MudancaPublica[];
  noticias: { titulo: string; href: string; data?: string }[];
  exemplo?: boolean;
  linkPrograma?: (slug: string) => string;
}) {
  const ancoras: [string, string][] = [['visao', 'Visão geral'], ...(campanhas ? [['campanhas', 'Campanhas'] as [string, string]] : []), ['regras', 'Regras'], ['parceiros', 'Parceiros'], ['historico', 'Histórico'], ['noticias', 'Notícias']];
  return (
    <div className="lnk-tela dd-tela">
      <header className="lnk-linha dd-prog-topo" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <SeloLogo nome={p.nome} src={logoDoCadastro(p)} tamanho="grande" />
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <h1 style={{ margin: 0 }}>{p.nome}</h1>
          <p className="lnk-ajuda" style={{ margin: 0, fontSize: '0.9375rem' }}>{ROTULO_TIPO[p.tipo]}{p.empresa ? ` · ${p.empresa}` : ''} · conferido em {dataCurta(p.verificadoEm)}</p>
          {exemplo ? <SeloExemplo /> : null}
        </div>
        {conta ? (
          <AvisosFlutuantes>
            <div className="lnk-linha" style={{ gap: 8 }}>
              <SeguirPrograma programa={p.slug} nome={p.nome} />
              <CriarAlerta programa={p.slug} nomePrograma={p.nome} />
            </div>
          </AvisosFlutuantes>
        ) : null}
        {p.site ? <BotaoLink href={p.site} variante="quieto" icone="external-link">Site oficial</BotaoLink> : null}
      </header>
      {p.resumo ? <p className="dd-resumo" style={{ margin: 0 }}>{p.resumo}</p> : null}
      <nav className="lnk-seg dd-ancoras" aria-label="Seções do programa">
        {ancoras.map(([id, rotulo]) => <a key={id} className="lnk-seg__aba" href={`#${id}`}>{rotulo}</a>)}
      </nav>

      <Painel titulo="Visão geral" id="visao">
        <div className="lnk-pilha dd-visao">
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label={`Resumo do ${p.nome}`}>
            <table className="lnk-tabela">
              <thead><tr><th scope="col">{p.nome}</th><th scope="col">Resumo</th></tr></thead>
              <tbody>
                {resumoDaFicha(p).map(([rotulo, valor]) => <tr key={rotulo}><th scope="row">{rotulo}</th><td>{valor}</td></tr>)}
              </tbody>
            </table>
          </div>
          <div className="dd-regras is-estreita">
          <Bloco titulo="Empresa e site" p={p} bloco="geral">
            <p style={{ margin: 0 }}>{p.empresa ?? 'Empresa não informada'}{p.site ? <> · <a href={p.site} rel="noopener noreferrer nofollow" target="_blank">{p.site.replace(/^https:\/\//, '')}</a></> : null}</p>
          </Bloco>
          <Bloco titulo="Clube" p={p} bloco="clube">
            <p style={{ margin: 0 }}>{p.temClube === null ? 'Não informado' : p.temClube ? `Tem clube${p.nomeClube ? `: ${p.nomeClube}` : ''}` : 'Não tem clube de assinatura'}</p>
            {p.niveis.length ? <p className="lnk-ajuda" style={{ margin: 0 }}>Níveis: {p.niveis.join(', ')}</p> : null}
          </Bloco>
          </div>
        </div>
      </Painel>

      {campanhas ? (
        <Painel titulo="Campanhas ativas" id="campanhas" acoes={<a {...linkFiltro(campanhas.calendario)} className="lnk-ajuda">Ver calendário</a>}>
          <div className="lnk-pilha" style={{ gap: 12 }}>
            {campanhas.ativas.length ? <ListaCampanhas campanhas={campanhas.ativas.slice(0, 4)} compacto /> : <p className="lnk-ajuda" style={{ margin: 0 }}>Nenhuma campanha ativa deste programa agora.</p>}
            {campanhas.transferencias ? <p style={{ margin: 0 }}><a href={campanhas.transferencias}>Bônus de transferência do {p.nome}: agora e histórico</a></p> : null}
            {campanhas.previsoes.length ? <div className="dd-previsoes">{campanhas.previsoes.slice(0, 2).map((x) => <PrevisaoCampanha key={x.chave} chave={x.chave} p={x.previsao} titulo={x.titulo} compacto />)}</div> : null}
          </div>
        </Painel>
      ) : null}

      <Painel titulo="Regras" id="regras">
        <div className="lnk-pilha dd-regras">
          <Bloco titulo="Acúmulo" p={p} bloco="acumulo">{ou(p.acumulo)}</Bloco>
          <Bloco titulo="Resgate" p={p} bloco="resgate">{ou(p.resgate)}</Bloco>
          <Bloco titulo="Validade dos pontos" p={p} bloco="validade">{ou(p.validade)}</Bloco>
          {p.observacoes ? <Bloco titulo="Observações" p={p} bloco="observacoes">{ou(p.observacoes)}</Bloco> : null}
        </div>
      </Painel>

      <Painel titulo="Parceiros de transferência" id="parceiros">
        {transferencias?.recebe.length ? (
          <section className="lnk-secao" aria-labelledby="b-recebe" style={{ marginBottom: 24 }}>
            <h3 id="b-recebe">Quem transfere pontos para {p.nome}</h3>
            {transferencias.abertura ? <p style={{ margin: 0 }}>{transferencias.abertura}</p> : null}
            <TabelaTransferencias linhas={transferencias.recebe} rotulo={`Quem transfere pontos para ${p.nome}`} coluna="Origem" />
            <p className="lnk-ajuda" style={{ margin: 0 }}>Campanhas registradas pela LN, inclusive as abertas a todos os parceiros. Não é a lista oficial do programa. <a href="/indicadores/metodologia">Como medimos</a></p>
          </section>
        ) : null}
        <div className="dd-regras"><Bloco titulo="Transfere pontos para" p={p} bloco="parceiros" id="b-parceiros-lista">
          {p.parceiros.length ? (
            <ul className="lnk-linha" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 8 }}>
              {p.parceiros.map((x) => {
                const logo = logoDe(x.slug) ?? logoDe(x.nome);
                const conteudo = <>{logo ? <SeloLogo nome={x.nome} src={logo} /> : null}{x.nome}</>;
                return <li key={x.nome}>{x.slug ? <a className="lnk-chip" href={linkPrograma(x.slug)}>{conteudo}</a> : <span className="lnk-chip">{conteudo}</span>}</li>;
              })}
            </ul>
          ) : transferencias?.envia.length ? <TabelaTransferencias linhas={transferencias.envia} rotulo={`Para onde ${p.nome} transfere pontos`} coluna="Destino" /> : <p className="lnk-ajuda" style={{ margin: 0 }}>Não informado</p>}
        </Bloco></div>
      </Painel>

      <Painel titulo="Histórico de mudanças" id="historico">
        {mudancas.length ? (
          <ol className="lnk-linha-tempo dd-tempo">
            {mudancas.map((m) => (
              <li key={`${m.data}-${m.resumo}`}>
                <p className="lnk-ajuda" style={{ margin: 0 }}><time dateTime={m.data}>{dataCurta(`${m.data}T12:00:00Z`)}</time> · {ROTULO_CATEGORIA[m.categoria as CategoriaMudanca] ?? m.categoria}</p>
                <p style={{ margin: '2px 0' }}>{m.resumo}</p>
                {m.fonte ? <p className="lnk-ajuda" style={{ margin: 0 }}>Fonte: <a href={m.fonte.url} rel="noopener noreferrer nofollow" target="_blank">{m.fonte.titulo}</a></p> : null}
              </li>
            ))}
          </ol>
        ) : <p className="lnk-ajuda" style={{ margin: 0 }}>Nenhuma mudança registrada pela redação ainda.</p>}
      </Painel>

      <Painel titulo="Notícias" id="noticias">
        {noticias.length ? (
          <ul className="dd-noticias">
            {noticias.map((n) => <li key={n.href}><a href={n.href}>{n.titulo}</a>{n.data ? <> <span className="lnk-ajuda">{dataCurta(n.data)}</span></> : null}</li>)}
          </ul>
        ) : <p className="lnk-ajuda" style={{ margin: 0 }}>Ainda não há notícias da LN sobre este programa.</p>}
      </Painel>
      {outros.length ? (
        <Painel titulo="Outros programas" id="outros">
          <ul className="lnk-linha" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 8 }}>
            {outros.map((x) => <li key={x.slug}><a className="lnk-chip" href={linkPrograma(x.slug)}><SeloLogo nome={x.nome} src={logoDoCadastro(x)} />{x.nome}</a></li>)}
          </ul>
        </Painel>
      ) : null}
      <p className="lnk-ajuda"><Icone nome="info" tamanho={14} /> Dados conferidos pela redação com a fonte citada em cada bloco. Viu algo desatualizado? <a href="/contato">Avise a redação</a>.</p>
    </div>
  );
}

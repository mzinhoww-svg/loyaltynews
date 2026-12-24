import { logoDe } from './logos';
// Telas de detalhe nas propostas (uma direção só, comum às três variações): par, milheiro, cartões e programa.
import { timeLeft } from '@ln/intelligence';
import { Breadcrumb, ChipLink, EstadoVazio, Icone, Indicador, LinhaDeIndicadores, Painel, Selo, SeloLogo, StatusCampanha, linkFiltro } from '@ln/ui';
import Link from 'next/link';
import type { CampanhasPublicas, ParPublico } from '@/app/api/_lib/campanhas-publicas';
import type { CartoesPublicos, MilheiroPublico, ParDetalhe } from '../../_lib/campanhas';
import { Abertura, Colunas, TopoSecao } from '../../_components/secao/Secao';
import { SeloPremium } from '../../_components/SeloPremium';
import { BlocoPro, hrefPlanilhaPar } from './pro';
import type { TextosDoPar } from '../../_lib/seo-textos';
import type { VizinhosDoPar } from '../../_lib/pares-ligados';
import { PerguntasDoPar } from '../transferencias/_components/PerguntasDoPar';
import { AlertaPar, CalculadoraMilhas } from '../../_components/market-client';
import { distanciaDaMedia, noArPorBonus } from '@/lib/ln/destaques';
import { ritmoVale } from '@/lib/ln/ritmo-par';
import { acessoPremium } from '@/lib/ln/acesso-premium';
import { comP, type Proposta } from './ativa';
import { BarraFaixa, FaixaProposta, LinhaDoPar, LogoPar, NomePar, ReguaMini, Secao, Sparkline, TrilhoRitmo, brl, dataBr, dataCurta, pct } from './pecas';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "jan/2022" a partir de uma data ISO (dia de São Paulo). */
export const dataMesAno = (iso: string): string => {
  const d = new Date(Date.parse(iso) - 3 * 3_600_000);
  return `${MESES[d.getUTCMonth()]}/${d.getUTCFullYear()}`;
};

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
/** Quantas campanhas a tabela mostra antes de "Ver mais". */
const LINHAS_VISIVEIS = 12;

function TabelaDoPar({ cs, rotulo }: { cs: ParDetalhe['campanhas']; rotulo: string }) {
  return (
    <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label={`${rotulo} (role para o lado)`}>
      <table className="lnk-tabela dd-tab-par">
        <thead><tr><th scope="col">Vista em</th><th scope="col">Bônus</th><th scope="col">Até</th><th scope="col">Situação</th><th scope="col">Fonte</th></tr></thead>
        <tbody>
          {cs.map((c) => (
            <tr key={`${c.vistaEm}${c.link}`}>
              <th scope="row">{dataBr(c.vistaEm)}</th>
              <td><strong>{c.bonus === null ? 'Não informado' : pct(c.bonus)}</strong>{c.todosOsParceiros ? <small>todos os parceiros</small> : null}{c.relampago ? <small>relâmpago</small> : null}</td>
              <td className={c.ate ? undefined : 'is-vazio'}>{c.ate ? dataBr(c.ate) : 'Não informado'}</td>
              <td>{c.situacao === 'encerrada' ? 'Encerrada' : <StatusCampanha status="ativa" />}{c.situacao === 'vigente_estimada' ? <small>prazo não informado</small> : null}{c.confirmadaPeloPrograma ? <small>confirmada pelo programa</small> : null}</td>
              <td><a href={c.link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir a fonte da campanha vista em ${dataBr(c.vistaEm)}`}>Abrir <Icone nome="external-link" tamanho={12} /></a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ParProposta({ p, d, textos, vizinhos }: { p: Proposta; d: ParDetalhe; textos: TextosDoPar | null; vizinhos: VizinhosDoPar }) {
  const r = d.resumo;
  const vigente = d.campanhas.find((c) => c.situacao !== 'encerrada') ?? null;
  const ultima = d.campanhas.find((c) => c.situacao === 'encerrada') ?? null;
  const prazo = vigente ? timeLeft(vigente.ate, new Date().toISOString()) : null;
  const atual = vigente?.bonus ?? null;
  const [origemNome = '', destinoNome = ''] = d.rotulo.replace(/^Transferência:\s*/, '').split(/\s*(?:→|->)\s*/);
  const par = { origem: { id: 'o', nome: origemNome }, destino: { id: 'd', nome: destinoNome } };
  const hist = d.campanhas.filter((c) => c.bonus !== null).slice(0, 12).reverse();
  const exportacao = acessoPremium('md_exportacao');
  const desde = r?.campanhasTotal && r.desde ? dataMesAno(r.desde) : null;
  const semDado = <span className="dd-txt">Sem registro</span>;
  const regua = r ? <ReguaMini min={r.minimo12m} media={r.media12m} max={r.maximo12m} atual={atual} /> : null;
  const temRegua = r && r.minimo12m !== null && r.media12m !== null && r.maximo12m !== null && r.maximo12m > r.minimo12m;
  return (
    <div className="lnk-tela mkp-tela dd-tela">
      <FaixaProposta p={p} caminho={`/indicadores/transferencias/${d.slug ?? ''}`} />
      <div className="sec-topo dd-topo">
        <div className="pt-pagehead">
          <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Transferências', href: comP(`/indicadores/transferencias`, p) }, { label: destinoNome ? `${origemNome} para ${destinoNome}` : d.rotulo }]} />
          <div className="dd-titulo">
            <LogoPar p={par} />
            <h1>{!textos ? d.rotulo : d.chave.split('|')[1] === '*' ? textos.titulo : <><span>Transferir pontos </span><NomePar p={par} /></>}</h1>
          </div>
          {textos ? <p className="pt-lead">{textos.abertura}</p> : null}
        </div>
      </div>

      {r ? (
        <Abertura resposta={vigente ? {
          rotulo: 'Bônus no ar agora', antes: atual !== null ? 'até' : undefined, numero: atual !== null ? pct(atual) : 'No ar',
          titulo: r.veredito.frase, apoio: prazo ? `${prazo[0]!.toUpperCase()}${prazo.slice(1)}` : 'Sem data de fim informada',
        } : {
          rotulo: 'Agora', numero: 'Sem bônus',
          titulo: ultima ? `Último: ${ultima.bonus !== null ? `até ${pct(ultima.bonus)}` : 'sem percentual informado'}, em ${dataCurta(ultima.vistaEm)}` : 'Nenhuma campanha registrada',
          apoio: r.diasDesdeUltima !== null ? `há ${dias(r.diasDesdeUltima)}` : undefined,
        }}>
          <LinhaDeIndicadores rotulo="Resumo de 12 meses">
            <Indicador rotulo="Média em 12 meses" valor={r.media12m !== null ? pct(r.media12m) : semDado} />
            <Indicador rotulo="Maior em 12 meses" valor={r.maximo12m !== null ? pct(r.maximo12m) : semDado} />
            <Indicador rotulo="Intervalo típico" valor={ritmoVale(r) ? dias(r.intervaloDias) : <span className="dd-txt">{r.intervaloDias ? 'Irregular' : 'Sem estimativa'}</span>} contexto={ritmoVale(r) ? 'entre campanhas' : r.intervaloDias ? 'o histórico recente não confirma um ritmo' : 'poucas campanhas'} />
          </LinhaDeIndicadores>
        </Abertura>
      ) : null}

      {r ? (
        <dl className="dd-faixa" aria-label="Campanhas deste par">
          <div><dt>Campanhas em 12 meses</dt><dd>{r.campanhas12m}</dd></div>
          {desde ? <div><dt>Campanhas desde {desde}</dt><dd>{r.campanhasTotal}</dd></div> : null}
          {desde && r.mediaTotal != null ? <div><dt>Média desde {desde}</dt><dd>{pct(r.mediaTotal)}</dd></div> : null}
          {desde && r.maximoTotal != null ? <div><dt>Maior desde {desde}</dt><dd>{pct(r.maximoTotal)}</dd></div> : null}
          {temRegua ? <div className="is-regua"><dt>Menor, média e maior em 12 meses</dt><dd>{regua}</dd></div> : null}
        </dl>
      ) : null}

      {atual !== null ? <div className="mkp-ferr dd-calc"><CalculadoraMilhas bonus={atual} destino={destinoNome || 'o programa de destino'} /></div> : null}

      {hist.length ? (
        <Secao id="ultimas" titulo="Últimas campanhas" sub="Bônus de cada campanha, em %, da mais antiga para a mais recente.">
          <Colunas rotulo="Bônus das últimas campanhas" unidade={['por cento', 'por cento']} itens={hist.map((c, i) => ({ id: `${c.vistaEm}${i}`, rotulo: dataCurta(c.vistaEm), nome: dataBr(c.vistaEm), valor: c.bonus ?? 0, ativa: c.situacao !== 'encerrada' }))} />
        </Secao>
      ) : null}

      <div className="dd-duas">
        <div className="dd-pilha">
          <Secao
            id="registradas"
            titulo="Campanhas registradas"
            selo={<SeloPremium recurso="md_historico" compacto />}
            sub={`${d.campanhas.length} ${d.campanhas.length === 1 ? 'campanha' : 'campanhas'}${d.campanhas.length ? ` desde ${dataMesAno(d.campanhas.at(-1)!.vistaEm)}` : ''}, cada uma com o link da fonte.`}
            acao={exportacao.liberado && d.campanhas.length ? (
              <span className="dd-baixar">
                <a className="mkp-link" href={hrefPlanilhaPar(d.slug ?? d.chave)} download><Icone nome="download" tamanho={16} /> Baixar planilha (CSV)</a>
                <SeloPremium recurso="md_exportacao" compacto />
              </span>
            ) : null}
          >
            <BlocoPro recurso="md_historico">
              {d.campanhas.length ? <TabelaDoPar cs={d.campanhas.slice(0, LINHAS_VISIVEIS)} rotulo="Campanhas registradas" /> : <p className="mkp-ajuda">Nenhuma campanha registrada neste par.</p>}
              {d.campanhas.length > LINHAS_VISIVEIS ? (
                <details className="lnc-mais dd-mais">
                  <summary>{d.campanhas.length === LINHAS_VISIVEIS + 1 ? 'Ver mais 1 campanha' : `Ver mais ${d.campanhas.length - LINHAS_VISIVEIS} campanhas`}</summary>
                  <TabelaDoPar cs={d.campanhas.slice(LINHAS_VISIVEIS)} rotulo="Campanhas mais antigas" />
                </details>
              ) : null}
            </BlocoPro>
          </Secao>
          {textos ? <PerguntasDoPar perguntas={textos.perguntas} /> : null}
          {vizinhos.pares.length || vizinhos.programas.length ? (
            <Secao id="outras-transferencias" titulo="Outras transferências" sub={vizinhos.programas.length ? <>Todos os bônus de {vizinhos.programas.map((x, i) => <span key={x.id}>{i ? ' e de ' : ''}<Link href={comP(`/indicadores/programas/${x.id}`, p)}>{x.nome}</Link></span>)}.</> : undefined}>
              {vizinhos.pares.length ? <ul className="sec-pares">{vizinhos.pares.map((x) => <LinhaDoPar key={x.chave} x={x} href={comP(`/indicadores/transferencias/${x.slug}`, p)} />)}</ul> : null}
            </Secao>
          ) : null}
        </div>
        {d.slug ? (
          <aside className="mkp-ferr" aria-label="Ferramentas do par">
            <Painel titulo="Pedido de aviso" className="dd-form"><AlertaPar slug={d.slug} rotulo={d.rotulo} /></Painel>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

const TEND: Record<string, { txt: string; ic: 'arrow-up-right' | 'arrow-down-right' | 'arrow-right' }> = {
  subindo: { txt: 'Subindo', ic: 'arrow-up-right' }, caindo: { txt: 'Caindo', ic: 'arrow-down-right' }, estavel: { txt: 'Estável', ic: 'arrow-right' },
};

export function MilheiroProposta({ p, d }: { p: Proposta; d: MilheiroPublico | null }) {
  const progs = d?.programas ?? [];
  const lo = Math.min(...progs.map((x) => x.minimo30d ?? Infinity));
  const hi = Math.max(...progs.map((x) => x.maximo30d ?? 0));
  return (
    <div className="lnk-tela mkp-tela dd-tela">
      <FaixaProposta p={p} caminho="/indicadores/milheiro" />
      <TopoSecao titulo="Termômetro do milheiro" lead="Valor por mil milhas citado nas ofertas do mercado, por programa. Não é cotação nem preço de venda." trilha={[{ label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Milheiro' }]}>
        {d ? <Selo tipo="atualizado" data={d.atualizadoEm} /> : null}<SeloPremium recurso="md_milheiro" />
      </TopoSecao>
      <BlocoPro recurso="md_milheiro">
      {!progs.length ? <EstadoVazio titulo="Ainda sem citações suficientes">Cada programa aparece quando tiver 5 ou mais citações em 30 dias.</EstadoVazio> : (
        <div>
          <div className="dd-cab dd-mil" aria-hidden="true"><span className="dd-cab__nome">Programa</span><span>Últimos 7 dias</span><span>Faixa em 30 dias</span><span>Últimas 4 semanas</span></div>
          <ul className="dd-linhas">
            {progs.map((m) => {
              const t = m.tendencia ? TEND[m.tendencia] : null;
              return (
                <li key={m.programa} className="dd-mil">
                  <SeloLogo nome={m.programa} src={logoDe(m.programa)} />
                  <div className="dd-nome"><h2>{m.programa}</h2><p>{m.citacoes30d} citações em 30 dias</p></div>
                  <p className="dd-mil__valor">{m.mediana7d !== null ? <><strong>{brl(m.mediana7d)}</strong><small>mediana de 7 dias</small></> : <span className="dd-sem">Sem citação nos últimos 7 dias</span>}</p>
                  <div className="dd-mil__faixa">
                    {m.minimo30d !== null && m.maximo30d !== null && m.mediana30d !== null ? (
                      <>
                        <BarraFaixa min={m.minimo30d} max={m.maximo30d} mediana={m.mediana30d} escalaMin={lo} escalaMax={hi} rotulo={`Faixa em 30 dias de ${brl(m.minimo30d)} a ${brl(m.maximo30d)}, mediana ${brl(m.mediana30d)}`} />
                        <p>{brl(m.minimo30d)} a {brl(m.maximo30d)}, mediana {brl(m.mediana30d)}</p>
                      </>
                    ) : <p>Sem faixa em 30 dias</p>}
                  </div>
                  <div className="dd-mil__tend">
                    <Sparkline valores={m.semanas} largura={96} altura={32} rotulo={`Mediana semanal nas últimas 4 semanas: ${m.semanas.map((v) => (v === null ? 'sem dado' : brl(v))).join(', ')}`} />
                    <span>{t ? <span className="mkp-tend"><Icone nome={t.ic} tamanho={14} />{t.txt}</span> : 'Sem tendência'}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mkp-ajuda dd-nota">A barra usa a mesma escala em todas as linhas (de {brl(lo)} a {brl(hi)}); o traço é a mediana. Só entram programas com 5 ou mais citações em 30 dias.</p>
        </div>
      )}
      </BlocoPro>
    </div>
  );
}

const reais = (v: number | null) => (v === null ? <span className="dd-sem">Não informado</span> : `R$ ${v.toLocaleString('pt-BR')}`);

export function CartoesProposta({ p, d, programa = '' }: { p: Proposta; d: CartoesPublicos | null; programa?: string }) {
  const todos = d?.cartoes ?? [];
  const progs = [...todos.reduce((m, c) => m.set(c.programa, (m.get(c.programa) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  const cs = programa ? todos.filter((c) => c.programa === programa) : todos;
  const primeiro = todos[0];
  const hrefProg = (x: string) => comP(x ? `/indicadores/cartoes?programa=${encodeURIComponent(x)}` : '/indicadores/cartoes', p);
  return (
    <div className="lnk-tela mkp-tela dd-tela">
      <FaixaProposta p={p} caminho="/indicadores/cartoes" />
      <TopoSecao titulo="Cartões que mais pontuam" lead="Pontos por dólar gasto, conferidos na página de cada emissor. Desempate pela anuidade menor. Confira as condições no site do banco antes de pedir o cartão." trilha={[{ label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Cartões' }]}>
        {d ? <Selo tipo="atualizado" data={d.atualizadoEm} /> : null}
      </TopoSecao>
      {primeiro ? (
        <Abertura resposta={{
          rotulo: 'Primeiro da lista', numero: primeiro.pontosPorDolar.toLocaleString('pt-BR'), marca: <SeloLogo nome={primeiro.emissor} src={logoDe(primeiro.emissor)} />,
          titulo: `${primeiro.emissor} ${primeiro.cartao}`, apoio: `pontos por dólar${primeiro.anuidade !== null ? `, anuidade de R$ ${primeiro.anuidade.toLocaleString('pt-BR')}` : ''}`,
        }}>
          <LinhaDeIndicadores rotulo="Resumo dos cartões">
            <Indicador rotulo="Cartões conferidos" valor={String(todos.length)} />
            <Indicador rotulo="Emissores" valor={String(new Set(todos.map((c) => c.emissor)).size)} />
            <Indicador rotulo="Programas de pontos" valor={String(progs.length)} />
          </LinhaDeIndicadores>
        </Abertura>
      ) : null}
      {progs.length > 1 ? (
        <div role="group" aria-label="Programa de pontos do cartão" className="mkp-chips dd-chips">
          <ChipLink href={hrefProg('')} ativo={!programa}>Todos ({todos.length})</ChipLink>
          {progs.map(([nome, n]) => (
            <a key={nome} {...linkFiltro(hrefProg(programa === nome ? '' : nome))} className={`lnk-chip${programa === nome ? ' is-ativo' : ''}`} aria-current={programa === nome ? 'true' : undefined}>
              <SeloLogo nome={nome} src={logoDe(nome)} />{nome}<span className="mkp-chips__n">{n}</span>
            </a>
          ))}
        </div>
      ) : null}
      {!cs.length ? <EstadoVazio titulo="Ainda sem cartões conferidos">Cada cartão aparece depois de conferido na página do emissor nos últimos 90 dias.</EstadoVazio> : (
        <div>
          <div className="dd-cab dd-cartao" aria-hidden="true"><span className="dd-cab__nome">Cartão</span><span className="dd-cartao__dados"><span>Pontos por US$</span><span>Anuidade</span><span>Renda mínima</span><span>Conferido em</span></span></div>
          <ol className="dd-linhas" aria-label="Ranking de cartões">
            {cs.map((c) => (
              <li key={`${c.emissor}-${c.cartao}`} className="dd-cartao">
                <span className="dd-cartao__pos"><span className="lnk-sr">Posição </span>{c.posicao}</span>
                <SeloLogo nome={c.emissor} src={logoDe(c.emissor)} />
                <div className="dd-nome"><h2>{c.emissor} {c.cartao}</h2><p>{c.programa}</p></div>
                <dl className="dd-cartao__dados">
                  <div className="is-pts"><dt>Pontos por US$</dt><dd>{c.pontosPorDolar.toLocaleString('pt-BR')}</dd></div>
                  <div><dt>Anuidade</dt><dd>{reais(c.anuidade)}</dd></div>
                  <div><dt>Renda mínima</dt><dd>{reais(c.rendaMinima)}</dd></div>
                  <div><dt>Conferido em</dt><dd><a href={c.link} target="_blank" rel="noopener noreferrer">{dataBr(c.conferidoEm)}<span className="lnk-sr">, na página do emissor</span> <Icone nome="external-link" tamanho={12} /></a></dd></div>
                </dl>
                {c.destaques ? <p className="dd-cartao__obs">{c.destaques}</p> : null}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function ProgramaProposta({ p, d, id, nome }: { p: Proposta; d: CampanhasPublicas; id: string; nome: string }) {
  const como = (e: 'origem' | 'destino') => d.pares.filter((x) => x[e]?.id === id).sort((a, b) => (b.vigente?.bonus ?? -1) - (a.vigente?.bonus ?? -1));
  const chegam = como('destino');
  const saem = como('origem');
  const doPrograma = d.pares.filter((x) => x.origem?.id === id || x.destino?.id === id);
  const noAr = doPrograma.filter((x) => x.vigente);
  const maior = noArPorBonus(noAr)[0];
  const href = (x: ParPublico) => comP(`/indicadores/transferencias/${x.slug}`, p);
  // no ar, a régua de 12 meses; sem campanha, o ritmo (só quando o histórico o confirma)
  const grafico = (x: ParPublico) => (x.vigente
    ? <ReguaMini min={x.minimoBonus12m} media={x.mediaBonus12m} max={x.maiorBonus12m} atual={x.vigente.bonus} />
    : ritmoVale(x) && x.veredito.estado !== 'aprendendo' ? <TrilhoRitmo x={x} /> : undefined);
  const lista = (titulo: string, ps: ParPublico[], vazio: string, idS: string) => (
    <Secao id={idS} titulo={`${titulo} (${ps.length})`}>
      {ps.length ? <ul className="sec-pares">{ps.map((x) => <LinhaDoPar key={x.chave} x={x} href={href(x)} grafico={grafico(x)} />)}</ul> : <p className="mkp-ajuda dd-nada">{vazio}</p>}
    </Secao>
  );
  return (
    <div className="lnk-tela mkp-tela dd-tela">
      <FaixaProposta p={p} caminho={`/indicadores/programas/${id}`} />
      <div className="sec-topo dd-topo">
        <div className="pt-pagehead">
          <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Market Data', href: comP(`/indicadores`, p) }, { label: nome }]} />
          <div className="dd-titulo"><SeloLogo nome={nome} src={logoDe(nome)} /><h1>{nome}</h1></div>
          <p className="pt-lead">Transferências bonificadas que chegam ao programa e que saem dele, comparadas com os últimos 12 meses.</p>
        </div>
        <div className="sec-topo__lado"><Selo tipo="atualizado" data={d.atualizadoEm} /><SeloPremium recurso="md_programa" /></div>
      </div>
      <BlocoPro recurso="md_programa">
        <Abertura resposta={maior ? {
          rotulo: 'Maior bônus no ar', antes: 'até', numero: pct(maior.vigente!.bonus), marca: <LogoPar p={maior} />,
          titulo: <a href={href(maior)}><NomePar p={maior} /></a>,
          apoio: [distanciaDaMedia(maior.vigente!.bonus!, maior.mediaBonus12m) ?? maior.veredito.selo, maior.vigenteAte ? `termina em ${dataCurta(maior.vigenteAte)}` : null].filter(Boolean).join(', '),
        } : { rotulo: 'Agora', numero: 'Sem bônus', titulo: 'Nenhuma transferência bonificada no ar' }}>
          <LinhaDeIndicadores rotulo={`Transferências de ${nome}`}>
            <Indicador rotulo="Com bônus no ar" valor={String(noAr.length)} />
            <Indicador rotulo="Pares que chegam" valor={String(chegam.length)} />
            <Indicador rotulo="Pares que saem" valor={String(saem.length)} />
          </LinhaDeIndicadores>
        </Abertura>
        {lista(`Para ${nome}`, chegam, `Nenhuma campanha para ${nome} como destino em 12 meses.`, 'para')}
        {lista(`De ${nome}`, saem, `Nenhuma campanha saindo de ${nome} em 12 meses.`, 'de')}
      </BlocoPro>
    </div>
  );
}

import { logoDe } from './logos';
// /indicadores/transferencias nas três propostas, com filtros por URL (funcionam sem JavaScript):
// situação, origem (chips com logo), destino e ordem. Mesmos dados da tela atual.
import type { ReactNode } from 'react';
import { ChipLink, EstadoVazio, Icone, Indicador, LinhaDeIndicadores, Painel, SegmentadoLinks, Selo, SeloLogo } from '@ln/ui';
import type { CampanhasPublicas, ParPublico } from '@/app/api/_lib/campanhas-publicas';
import { PageHead } from '../../_components/ui';
import { Abertura, CampoLista, Controles, TopoSecao } from '../../_components/secao/Secao';
import { SeloPremium } from '../../_components/SeloPremium';
import { BlocoPro } from './pro';
import { comP, emPrevia, type Proposta } from './ativa';
import { CartaoParLn, Chance, FaixaProposta, LogoPar, NomePar, ReguaMini, Secao, SeloVeredito, dataCurta, pct, programasDosPares } from './pecas';
import { noArPorBonus } from '@/lib/ln/destaques';
import { ordemRetorno } from '@/lib/ln/ritmo-par';
import { LinhaPar, retornoDe } from './hub';

export type FiltrosTransf = { situacao: 'todos' | 'noar' | 'sem' | 'curto'; origem: string; destino: string; ordem: 'bonus' | 'frequencia' | 'az' };
const SIT = ['todos', 'noar', 'sem', 'curto'] as const;
const ORD = ['bonus', 'frequencia', 'az'] as const;
const ROT_ORD = { bonus: 'Maior bônus', frequencia: 'Mais campanhas', az: 'A a Z' } as const;

export function lerFiltrosTransf(sp: Record<string, string | string[] | undefined>): FiltrosTransf {
  const um = (k: string) => { const v = sp[k]; return String((Array.isArray(v) ? v[0] : v) ?? '').slice(0, 30); };
  const s = um('situacao'); const o = um('ordem');
  return {
    situacao: (SIT as readonly string[]).includes(s) ? (s as FiltrosTransf['situacao']) : 'todos',
    origem: /^[a-z0-9]{0,30}$/.test(um('origem')) ? um('origem') : '',
    destino: /^[a-z0-9]{0,30}$/.test(um('destino')) ? um('destino') : '',
    ordem: (ORD as readonly string[]).includes(o) ? (o as FiltrosTransf['ordem']) : 'bonus',
  };
}

function url(f: FiltrosTransf, p: Proposta): string {
  const q = new URLSearchParams();
  if (f.situacao !== 'todos') q.set('situacao', f.situacao);
  if (f.origem) q.set('origem', f.origem);
  if (f.destino) q.set('destino', f.destino);
  if (f.ordem !== 'bonus') q.set('ordem', f.ordem);
  if (emPrevia()) q.set('proposta', p);
  return `/indicadores/transferencias?${q.toString()}`;
}

const situacaoDe = (x: ParPublico): 'noar' | 'sem' | 'curto' => (x.vigente ? 'noar' : x.veredito.estado === 'aprendendo' ? 'curto' : 'sem');

function aplicar(pares: readonly ParPublico[], f: FiltrosTransf) {
  const base = pares.filter((x) => (!f.origem || x.origem?.id === f.origem) && (!f.destino || x.destino?.id === f.destino));
  const lista = base.filter((x) => f.situacao === 'todos' || situacaoDe(x) === f.situacao);
  const ord = [...lista].sort((a, b) => {
    if (f.ordem === 'az') return `${a.origem?.nome ?? 'Todos'}${a.destino?.nome}`.localeCompare(`${b.origem?.nome ?? 'Todos'}${b.destino?.nome}`, 'pt-BR');
    if (f.ordem === 'frequencia') return b.campanhas12m - a.campanhas12m;
    return (b.vigente?.bonus ?? -1) - (a.vigente?.bonus ?? -1) || (b.mediaBonus12m ?? 0) - (a.mediaBonus12m ?? 0);
  });
  const contagem = { todos: base.length, noar: base.filter((x) => x.vigente).length, sem: base.filter((x) => situacaoDe(x) === 'sem').length, curto: base.filter((x) => situacaoDe(x) === 'curto').length };
  return { lista: ord, contagem };
}

function Situacao({ f, p, contagem }: { f: FiltrosTransf; p: Proposta; contagem: Record<FiltrosTransf['situacao'], number> }) {
  return (
    <SegmentadoLinks
      rotulo="Situação"
      ativa={f.situacao}
      abas={[
        { id: 'todos', rotulo: 'Todos', contagem: contagem.todos },
        { id: 'noar', rotulo: 'No ar', contagem: contagem.noar },
        { id: 'sem', rotulo: 'Sem campanha', contagem: contagem.sem },
        { id: 'curto', rotulo: 'Histórico curto', contagem: contagem.curto },
      ]}
      hrefs={Object.fromEntries(SIT.map((s) => [s, url({ ...f, situacao: s }, p)]))}
    />
  );
}

/** Bloco de filtros comum às três propostas: segmentado de situação, chips de origem com logo, destino e ordem. */
function Filtros({ d, f, p, contagem, n }: { d: CampanhasPublicas; f: FiltrosTransf; p: Proposta; contagem: Record<FiltrosTransf['situacao'], number>; n: number }) {
  const origens = programasDosPares(d.pares.map((x) => ({ ...x, destino: null })));
  const destinos = programasDosPares(d.pares.map((x) => ({ ...x, origem: null })));
  const ativo = f.situacao !== 'todos' || f.origem || f.destino || f.ordem !== 'bonus';
  return (
    <section className="mkp-filtros" aria-labelledby="filtros-t">
      <h2 id="filtros-t" className="lnk-sr">Filtros</h2>
      <Situacao f={f} p={p} contagem={contagem} />
      <div role="group" aria-label="Origem dos pontos" className="mkp-chips">
        <ChipLink href={url({ ...f, origem: '' }, p)} ativo={!f.origem}>Todas as origens</ChipLink>
        {origens.map((o) => (
          <a key={o.id} href={url({ ...f, origem: f.origem === o.id ? '' : o.id }, p)} className={`lnk-chip${f.origem === o.id ? ' is-ativo' : ''}`} aria-current={f.origem === o.id ? 'true' : undefined}>
            <SeloLogo nome={o.nome} src={logoDe(o.nome)} />{o.nome}<span className="mkp-chips__n">{o.pares}</span>
          </a>
        ))}
      </div>
      <form method="get" action="/indicadores/transferencias" className="mkp-filtros__linha" aria-label="Destino e ordem">
        {emPrevia() ? <input type="hidden" name="proposta" value={p} /> : null}
        {f.situacao !== 'todos' ? <input type="hidden" name="situacao" value={f.situacao} /> : null}
        {f.origem ? <input type="hidden" name="origem" value={f.origem} /> : null}
        <div className="lnk-campo">
          <label className="lnk-campo__rotulo" htmlFor="destino-t">Programa de destino</label>
          <select id="destino-t" className="lnk-entrada" name="destino" defaultValue={f.destino}>
            <option value="">Todos</option>
            {destinos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </div>
        <div className="lnk-campo">
          <label className="lnk-campo__rotulo" htmlFor="ordem-t">Ordenar</label>
          <select id="ordem-t" className="lnk-entrada" name="ordem" defaultValue={f.ordem}>
            {ORD.map((o) => <option key={o} value={o}>{ROT_ORD[o]}</option>)}
          </select>
        </div>
        <button className="lnk-btn lnk-btn--acao" type="submit">Aplicar</button>
      </form>
      <div className="lnk-linha" style={{ gap: 12, justifyContent: 'space-between' }}>
        <p role="status" aria-live="polite" className="lnk-ajuda" style={{ margin: 0 }}>{n} {n === 1 ? 'par' : 'pares'}</p>
        {ativo ? <a className="lnk-chip-limpar" href={comP(`/indicadores/transferencias`, p)}>Limpar filtros</a> : null}
      </div>
    </section>
  );
}

function Cabecalho({ p, d, sp }: { p: Proposta; d: CampanhasPublicas; sp: string }) {
  return (
    <>
      <FaixaProposta p={p} caminho={`/indicadores/transferencias${sp}`} />
      <PageHead
        title="Transferências bonificadas"
        lead="Para cada par, o bônus de agora comparado com os últimos 12 meses: vale a pena ou é melhor esperar."
        crumbs={[{ label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Transferências' }]}
      />
      <div className="lnk-linha" style={{ gap: 8, marginTop: -12 }}>
        <Selo tipo="atualizado" data={d.atualizadoEm} />
        <a className="mkp-link" style={{ minHeight: 32, fontSize: '0.875rem' }} href={comP(`/indicadores/metodologia`, p)}>Como lemos cada campanha</a>
      </div>
    </>
  );
}

function Vazio({ p }: { p: Proposta }) {
  return (
    <EstadoVazio titulo="Nenhum par com esses filtros" acao={<a className="lnk-btn lnk-btn--quieto" href={comP(`/indicadores/transferencias`, p)}>Limpar filtros</a>}>
      Tire um filtro ou escolha outra origem.
    </EstadoVazio>
  );
}

/**
 * Uma linha por par, nas mesmas quatro colunas em todos os grupos: logos, par e situação, gráfico e o número que responde
 * (o bônus de agora ou, sem campanha, o último).
 */
function LinhaDoPar({ x, href, grafico }: { x: ParPublico; href: string; grafico?: ReactNode }) {
  const v = x.vigente;
  const fatos = [`${x.campanhas12m} ${x.campanhas12m === 1 ? 'campanha' : 'campanhas'} em 12 meses`, x.mediaBonus12m !== null ? `média ${pct(x.mediaBonus12m)}` : null].filter(Boolean).join(' · ');
  return (
    <li className={`sec-par${grafico ? '' : ' sem-grafico'}`}>
      <LogoPar p={x} />
      <div className="sec-par__corpo">
        <h3 className="sec-par__nome"><a href={href}><NomePar p={x} /></a></h3>
        {v ? <p className="sec-par__txt"><SeloVeredito v={x.veredito} />{x.vigenteAte ? <span>termina em {dataCurta(x.vigenteAte)}</span> : <span>sem data de fim informada</span>}</p> : <p className="sec-par__txt">{fatos}</p>}
      </div>
      {grafico ? <div className="sec-par__graf">{grafico}{v ? null : <Chance c={x.proximoBonus30d} selo={false} />}</div> : null}
      <p className={`sec-num${v ? '' : ' is-ultimo'}`}>
        <small>{v ? (v.bonus !== null ? 'até' : 'no ar') : 'último'}</small>
        <strong>{v ? (v.bonus !== null ? pct(v.bonus) : 'sem %') : x.ultima?.bonus != null ? pct(x.ultima.bonus) : 'sem %'}</strong>
        <small>{v ? 'de bônus' : x.ultima ? dataCurta(x.ultima.vistaEm) : ''}</small>
      </p>
    </li>
  );
}

/** Dias desde o último bônus contra o intervalo típico do par, na mesma escala em todas as linhas: de zero a três intervalos (além disso o par sai deste grupo). */
export function TrilhoRitmo({ x }: { x: ParPublico }) {
  if (!x.intervaloDias || x.diasDesdeUltima === null) return null;
  const r = x.diasDesdeUltima / x.intervaloDias;
  const d = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
  return (
    <div className="sec-ritmo">
      <div className="sec-ritmo__trilho" aria-hidden="true">
        <span className="sec-ritmo__feito" style={{ width: `${Math.min(1, r) * (100 / 3)}%` }} />
        {r > 1 ? <span className="sec-ritmo__alem" style={{ width: `${(Math.min(3, r) - 1) * (100 / 3)}%` }} /> : null}
        <span className="sec-ritmo__marca" />
      </div>
      <p>Último há {d(x.diasDesdeUltima)}, intervalo típico de {x.intervaloDias}</p>
    </div>
  );
}

const contar = (n: number, nome: string): string => `${n} ${nome}${n === 1 ? '' : 's'}`;

function Parcerias({ d }: { d: CampanhasPublicas }) {
  if (!d.mapa.ligacoes.length) return null;
  return (
    <Painel titulo="Parcerias de transferência" subtitulo="Quantas vezes cada ligação teve bônus em 12 meses" icone="handshake" justo>
      <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Parcerias de transferência (role para o lado)">
        <table className="lnk-tabela">
          <thead><tr><th scope="col" className="is-fixa">De</th><th scope="col">Para</th><th scope="col">Bônus em 12 meses</th><th scope="col">Último bônus</th><th scope="col">Última vez</th><th scope="col">Quanto vale</th></tr></thead>
          <tbody>
            {d.mapa.ligacoes.map((e) => (
              <tr key={`${e.origem}>${e.destino}`}>
                <th scope="row" className="is-fixa"><span className="lnk-linha" style={{ flexWrap: 'nowrap', gap: 8 }}><SeloLogo nome={e.origem} src={logoDe(e.origem)} />{e.origem}</span></th>
                <td><span className="lnk-linha" style={{ flexWrap: 'nowrap', gap: 8 }}><SeloLogo nome={e.destino} src={logoDe(e.destino)} />{e.destino}</span></td>
                <td>{e.bonus12m}</td><td>{pct(e.ultimoBonus)}</td><td>{e.ultimaVez ? dataCurta(e.ultimaVez) + ' ' + e.ultimaVez.slice(0, 4) : 'Não informado'}</td>
                <td>{e.paridade ? <a href={e.paridade.fonte} target="_blank" rel="noopener noreferrer">{contar(e.paridade.pontos, 'ponto')} = {contar(e.paridade.milhas, 'milha')}</a> : 'Não conferido'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Painel>
  );
}

export function TransferenciasProposta({ p, d, f, sp }: { p: Proposta; d: CampanhasPublicas; f: FiltrosTransf; sp: string }) {
  const { lista, contagem } = aplicar(d.pares, f);
  const href = (x: ParPublico) => comP(`/indicadores/transferencias/${x.slug}`, p);
  const filtros = <Filtros d={d} f={f} p={p} contagem={contagem} n={lista.length} />;
  const grupos = [
    { id: 'g-noar', titulo: 'No ar agora', sub: 'Ordenados pelo filtro escolhido.', ps: lista.filter((x) => situacaoDe(x) === 'noar') },
    { id: 'g-sem', titulo: 'Sem campanha agora', sub: 'Já tiveram bônus. Abra um para ver quando costuma voltar.', ps: lista.filter((x) => situacaoDe(x) === 'sem') },
    { id: 'g-curto', titulo: 'Histórico ainda curto', sub: 'Poucas campanhas registradas: mostramos o que existe, sem estimativa.', ps: lista.filter((x) => situacaoDe(x) === 'curto') },
  ].filter((g) => g.ps.length);

  if (p === 'b') {
    return (
      <div className="lnk-tela mkp-tela">
        <Cabecalho p={p} d={d} sp={sp} />
        <div className="mkp-duas">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {lista.length ? (
              <div className="mkp-lista">
                <div className="mkp-cab-lista" aria-hidden="true"><span>Par</span><span /><span>12 meses</span><span>Faixa</span><span style={{ textAlign: 'right' }}>Agora</span></div>
                <ul className="mkp-lista" style={{ boxShadow: 'none', borderRadius: 0 }}>{lista.map((x) => <LinhaPar key={x.chave} p={x} href={href(x)} />)}</ul>
              </div>
            ) : <Vazio p={p} />}
            <Parcerias d={d} />
          </div>
          <aside aria-label="Filtros"><Painel titulo="Filtrar" icone="sliders-horizontal">{filtros}</Painel></aside>
        </div>
      </div>
    );
  }

  if (p === 'c') {
    const voltam = lista.filter((x) => retornoDe(x) === 'ritmo').sort(ordemRetorno);
    const semRitmo = lista.filter((x) => retornoDe(x) === 'sem_ritmo');
    const curtos = lista.filter((x) => retornoDe(x) === 'curto');
    const noAr = lista.filter((x) => situacaoDe(x) === 'noar');
    const todosNoAr = d.pares.filter((x) => x.vigente);
    const maior = noArPorBonus(todosNoAr)[0];
    const origens = programasDosPares(d.pares.map((x) => ({ ...x, destino: null })));
    const destinos = programasDosPares(d.pares.map((x) => ({ ...x, origem: null })));
    const ativo = f.situacao !== 'todos' || f.origem || f.destino || f.ordem !== 'bonus';
    // Um único bônus no ar já está inteiro na abertura: sem filtro, a lista de um item só o repetiria logo abaixo.
    const listaNoAr = noAr.length === 1 && !ativo && noAr[0] === maior ? [] : noAr;
    return (
      <div className="lnk-tela mkp-tela">
        <FaixaProposta p={p} caminho={`/indicadores/transferencias${sp}`} />
        <TopoSecao titulo="Transferências bonificadas" lead="Para cada par, o bônus de agora comparado com os últimos 12 meses: vale a pena ou é melhor esperar." trilha={[{ label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Transferências' }]}>
          <Selo tipo="atualizado" data={d.atualizadoEm} />
          <a className="mkp-link" href={comP(`/indicadores/metodologia`, p)}>Como lemos cada campanha</a>
        </TopoSecao>
        <Abertura resposta={maior ? {
          rotulo: 'Maior bônus no ar', antes: 'até', numero: pct(maior.vigente!.bonus), marca: <LogoPar p={maior} />,
          titulo: <a href={href(maior)}><NomePar p={maior} /></a>,
          apoio: <>{maior.veredito.selo}{maior.vigenteAte ? `, termina em ${dataCurta(maior.vigenteAte)}` : ', sem data de fim informada'}</>,
          grafico: <ReguaMini min={maior.minimoBonus12m} media={maior.mediaBonus12m} max={maior.maiorBonus12m} atual={maior.vigente!.bonus} />,
        } : null}>
        <LinhaDeIndicadores rotulo="Transferências agora">
          <Indicador rotulo="Pares com bônus no ar" valor={String(todosNoAr.length)} />
          {maior ? null : <Indicador rotulo="Maior bônus no ar" valor="Nenhum" />}
          <Indicador rotulo="Chance alta em 30 dias" valor={String(d.pares.filter((x) => !x.vigente && x.proximoBonus30d === 'alta').length)} contexto="estimativa pelo ritmo de cada par" />
          <Indicador rotulo="Pares acompanhados" valor={String(d.pares.length)} />
        </LinhaDeIndicadores>
        </Abertura>
        <Controles
          acao="/indicadores/transferencias"
          ocultos={{ proposta: emPrevia() ? p : null, situacao: f.situacao !== 'todos' ? f.situacao : null }}
          ativos={[f.origem, f.destino, f.ordem !== 'bonus'].filter(Boolean).length}
          abas={<Situacao f={f} p={p} contagem={contagem} />}
          campos={(
            <>
              <CampoLista id="origem-t" nome="origem" rotulo="De" todos="Todas as origens" valor={f.origem} opcoes={origens.map((x) => ({ valor: x.id, rotulo: x.nome, n: x.pares }))} />
              <CampoLista id="destino-t" nome="destino" rotulo="Para" todos="Todos os destinos" valor={f.destino} opcoes={destinos.map((x) => ({ valor: x.id, rotulo: x.nome, n: x.pares }))} />
              <CampoLista id="ordem-t" nome="ordem" rotulo="Ordenar" valor={f.ordem} opcoes={ORD.map((o) => ({ valor: o, rotulo: ROT_ORD[o] }))} />
            </>
          )}
          resultado={<><strong>{lista.length}</strong> {lista.length === 1 ? 'par' : 'pares'}</>}
          limpar={ativo ? comP(`/indicadores/transferencias`, p) : null}
        />
        {lista.length === 0 ? <Vazio p={p} /> : null}
        {listaNoAr.length ? (
          <Secao id="g-noar" titulo="Vale transferir agora?" sub="Cada bônus no ar comparado com o menor, a média e o maior do próprio par em 12 meses.">
            <ul className="sec-pares">{listaNoAr.map((x) => <LinhaDoPar key={x.chave} x={x} href={href(x)} grafico={<ReguaMini min={x.minimoBonus12m} media={x.mediaBonus12m} max={x.maiorBonus12m} atual={x.vigente?.bonus ?? null} />} />)}</ul>
          </Secao>
        ) : null}
        {voltam.length ? (
          <Secao id="g-voltam" titulo="Quando costuma voltar" selo={<SeloPremium recurso="md_previsao" />} sub={<>A barra mostra os dias desde o último bônus; o traço marca o intervalo típico do par. {semRitmo.length ? <><a href="#g-semritmo">{semRitmo.length === 1 ? 'Outro par não tem' : `Outros ${semRitmo.length} pares não têm`} intervalo regular</a>. </> : null}<Selo tipo="estimativa" dica={false} /></>}>
            <BlocoPro recurso="md_previsao"><ul className="sec-pares">{voltam.map((x) => <LinhaDoPar key={x.chave} x={x} href={href(x)} grafico={<TrilhoRitmo x={x} />} />)}</ul></BlocoPro>
          </Secao>
        ) : null}
        {semRitmo.length ? (
          <Secao id="g-semritmo" titulo={`Sem intervalo regular (${semRitmo.length})`} sub="Já tiveram bônus, mas o histórico recente não confirma de quanto em quanto tempo. Abra um para ver as campanhas registradas.">
            <ul className="sec-pares">{semRitmo.map((x) => <LinhaDoPar key={x.chave} x={x} href={href(x)} />)}</ul>
          </Secao>
        ) : null}
        {curtos.length ? (
          <Secao id="g-outros" titulo="Histórico ainda curto" sub="Poucas campanhas registradas: mostramos o que existe, sem estimativa.">
            <ul className="sec-pares">{curtos.map((x) => <LinhaDoPar key={x.chave} x={x} href={href(x)} />)}</ul>
          </Secao>
        ) : null}
        <Parcerias d={d} />
      </div>
    );
  }

  return (
    <div className="lnk-tela mkp-tela">
      <Cabecalho p={p} d={d} sp={sp} />
      {filtros}
      {lista.length === 0 ? <Vazio p={p} /> : null}
      {grupos.map((g) => (
        <Secao key={g.id} id={g.id} titulo={`${g.titulo} (${g.ps.length})`} sub={g.sub}>
          <ul className="mkp-grade">{g.ps.map((x) => <CartaoParLn key={x.chave} p={x} href={href(x)} />)}</ul>
        </Secao>
      ))}
      <Parcerias d={d} />
      <p className="mkp-ajuda"><Icone nome="info" tamanho={14} /> A chance de novo bônus vem da frequência do próprio par e só aparece com 3 ou mais campanhas em 24 meses.</p>
    </div>
  );
}

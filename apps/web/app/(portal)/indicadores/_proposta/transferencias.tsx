import { logoDe } from './logos';
// /indicadores/transferencias nas três propostas, com filtros por URL (funcionam sem JavaScript):
// situação, origem (chips com logo), destino e ordem. Mesmos dados da tela atual.
import { ChipLink, EstadoVazio, Icone, Painel, SegmentadoLinks, Selo, SeloLogo } from '@ln/ui';
import type { CampanhasPublicas, ParPublico } from '@/app/api/_lib/campanhas-publicas';
import { PageHead } from '../../_components/ui';
import { SeloPremium } from '../../_components/SeloPremium';
import { BlocoPro } from './pro';
import { comP, emPrevia, type Proposta } from './ativa';
import { CartaoParLn, FaixaProposta, Secao, dataCurta, pct, programasDosPares } from './pecas';
import { ordemRetorno } from '@/lib/ln/ritmo-par';
import { LinhaPar, RetornoProvavel, retornoDe } from './hub';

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

/** Bloco de filtros comum às três propostas: segmentado de situação, chips de origem com logo, destino e ordem. */
function Filtros({ d, f, p, contagem, n }: { d: CampanhasPublicas; f: FiltrosTransf; p: Proposta; contagem: Record<FiltrosTransf['situacao'], number>; n: number }) {
  const origens = programasDosPares(d.pares.map((x) => ({ ...x, destino: null })));
  const destinos = programasDosPares(d.pares.map((x) => ({ ...x, origem: null })));
  const ativo = f.situacao !== 'todos' || f.origem || f.destino || f.ordem !== 'bonus';
  return (
    <section className="mkp-filtros" aria-labelledby="filtros-t">
      <h2 id="filtros-t" className="lnk-sr">Filtros</h2>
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
    return (
      <div className="lnk-tela mkp-tela">
        <Cabecalho p={p} d={d} sp={sp} />
        {filtros}
        {lista.length === 0 ? <Vazio p={p} /> : null}
        {noAr.length ? (
          <Secao id="g-noar" titulo="Vale transferir agora?" sub="Cada bônus no ar comparado com a média do próprio par.">
            <ul className="mkp-grade">{noAr.map((x) => <CartaoParLn key={x.chave} p={x} href={href(x)} />)}</ul>
          </Secao>
        ) : null}
        {voltam.length ? (
          <Secao id="g-voltam" titulo="Quando costuma voltar" selo={<SeloPremium recurso="md_previsao" />} sub={<>Dias desde o último bônus e o intervalo típico de cada par. {semRitmo.length ? <><a href="#g-semritmo">{semRitmo.length === 1 ? 'Outro par não tem' : `Outros ${semRitmo.length} pares não têm`} intervalo regular</a>. </> : null}<Selo tipo="estimativa" dica={false} /></>}>
            <BlocoPro recurso="md_previsao"><RetornoProvavel pares={voltam} p={p} /></BlocoPro>
          </Secao>
        ) : null}
        {semRitmo.length ? (
          <Secao id="g-semritmo" titulo={`Sem intervalo regular (${semRitmo.length})`} sub="Já tiveram bônus, mas o histórico recente não confirma de quanto em quanto tempo. Abra um para ver as campanhas registradas.">
            <ul className="mkp-grade">{semRitmo.map((x) => <CartaoParLn key={x.chave} p={x} compacto href={href(x)} />)}</ul>
          </Secao>
        ) : null}
        {curtos.length ? (
          <Secao id="g-outros" titulo="Histórico ainda curto" sub="Poucas campanhas registradas: mostramos o que existe, sem estimativa.">
            <ul className="mkp-grade">{curtos.map((x) => <CartaoParLn key={x.chave} p={x} compacto href={href(x)} />)}</ul>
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

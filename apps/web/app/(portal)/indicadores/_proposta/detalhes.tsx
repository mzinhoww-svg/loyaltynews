import { logoDe } from './logos';
// Telas de detalhe nas propostas (uma direção só, comum às três variações): par, milheiro, cartões e programa.
import { timeLeft } from '@ln/intelligence';
import { Breadcrumb, ChipLink, EstadoVazio, Icone, Indicador, LinhaDeIndicadores, Painel, Selo, SeloLogo, StatusCampanha } from '@ln/ui';
import Link from 'next/link';
import type { CampanhasPublicas } from '@/app/api/_lib/campanhas-publicas';
import type { CartoesPublicos, MilheiroPublico, ParDetalhe } from '../../_lib/campanhas';
import { PageHead } from '../../_components/ui';
import { SeloPremium } from '../../_components/SeloPremium';
import { BlocoPro, hrefPlanilhaPar } from './pro';
import type { TextosDoPar } from '../../_lib/seo-textos';
import { PerguntasDoPar } from '../transferencias/_components/PerguntasDoPar';
import { AlertaPar, CalculadoraMilhas } from '../../_components/market-client';
import { ritmoVale } from '@/lib/ln/ritmo-par';
import { acessoPremium } from '@/lib/ln/acesso-premium';
import { comP, type Proposta } from './ativa';
import { BarraFaixa, CartaoParLn, FaixaProposta, LogoPar, NomePar, ReguaMini, Secao, SeloVeredito, Sparkline, brl, dataBr, dataCurta, num, pct } from './pecas';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "jan/2022" a partir de uma data ISO (dia de São Paulo). */
export const dataMesAno = (iso: string): string => {
  const d = new Date(Date.parse(iso) - 3 * 3_600_000);
  return `${MESES[d.getUTCMonth()]}/${d.getUTCFullYear()}`;
};

export function ParProposta({ p, d, textos }: { p: Proposta; d: ParDetalhe; textos: TextosDoPar | null }) {
  const r = d.resumo;
  const vigente = d.campanhas.find((c) => c.situacao !== 'encerrada') ?? null;
  const prazo = vigente ? timeLeft(vigente.ate, new Date().toISOString()) : null;
  const atual = vigente?.bonus ?? null;
  const [origemNome = '', destinoNome = ''] = d.rotulo.replace(/^Transferência:\s*/, '').split(/\s*(?:→|->)\s*/);
  const par = { origem: { id: 'o', nome: origemNome }, destino: { id: 'd', nome: destinoNome } };
  const hist = d.campanhas.filter((c) => c.bonus !== null).slice(0, 12).reverse();
  const maxH = Math.max(1, ...hist.map((c) => c.bonus ?? 0));
  const exportacao = acessoPremium('md_exportacao');
  return (
    <div className="lnk-tela mkp-tela">
      <FaixaProposta p={p} caminho={`/indicadores/transferencias/${d.slug ?? ''}`} />
      <div className="pt-pagehead" style={{ marginBottom: 0 }}>
        <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Transferências', href: comP(`/indicadores/transferencias`, p) }, { label: `${origemNome} → ${destinoNome}` }]} />
      </div>
      <header className="mkp-par-cab">
        <LogoPar p={par} tamanho="grande" />
        <h1>{!textos ? d.rotulo : d.chave.split('|')[1] === '*' ? textos.titulo : <><span className="mkp-par-cab__acao">Transferir pontos </span><NomePar p={par} /></>}</h1>
      </header>
      {textos ? <p className="mkp-par-abertura">{textos.abertura}</p> : null}

      {r ? (
        <section className="lnk-painel" aria-label="Veredito">
          <div className="lnk-painel__corpo mkp-veredito">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <SeloVeredito v={r.veredito} grande />
              <p className="mkp-veredito__num">{atual !== null ? pct(atual) : 'Sem bônus'}<small style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--tinta-3)', marginLeft: 8, letterSpacing: 0 }}>{atual !== null ? 'agora' : 'no momento'}</small></p>
              <p className="mkp-veredito__frase">{r.veredito.frase}{prazo ? <> <strong>{prazo[0]!.toUpperCase() + prazo.slice(1)}.</strong></> : null}</p>
            </div>
            <ReguaMini min={r.minimo12m} media={r.media12m} max={r.maximo12m} atual={atual} />
          </div>
        </section>
      ) : null}

      {r ? (
        <LinhaDeIndicadores rotulo="Resumo de 12 meses">
          <Indicador icone="calendar-days" rotulo="Campanhas em 12 meses" valor={String(r.campanhas12m)} />
          <Indicador icone="percent" rotulo="Bônus médio" valor={r.media12m !== null ? pct(r.media12m) : null} />
          <Indicador icone="trending-up" rotulo="Maior bônus" valor={r.maximo12m !== null ? pct(r.maximo12m) : null} />
          {r.intervaloDias && !ritmoVale(r)
            ? <Indicador icone="history" rotulo="Intervalo entre campanhas" valor="Irregular" contexto="o histórico recente não confirma um ritmo" />
            : <Indicador icone="history" rotulo="Costuma voltar a cada" valor={ritmoVale(r) ? `${r.intervaloDias} ${r.intervaloDias === 1 ? 'dia' : 'dias'}` : null} />}
        </LinhaDeIndicadores>
      ) : null}

      {r?.campanhasTotal && r.desde ? (
        <LinhaDeIndicadores rotulo={`Histórico desde ${dataMesAno(r.desde)}`}>
          <Indicador icone="calendar-days" rotulo={`Campanhas desde ${dataMesAno(r.desde)}`} valor={String(r.campanhasTotal)} />
          <Indicador icone="percent" rotulo="Bônus médio no histórico" valor={r.mediaTotal != null ? pct(r.mediaTotal) : null} />
          <Indicador icone="trending-up" rotulo="Maior bônus no histórico" valor={r.maximoTotal != null ? pct(r.maximoTotal) : null} />
        </LinhaDeIndicadores>
      ) : null}

      <div className="mkp-duas">
        <Painel titulo="Últimas campanhas" subtitulo="Bônus de cada campanha registrada, da mais antiga para a mais recente" icone="layout-dashboard">
          <figure style={{ margin: 0 }} role="img" aria-label={`Bônus das últimas ${hist.length} campanhas: ${hist.map((c) => `${dataCurta(c.vistaEm)} ${pct(c.bonus)}`).join(', ')}.`}>
            <div className="mkp-hist" aria-hidden="true">
              {hist.map((c, i) => (
                <div key={`${c.vistaEm}${i}`} className="mkp-hist__col">
                  <span className="mkp-hist__v">{num(c.bonus ?? 0)}</span>
                  <span className={`mkp-hist__barra${c.situacao !== 'encerrada' ? ' is-agora' : ''}`} style={{ height: `${Math.max(6, ((c.bonus ?? 0) / maxH) * 100)}px` }} />
                  <span className="mkp-hist__d">{dataCurta(c.vistaEm)}</span>
                </div>
              ))}
            </div>
          </figure>
        </Painel>
        <aside className="mkp-ferr" style={{ display: 'flex', flexDirection: 'column', gap: 16 }} aria-label="Ferramentas do par">
          {atual !== null ? <Painel titulo="Quantas milhas chegam" icone="plane"><CalculadoraMilhas bonus={atual} destino={destinoNome || 'o programa de destino'} /></Painel> : null}
          {d.slug ? <Painel titulo="Pedido de aviso" icone="bell-ring"><AlertaPar slug={d.slug} rotulo={d.rotulo} /></Painel> : null}
        </aside>
      </div>

      <Painel
        titulo="Campanhas registradas"
        subtitulo={<>{`${d.campanhas.length} campanhas${d.campanhas.length ? ` desde ${dataMesAno(d.campanhas.at(-1)!.vistaEm)}` : ''}, cada uma com o link da fonte`} <SeloPremium recurso="md_historico" compacto /></>}
        icone="file-text"
        justo
        acoes={exportacao.liberado && d.campanhas.length ? (
          <span className="lnk-linha" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <a className="mkp-link" href={hrefPlanilhaPar(d.slug ?? d.chave)} download><Icone nome="download" tamanho={16} /> Baixar planilha (CSV)</a>
            <SeloPremium recurso="md_exportacao" compacto />
          </span>
        ) : null}
      >
        <BlocoPro recurso="md_historico">
        <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Campanhas registradas (role para o lado)">
          <table className="lnk-tabela">
            <thead><tr><th scope="col" className="is-fixa">Vista em</th><th scope="col">Bônus</th><th scope="col">Até</th><th scope="col">Situação</th><th scope="col">Fonte</th></tr></thead>
            <tbody>
              {d.campanhas.map((c) => (
                <tr key={`${c.vistaEm}${c.link}`}>
                  <th scope="row" className="is-fixa">{dataBr(c.vistaEm)}</th>
                  <td><strong>{pct(c.bonus)}</strong>{c.todosOsParceiros ? ' · todos os parceiros' : ''}{c.relampago ? ' · relâmpago' : ''}</td>
                  <td className={c.ate ? undefined : 'is-vazio'}>{c.ate ? dataBr(c.ate) : 'Não informado'}</td>
                  <td><StatusCampanha status={c.situacao === 'encerrada' ? 'encerrada' : 'ativa'} />{c.situacao === 'vigente_estimada' ? <span className="mkp-ajuda" style={{ display: 'block' }}>prazo não informado</span> : null}{c.confirmadaPeloPrograma ? <span className="mkp-ajuda" style={{ display: 'block' }}>confirmada pelo programa</span> : null}</td>
                  <td><a href={c.link} target="_blank" rel="noopener noreferrer">Abrir <Icone nome="external-link" tamanho={12} /></a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </BlocoPro>
      </Painel>
      {textos ? <PerguntasDoPar perguntas={textos.perguntas} /> : null}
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
    <div className="lnk-tela mkp-tela">
      <FaixaProposta p={p} caminho="/indicadores/milheiro" />
      <PageHead title="Termômetro do milheiro" lead="Valor por mil milhas citado nas ofertas do mercado, por programa. Não é cotação nem preço de venda." crumbs={[{ label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Milheiro' }]} />
      <div className="lnk-linha" style={{ gap: 8, marginTop: -12 }}>{d ? <Selo tipo="atualizado" data={d.atualizadoEm} /> : null}<SeloPremium recurso="md_milheiro" /></div>
      <BlocoPro recurso="md_milheiro">
      {!progs.length ? <EstadoVazio titulo="Ainda sem citações suficientes">Cada programa aparece quando tiver 5 ou mais citações em 30 dias.</EstadoVazio> : (
        <>
          <ul className="mkp-mil">
            {progs.map((m) => {
              const t = m.tendencia ? TEND[m.tendencia] : null;
              return (
                <li key={m.programa} className="lnk-bento-card">
                  <div className="mkp-mil__topo">
                    <SeloLogo nome={m.programa} src={logoDe(m.programa)} />
                    <h3>{m.programa}</h3>
                    {t ? <span className="mkp-tend"><Icone nome={t.ic} tamanho={14} />{t.txt}</span> : null}
                  </div>
                  <div className="mkp-mil__valor">
                    <div><strong>{brl(m.mediana7d)}</strong><small>mediana dos últimos 7 dias</small></div>
                    <Sparkline valores={m.semanas} rotulo={`Mediana semanal nas últimas 4 semanas: ${m.semanas.map((v) => (v === null ? 'sem dado' : brl(v))).join(', ')}`} />
                  </div>
                  {m.minimo30d !== null && m.maximo30d !== null && m.mediana30d !== null ? (
                    <BarraFaixa min={m.minimo30d} max={m.maximo30d} mediana={m.mediana30d} escalaMin={lo} escalaMax={hi} rotulo={`Faixa em 30 dias de ${brl(m.minimo30d)} a ${brl(m.maximo30d)}, mediana ${brl(m.mediana30d)}`} />
                  ) : null}
                  <dl>
                    <div><dt>Mediana 30 dias</dt><dd>{brl(m.mediana30d)}</dd></div>
                    <div><dt>Faixa 30 dias</dt><dd>{brl(m.minimo30d)} a {brl(m.maximo30d)}</dd></div>
                    <div><dt>Citações</dt><dd>{m.citacoes30d}</dd></div>
                  </dl>
                </li>
              );
            })}
          </ul>
          <p className="mkp-ajuda">A barra de cada programa usa a mesma escala (de {brl(lo)} a {brl(hi)}), para comparar entre programas. Só entram programas com 5 ou mais citações em 30 dias.</p>
        </>
      )}
      </BlocoPro>
    </div>
  );
}

const reais = (v: number | null) => (v === null ? 'Não informado' : `R$ ${v.toLocaleString('pt-BR')}`);

export function CartoesProposta({ p, d, programa = '' }: { p: Proposta; d: CartoesPublicos | null; programa?: string }) {
  const todos = d?.cartoes ?? [];
  const progs = [...todos.reduce((m, c) => m.set(c.programa, (m.get(c.programa) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  const cs = programa ? todos.filter((c) => c.programa === programa) : todos;
  const hrefProg = (x: string) => comP(x ? `/indicadores/cartoes?programa=${encodeURIComponent(x)}` : '/indicadores/cartoes', p);
  return (
    <div className="lnk-tela mkp-tela">
      <FaixaProposta p={p} caminho="/indicadores/cartoes" />
      <PageHead title="Cartões que mais pontuam" lead="Pontos por dólar gasto, conferidos na página de cada emissor. Desempate pela anuidade menor. Confira as condições no site do banco antes de pedir o cartão." crumbs={[{ label: 'Market Data', href: comP(`/indicadores`, p) }, { label: 'Cartões' }]} />
      {d ? <div className="lnk-linha" style={{ gap: 8, marginTop: -12 }}><Selo tipo="atualizado" data={d.atualizadoEm} /></div> : null}
      {progs.length > 1 ? (
        <div role="group" aria-label="Programa de pontos do cartão" className="mkp-chips">
          <ChipLink href={hrefProg('')} ativo={!programa}>Todos ({todos.length})</ChipLink>
          {progs.map(([nome, n]) => (
            <a key={nome} href={hrefProg(programa === nome ? '' : nome)} className={`lnk-chip${programa === nome ? ' is-ativo' : ''}`} aria-current={programa === nome ? 'true' : undefined}>
              <SeloLogo nome={nome} src={logoDe(nome)} />{nome}<span className="mkp-chips__n">{n}</span>
            </a>
          ))}
        </div>
      ) : null}
      {!cs.length ? <EstadoVazio titulo="Ainda sem cartões conferidos">Cada cartão aparece depois de conferido na página do emissor nos últimos 90 dias.</EstadoVazio> : (
        <ol className="mkp-rank" aria-label="Ranking de cartões">
          {cs.map((c) => (
            <li key={`${c.emissor}-${c.cartao}`} className="lnk-bento-card">
              <span className="mkp-rank__pos"><span className="lnk-sr">Posição </span>{c.posicao}</span>
              <SeloLogo nome={c.emissor} src={logoDe(c.emissor)} />
              <div><h3>{c.emissor} {c.cartao}</h3><span className="mkp-ajuda" style={{ margin: 0 }}>{c.programa}</span></div>
              <dl className="mkp-rank__dados">
                <div><dt>Pontos por US$</dt><dd className="mkp-rank__pts">{c.pontosPorDolar.toLocaleString('pt-BR')}</dd></div>
                <div><dt>Anuidade</dt><dd>{reais(c.anuidade)}</dd></div>
                <div><dt>Renda mínima</dt><dd>{reais(c.rendaMinima)}</dd></div>
              </dl>
              {c.destaques ? <p className="mkp-rank__dest">{c.destaques}</p> : null}
              <a className="mkp-rank__fonte" href={c.link} target="_blank" rel="noopener noreferrer">Conferido em {dataBr(c.conferidoEm)} na página do emissor <Icone nome="external-link" tamanho={12} /></a>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function ProgramaProposta({ p, d, id, nome }: { p: Proposta; d: CampanhasPublicas; id: string; nome: string }) {
  const como = (e: 'origem' | 'destino') => d.pares.filter((x) => x[e]?.id === id).sort((a, b) => (b.vigente?.bonus ?? -1) - (a.vigente?.bonus ?? -1));
  const lista = (titulo: string, ps: ReturnType<typeof como>, vazio: string, idS: string) => (
    <Secao id={idS} titulo={`${titulo} (${ps.length})`}>
      {ps.length ? <ul className="mkp-grade">{ps.map((x) => <CartaoParLn key={x.chave} p={x} href={comP(`/indicadores/transferencias/${x.slug}`, p)} />)}</ul> : <p className="mkp-vazio-mini">{vazio}</p>}
    </Secao>
  );
  return (
    <div className="lnk-tela mkp-tela">
      <FaixaProposta p={p} caminho={`/indicadores/programas/${id}`} />
      <div className="pt-pagehead" style={{ marginBottom: 0 }}>
        <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Market Data', href: comP(`/indicadores`, p) }, { label: nome }]} />
      </div>
      <header className="mkp-par-cab"><SeloLogo nome={nome} src={logoDe(nome)} tamanho="grande" /><h1>{nome}</h1></header>
      <div className="lnk-linha" style={{ gap: 8 }}><Selo tipo="atualizado" data={d.atualizadoEm} /><SeloPremium recurso="md_programa" /></div>
      <BlocoPro recurso="md_programa">
        {lista(`Para ${nome}`, como('destino'), `Nenhuma campanha para ${nome} como destino em 12 meses.`, 'para')}
        {lista(`De ${nome}`, como('origem'), `Nenhuma campanha saindo de ${nome} em 12 meses.`, 'de')}
      </BlocoPro>
    </div>
  );
}

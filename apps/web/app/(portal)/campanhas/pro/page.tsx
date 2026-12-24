import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Icone, Indicador, LinhaDeIndicadores, Selo, linkFiltro } from '@ln/ui';
import { diaSP } from '@ln/intelligence';
import { Abertura, CampoLista, Colunas, Controles, TopoSecao } from '../../_components/secao/Secao';
import { PaginaLd } from '../../_components/PaginaLd';
import { tituloSeo } from '../../_lib/seo-textos';
import { campanhasLigadas } from '../../_lib/campanhas-ln';
import { EventosLn } from '../../programas/_components/EventosLn';
import {
  ROTULO_TIPO_PRO, TIPOS_PRO, carregarPro, cobertura, doMes, duracaoDias, faixasDoMes, filtrarPro, hrefPro, lerFiltrosPro, mesesDisponiveis,
  nomeProg, type ArquivoPro, type CampanhaPro, type FiltrosPro,
} from '@/lib/ln/campanhas-pro';
import { SeloPremium } from '../../_components/SeloPremium';
import { acessoPremium } from '@/lib/ln/acesso-premium';
import { lerListaCampanhas } from '../../_lib/campanhas-ln';
import { comAoVivo } from '@/lib/ln/campanhas-pro';
import { textoSobre } from '@/lib/ln/cores-marcas';
import { SubmenuCampanhas } from '../_components/SubmenuCampanhas';
import './campanhas-pro.css';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const TITULO = 'Campanhas Pro';
const LEAD = 'Todas as campanhas de pontos e milhas desde janeiro de 2022, mês a mês, com os contra-ataques marcados.';
const TRILHA = [{ label: 'Campanhas', href: '/campanhas' }, { label: 'Pro' }];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
const dm = (d: string) => `${Number(d.slice(8, 10))} ${MESES_C[Number(d.slice(5, 7)) - 1]}`;
const dma = (d: string) => `${dm(d)} ${d.slice(0, 4)}`;
const hora = (s: string) => s.slice(11, 16);

export async function generateMetadata(): Promise<Metadata> {
  if (!campanhasLigadas()) return { title: 'Página não encontrada' };
  return {
    title: tituloSeo(`${TITULO}: campanhas de pontos e milhas desde 2022`),
    description: 'Calendário mês a mês de transferências bonificadas, compra de pontos, clubes, acúmulo e resgates desde janeiro de 2022, com contra-ataques entre programas.',
    alternates: { canonical: '/campanhas/pro' },
  };
}

function corDe(arq: ArquivoPro, id: string): string {
  return arq.programas[id]?.cor ?? '#5b6b69';
}
function Logo({ arq, id}: { arq: ArquivoPro; id: string | null }) {
  if (!id) return null;
  const p = arq.programas[id];
  if (p?.slug) return <img className="lnp-logo" src={`/brands/${p.slug}/padrao.png`} alt="" width={44} height={24} loading="lazy" decoding="async" />;
  return <span className="lnp-logo is-mono" style={{ background: corDe(arq, id) }} aria-hidden="true">{(p?.nome ?? id).slice(0, 1)}</span>;
}
function Fontes({ arq, c }: { arq: ArquivoPro; c: CampanhaPro }) {
  const vistos = new Set<string>();
  return (
    <span className="lnp-fontes">
      {c.s.filter(([b]) => (vistos.has(b) ? false : (vistos.add(b), true))).map(([b, url, pub]) => (
        <a key={url} href={url} rel="noopener nofollow" target="_blank" title={`${arq.fontes[b]?.nome ?? b}, publicado em ${dma(pub)} às ${hora(pub)}`}>{arq.fontes[b]?.nome ?? b}</a>
      ))}
      {c.s.length > vistos.size ? <span className="lnp-sutil">+{c.s.length - vistos.size} {c.s.length - vistos.size === 1 ? 'post' : 'posts'}</span> : null}
    </span>
  );
}
function Periodo({ c }: { c: CampanhaPro }) {
  return (
    <span className="num">
      {dm(c.i)}{c.if === 'pub' ? <abbr className="lnp-sutil" title="Início pela primeira publicação: a fonte não declarou a data de início"> (1ª pub.)</abbr> : null}
      {' a '}
      {c.f ? dm(c.f) : <abbr className="lnp-nc" title="Fim não informado pela fonte">n/c</abbr>}
    </span>
  );
}
function Contra({ c, arq }: { c: CampanhaPro; arq: ArquivoPro }) {
  if (!c.gatilho || !c.ca) return c.respostas.length ? <span className="lnp-gatilho">Provocou {c.respostas.length} {c.respostas.length === 1 ? 'resposta' : 'respostas'}</span> : null;
  return (
    <span className="lnp-contra" title={`Resposta a: ${c.gatilho.titulo} (${dma(c.gatilho.i)}). Chance de ser resposta tática: ${c.ca.pr}%.`}>
      <Icone nome="zap" tamanho={12} /> Contra-ataque a {nomeProg(arq, c.gatilho.faixa)} em {c.ca.h < 1 ? 'menos de 1 h' : `${c.ca.h} h`} ({c.ca.pr}%)
    </span>
  );
}

function Gantt({ arq, lista, mes, hoje, maxLinhas, hrefProg }: { arq: ArquivoPro; lista: CampanhaPro[]; mes: string; hoje: string; maxLinhas: number; hrefProg: (p: string) => string }) {
  const faixas = faixasDoMes(lista, mes);
  const nDias = Number(new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate());
  const hojeN = hoje.startsWith(mes) ? Number(hoje.slice(8)) : null;
  if (!faixas.length) return <p className="lnk-ajuda">Nenhuma campanha encontrada em {nomeMes(mes)} com esses filtros.</p>;
  return (
    <div className="lnp-gantt-rolo" role="region" aria-label={`Calendário de ${nomeMes(mes)}`} tabIndex={0}>
      <div className="lnp-gantt" style={{ ['--dias' as string]: nDias }}>
        <div className="lnp-g-cab">
          <span className="lnp-g-prog" />
          <span className="lnp-g-dias">{Array.from({ length: nDias }, (_, i) => <span key={i} className={hojeN === i + 1 ? 'is-hoje' : undefined}>{i + 1}</span>)}</span>
        </div>
        {faixas.map((fx) => (
          <div key={fx.programa} className="lnp-g-faixa">
            <span className="lnp-g-prog"><Logo arq={arq} id={fx.programa} /> <span>{nomeProg(arq, fx.programa)}</span></span>
            <span className="lnp-g-linhas">
              {fx.linhas.slice(0, maxLinhas).map((ln, i) => (
                <span key={i} className="lnp-g-linha">
                  {ln.map((b) => (
                    <a key={b.c.id} href={`#c-${b.c.id}`}
                      className={`lnp-barra${b.c.f ? '' : ' is-nc'}${b.c.ca ? ' is-contra' : ''}${b.cortaAntes ? ' corta-antes' : ''}${b.cortaDepois ? ' corta-depois' : ''}`}
                      style={{ gridColumn: `${b.de} / ${b.ate + 1}`, ['--cor' as string]: corDe(arq, fx.programa), ['--cor-texto' as string]: textoSobre(corDe(arq, fx.programa)).texto, ['--cor-listra' as string]: textoSobre(corDe(arq, fx.programa)).listra }}
                      title={`${b.c.titulo}. ${dma(b.c.i)} a ${b.c.f ? dma(b.c.f) : 'fim n/c'}${b.c.ca ? '. Contra-ataque' : ''}`}>
                      {b.c.ca ? <Icone nome="zap" tamanho={11} /> : null}
                      <span>{b.c.p !== null ? `${b.c.p}% ` : ''}{b.c.t === 'transfer_bonus' ? nomeProg(arq, b.c.o) : b.c.tipoRotulo}</span>
                    </a>
                  ))}
                </span>
              ))}
              {fx.linhas.length > maxLinhas ? (
                <a className="lnp-g-mais" {...linkFiltro(hrefProg(fx.programa))}>
                  +{fx.linhas.slice(maxLinhas).flat().length} campanhas de {nomeProg(arq, fx.programa)} neste mês
                </a>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function CampanhasProPage({ searchParams }: Props) {
  if (!campanhasLigadas()) notFound();
  // Ponto de corte do LN Pro: desligado por decisão do dono (aberto para todos, sem cobrança). Com o corte ligado, sem plano = 404 por ora.
  if (!acessoPremium('campanhas_pro').liberado) notFound();
  const hoje = diaSP(new Date());
  const f = lerFiltrosPro(await searchParams, hoje);
  const base = await carregarPro();
  const { arq, lista } = comAoVivo(base, await lerListaCampanhas());
  // o dia da leitura mais nova: o arquivo curado ou a campanha ao vivo somada a ele
  const atualizadoEm = lista.reduce((m, c) => (c.id.startsWith('v-') && c.s[0]![2].slice(0, 10) > m ? c.s[0]![2].slice(0, 10) : m), arq.geradoEm.slice(0, 10));
  const meses = mesesDisponiveis(hoje);
  const idx = meses.indexOf(f.mes);
  const filtradas = filtrarPro(lista, f);
  const domes = doMes(filtradas, f.mes).sort((a, b) => a.i.localeCompare(b.i) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
  const comecam = domes.filter((c) => c.i.startsWith(f.mes));
  const transf = comecam.filter((c) => c.t === 'transfer_bonus' && c.p !== null && c.o !== c.d);
  const maior = transf.sort((a, b) => (b.p ?? 0) - (a.p ?? 0))[0];
  const nContra = comecam.filter((c) => c.ca).length;
  const filtroAtivo = Boolean(f.programa || f.tipo || f.contra);
  const totalMes = lista.filter((c) => c.i.startsWith(f.mes)).length;
  const cob = cobertura(filtradas, hoje); // o gráfico segue os filtros
  const cobTudo = filtroAtivo ? cobertura(lista, hoje) : cob;
  const ano = f.mes.slice(0, 4);
  const anos = [...new Set(meses.map((m) => m.slice(0, 4)))];
  const totalAno = (a: string) => cob.meses.filter((m) => m.mes.startsWith(a)).reduce((s, m) => s + m.total, 0);
  /** O mesmo mês em outro ano; se ele ainda não chegou, o último mês disponível. */
  const mesNoAno = (a: string) => (meses.includes(`${a}${f.mes.slice(4)}`) ? `${a}${f.mes.slice(4)}` : meses.at(-1)!);
  const programasOpc = [...new Set(lista.flatMap((c) => [c.o, c.d]).filter((x): x is string => Boolean(x)))]
    .sort((a, b) => nomeProg(arq, a).localeCompare(nomeProg(arq, b), 'pt-BR'));
  const com = (x: Partial<FiltrosPro>) => hrefPro({ ...f, ...x });

  return (
    <div data-estilo="ln" className="lnk-tela lnp">
      <EventosLn evento="campanhas_pro_vista" props={{ mes: f.mes, filtros_ativos: [f.programa && 'programa', f.tipo && `tipo:${f.tipo}`, f.contra && 'contra'].filter(Boolean).join(',') || 'nenhum', n_resultados: domes.length }} />
      <PaginaLd nome={TITULO} descricao={LEAD} path="/campanhas/pro" trilha={TRILHA} />
      <TopoSecao titulo={TITULO} lead={LEAD} trilha={TRILHA}>
        <Selo tipo="atualizado" data={`${atualizadoEm}T12:00:00-03:00`} />
        <SeloPremium recurso="campanhas_pro" />
      </TopoSecao>
      <SubmenuCampanhas ativo="pro" />
      <Abertura resposta={maior ? {
        rotulo: `Maior bônus de transferência em ${nomeMes(f.mes)}`, antes: 'até', numero: `${maior.p}%`,
        marca: <span className="lnp-camp"><Logo arq={arq} id={maior.o} /><Logo arq={arq} id={maior.d} /></span>,
        titulo: <a href={`#c-${maior.id}`}>{nomeProg(arq, maior.o)} → {nomeProg(arq, maior.d)}</a>, apoio: `${dm(maior.i)} a ${maior.f ? dm(maior.f) : 'fim não informado'}`,
      } : null}>
      <LinhaDeIndicadores rotulo={`Números de ${nomeMes(f.mes)}${filtroAtivo ? ', com os filtros' : ''}`}>
        <Indicador rotulo={filtroAtivo ? 'Começaram no mês (no filtro)' : 'Começaram no mês'} valor={String(comecam.length)} />
        <Indicador rotulo="Transferências bonificadas" valor={String(transf.length)} />
        {maior ? null : <Indicador rotulo="Maior bônus de transferência" valor="Nenhum no mês" />}
        <Indicador rotulo="Contra-ataques" valor={String(nContra)} />
      </LinhaDeIndicadores>
      </Abertura>

      <Controles
        acao="/campanhas/pro"
        ativos={[f.programa, f.tipo, f.contra].filter(Boolean).length}
        abas={(
          <nav className="lnk-seg" aria-label="Ano">
            {/* o mais recente primeiro: no celular a faixa rola e o ano aberto fica à vista */}
            {[...anos].reverse().map((a) => <a key={a} {...linkFiltro(com({ mes: mesNoAno(a) }))} className={a === ano ? 'lnk-seg__aba is-ativo' : 'lnk-seg__aba'} aria-current={a === ano ? 'page' : undefined}>{a} <span className="lnk-seg__n">({totalAno(a).toLocaleString('pt-BR')})</span></a>)}
          </nav>
        )}
        campos={(
          <>
            <CampoLista id="p-mes" nome="mes" rotulo="Mês" valor={f.mes} opcoes={[...meses].reverse().map((m) => ({ valor: m, rotulo: nomeMes(m) }))} />
            <CampoLista id="p-prog" nome="programa" rotulo="Programa" todos="Todos" valor={f.programa} opcoes={programasOpc.map((p) => ({ valor: p, rotulo: nomeProg(arq, p) }))} />
            <CampoLista id="p-tipo" nome="tipo" rotulo="Tipo" todos="Todos" valor={f.tipo} opcoes={TIPOS_PRO.map((t) => ({ valor: t, rotulo: ROTULO_TIPO_PRO[t] }))} />
            <label className="sec-marca"><input type="checkbox" name="contra" value="1" defaultChecked={f.contra} /> Só contra-ataques</label>
          </>
        )}
        resultado={<><strong>{domes.length}</strong> {domes.length === 1 ? 'campanha' : 'campanhas'} em {nomeMes(f.mes)}, de {lista.length.toLocaleString('pt-BR')} desde janeiro de 2022</>}
        limpar={filtroAtivo ? hrefPro({ mes: f.mes, programa: null, tipo: null, contra: false }) : null}
      />

      <Colunas
        rotulo={`Campanhas por mês de início em ${ano}`}
        unidade={['campanha', 'campanhas']}
        parteNome={['contra-ataque', 'contra-ataques']}
        itens={MESES_C.map((r, i) => {
          const m = `${ano}-${String(i + 1).padStart(2, '0')}`;
          const x = cob.meses.find((y) => y.mes === m);
          return { id: m, rotulo: r, nome: nomeMes(m), valor: x?.total ?? 0, parte: x?.contra, href: x ? com({ mes: m }) : undefined, ativa: m === f.mes };
        })}
        legenda={<>Campanhas que começaram em cada mês{filtroAtivo ? ', com os filtros' : ''}. <span className="sec-col__chave" /> parte que foi contra-ataque. Toque num mês para abrir.</>}
      />

      <section aria-labelledby="mes-titulo" className="lnk-pilha" style={{ gap: 16 }}>
        <div className="sec-mes">
          {idx > 0 ? <a className="lnk-btn lnk-btn--quieto lnk-btn--icone" {...linkFiltro(com({ mes: meses[idx - 1] }))} aria-label={`Mês anterior: ${nomeMes(meses[idx - 1]!)}`}><Icone nome="chevron-left" tamanho={16} /></a> : null}
          <h2 id="mes-titulo">{nomeMes(f.mes)}</h2>
          {idx < meses.length - 1 ? <a className="lnk-btn lnk-btn--quieto lnk-btn--icone" {...linkFiltro(com({ mes: meses[idx + 1] }))} aria-label={`Próximo mês: ${nomeMes(meses[idx + 1]!)}`}><Icone nome="chevron-right" tamanho={16} /></a> : null}
        </div>
        {f.contra ? (
          <p className="lnk-ajuda" style={{ margin: 0 }}>
            Só contra-ataques: {nContra} {nContra === 1 ? 'resposta' : 'respostas'} começaram no mês e {comecam.length - nContra} {comecam.length - nContra === 1 ? 'campanha provocou' : 'campanhas provocaram'} resposta.
            Sem o filtro, {totalMes} campanhas começaram em {nomeMes(f.mes)}. <a {...linkFiltro(com({ contra: false }))}>Tirar o filtro</a>
          </p>
        ) : filtroAtivo ? <p className="lnk-ajuda" style={{ margin: 0 }}>Números com os filtros aplicados. Sem filtro, {totalMes} campanhas começaram em {nomeMes(f.mes)}.</p> : null}

        <Gantt arq={arq} lista={filtradas} mes={f.mes} hoje={hoje} maxLinhas={f.programa ? 99 : 5} hrefProg={(p) => `${com({ programa: p })}#mes-titulo`} />
        <p className="lnk-ajuda lnp-legenda">
          <span className="lnp-barra-amostra" /> vigência declarada pela fonte · <span className="lnp-barra-amostra is-nc" /> fim não informado (n/c) · <Icone nome="zap" tamanho={12} /> contra-ataque
        </p>
      </section>

      <section aria-labelledby="lista-titulo">
        <h2 id="lista-titulo">Campanhas de {nomeMes(f.mes)} <small className="lnp-sutil">({domes.length})</small></h2>
        {domes.length ? (
          <div className="lnp-tabela-rolo">
            <table className="lnp-tabela">
              <thead><tr><th scope="col">Período</th><th scope="col">Campanha</th><th scope="col">Tipo</th><th scope="col">%</th><th scope="col">Leitura</th><th scope="col">Fontes</th></tr></thead>
              <tbody>
                {domes.map((c) => (
                  <tr key={c.id} id={`c-${c.id}`}>
                    <td data-r="Período"><Periodo c={c} />{duracaoDias(c) ? <span className="lnp-sutil"> · {duracaoDias(c)} d</span> : null}</td>
                    <td data-r="Campanha"><span className="lnp-camp"><Logo arq={arq} id={c.o} /><Logo arq={arq} id={c.d} /> {c.titulo}</span>{c.rel ? <span className="lnp-tag">relâmpago</span> : null}{c.tod ? <span className="lnp-tag">todos os parceiros</span> : null}</td>
                    <td data-r="Tipo">{c.tipoRotulo}</td>
                    <td data-r="%" className="num" data-vazio={c.p === null ? '' : undefined}>{c.p !== null ? `${c.p}%` : '—'}{c.pk === 'desconto' ? <span className="lnp-sutil"> desc.</span> : null}</td>
                    <td data-r="Leitura" data-vazio={!(c.gatilho && c.ca) && !c.respostas.length && c.n === undefined ? '' : undefined}><Contra c={c} arq={arq} />{c.n !== undefined ? <span className="lnp-nota" title="Nota da oferta (0 a 100) diante do histórico do mesmo par">nota {c.n}</span> : null}</td>
                    <td data-r="Fontes"><Fontes arq={arq} c={c} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="lnk-ajuda">Nada neste mês com esses filtros.</p>}
      </section>

      <section aria-labelledby="cob-titulo" className="lnp-cob">
        <h2 id="cob-titulo">Por programa</h2>
        <p className="lnk-ajuda">Campanhas de cada programa desde janeiro de 2022. Toque num programa para filtrar.</p>
        <ul className="lnp-progs">
          {cobTudo.programas.slice(0, 40).map(([p, n]) => (
            <li key={p}><a {...linkFiltro(com({ programa: p }))}><Logo arq={arq} id={p} /> {nomeProg(arq, p)} <span className="num">{n}</span></a></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="metodo-titulo" className="lnp-metodo">
        <h2 id="metodo-titulo">Como montamos</h2>
        <p>
          A redação leu o arquivo completo de {Object.values(base.arq.fontes).map((x, i, a) => <span key={x.url}><a href={x.url} rel="noopener">{x.nome}</a>{i < a.length - 2 ? ', ' : i === a.length - 2 ? ' e ' : ''}</span>)} desde janeiro de 2022
          e registrou cada campanha uma única vez, mesmo quando mais de um blog a publicou. O início vem do texto da fonte; quando ela não diz,
          vale a primeira publicação. O fim só aparece quando a fonte declara; sem isso, marcamos n/c. O contra-ataque é a leitura do radar LN
          pelo horário de publicação: uma campanha de um grupo aéreo que sai até 36 horas depois de outra de um grupo rival, com a chance de
          ser resposta tática.
        </p>
      </section>
    </div>
  );
}

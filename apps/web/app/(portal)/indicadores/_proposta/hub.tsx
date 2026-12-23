import { logoDe } from './logos';
// /indicadores nas três propostas (A painel, B lista compacta, C decisão primeiro). Mesmos dados da tela atual.
import { Icone, Indicador, LinhaDeIndicadores, Painel, Selo, SeloLogo, EstadoVazio } from '@ln/ui';
import { ordemRetorno, ritmoVale } from '@/lib/ln/ritmo-par';
import type { CampanhasPublicas, ParPublico } from '@/app/api/_lib/campanhas-publicas';
import type { CartoesPublicos, MilheiroPublico } from '../../_lib/campanhas';
import { PageHead } from '../../_components/ui';
import { Abertura, TopoSecao } from '../../_components/secao/Secao';
import { distanciaDaMedia } from '@/lib/ln/destaques';
import { SeloPremium } from '../../_components/SeloPremium';
import { BlocoPro } from './pro';
import { comP, type Proposta } from './ativa';
import {
  CartaoParLn, FaixaProposta, LinhaDoPar, TrilhoRitmo, dataCurta, diaMes, LogoPar, NomePar, ReguaMini, Secao, SeloVeredito, Sparkline, brl, pct, programasDosPares, tomDe,
} from './pecas';

type Dados = { camp: CampanhasPublicas | null; mil: MilheiroPublico | null; car: CartoesPublicos | null };

const ordemNoAr = (a: ParPublico, b: ParPublico) => (b.vigente?.bonus ?? 0) - (a.vigente?.bonus ?? 0);

/** Linha da lista compacta (B): logos, par, fatos, régua, bônus e veredito. */
export function LinhaPar({ p, href }: { p: ParPublico; href: string }) {
  return (
    <li>
      <a className="mkp-linha" href={href}>
        <LogoPar p={p} />
        <span className="mkp-linha__nome"><NomePar p={p} /></span>
        <span className="mkp-linha__meta">
          {p.mediaBonus12m !== null ? <span>média {pct(p.mediaBonus12m)}</span> : null}
          <span>{p.campanhas12m} em 12 meses</span>
          {p.vigenteAte ? <span>até {diaMes(p.vigenteAte)}</span> : null}
        </span>
        <span className="mkp-linha__regua">
          <ReguaMini min={p.minimoBonus12m} media={p.mediaBonus12m} max={p.maiorBonus12m} atual={p.vigente?.bonus ?? null} rotulo={false} />
        </span>
        <span className="mkp-linha__lado">
          {p.vigente ? <span className="mkp-linha__bonus">{pct(p.vigente.bonus)}</span> : <span className="mkp-linha__bonus is-sem">{p.ultima ? `último ${pct(p.ultima.bonus)} em ${dataCurta(p.ultima.vistaEm)}` : 'sem registro'}</span>}
          <span className="mkp-linha__vered"><SeloVeredito v={p.veredito} /></span>
        </span>
      </a>
    </li>
  );
}

function cabecalho(p: Proposta, camp: CampanhasPublicas | null) {
  return (
    <>
      <FaixaProposta p={p} caminho="/indicadores" />
      <PageHead title="Loyalty Market Data" lead="Bônus de transferência, preço do milheiro e cartões que mais pontuam, com fonte e data em cada número." crumbs={[{ label: 'Market Data' }]} />
      {camp ? <div className="lnk-linha" style={{ gap: 8, marginTop: -12 }}><Selo tipo="atualizado" data={camp.atualizadoEm} /></div> : null}
    </>
  );
}

function rodape(p: Proposta) {
  return (
    <p className="mkp-ajuda">
      Cada número traz fonte e data. Estimativas aparecem como faixa, nunca como valor exato. <a href={comP('/indicadores/metodologia', p)}>Metodologia</a>.
    </p>
  );
}

function maisCitado(mil: MilheiroPublico | null) {
  return mil?.programas.slice().sort((a, b) => b.citacoes30d - a.citacoes30d)[0] ?? null;
}

export function HubA({ camp, mil, car }: Dados) {
  const p: Proposta = 'a';
  const pares = camp?.pares ?? [];
  const noAr = pares.filter((x) => x.vigente).sort(ordemNoAr);
  const topo = noAr[0];
  const m = maisCitado(mil);
  const c = car?.cartoes[0];
  const progs = programasDosPares(pares);
  return (
    <div className="lnk-tela mkp-tela">
      {cabecalho(p, camp)}
      <LinhaDeIndicadores rotulo="Resumo do mercado">
        <Indicador icone="percent" rotulo="Pares com bônus no ar" valor={String(noAr.length)} contexto={`de ${pares.length} monitorados`} />
        <Indicador icone="trending-up" rotulo="Maior bônus no ar" valor={topo ? pct(topo.vigente?.bonus) : null} contexto={topo ? `${topo.origem?.nome ?? 'Todos'} → ${topo.destino?.nome}` : undefined} />
        <Indicador icone="gauge" rotulo={m ? `Milheiro ${m.programa}` : 'Milheiro'} valor={m ? brl(m.mediana7d) : null} contexto="mediana 7 dias" href={comP('/indicadores/milheiro', p)} />
        <Indicador icone="credit-card" rotulo="Cartão que mais pontua" valor={c ? `${c.pontosPorDolar.toLocaleString('pt-BR')} pts/US$` : null} contexto={c ? `${c.emissor} ${c.cartao}` : undefined} href={comP('/indicadores/cartoes', p)} />
      </LinhaDeIndicadores>

      <Secao id="noar" titulo="No ar agora" sub="O bônus de hoje contra os últimos 12 meses do mesmo par." acao={<a className="mkp-link" href={comP('/indicadores/transferencias', p)}>Ver todos os {pares.length} pares <Icone nome="arrow-right" tamanho={16} /></a>}>
        {noAr.length ? (
          <ul className="mkp-grade">{noAr.map((x) => <CartaoParLn key={x.chave} p={x} href={comP(`/indicadores/transferencias/${x.slug}`, p)} />)}</ul>
        ) : <EstadoVazio titulo="Nenhuma transferência bonificada no ar">Veja o histórico por par para saber quando costuma voltar.</EstadoVazio>}
      </Secao>

      <Secao id="programas" titulo="Por programa" sub="Toque num programa para ver os bônus que chegam e que saem dele.">
        <ul className="mkp-progs">
          {progs.map((g) => (
            <li key={g.id}>
              <a href={comP(`/indicadores/programas/${g.id}`, p)}>
                <SeloLogo nome={g.nome} src={logoDe(g.nome)} />
                <span><strong>{g.nome}</strong><small>{g.pares} {g.pares === 1 ? 'par' : 'pares'}{g.noAr ? ` · ${g.noAr} no ar` : ''}</small></span>
              </a>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao id="produtos" titulo="Indicadores">
        <div className="mkp-produtos">
          <article className="lnk-bento-card mkp-produto">
            <h3><a href={comP('/indicadores/transferencias', p)}>Transferências bonificadas</a></h3>
            <p className="mkp-produto__num">{pares.length} pares</p>
            <p>Histórico de bônus por par, mapa de parcerias e próximo bônus provável.</p>
          </article>
          {mil && mil.programas.length ? (
            <article className="lnk-bento-card mkp-produto">
              <h3><a href={comP('/indicadores/milheiro', p)}>Termômetro do milheiro</a></h3>
              <p className="mkp-produto__num">{mil.programas.length} programas</p>
              <p>Preço por mil milhas citado nas ofertas, com faixa e tendência.</p>
            </article>
          ) : null}
          {car && car.cartoes.length ? (
            <article className="lnk-bento-card mkp-produto">
              <h3><a href={comP('/indicadores/cartoes', p)}>Cartões que mais pontuam</a></h3>
              <p className="mkp-produto__num">{car.cartoes.length} cartões</p>
              <p>Pontos por dólar, conferidos na página de cada emissor.</p>
            </article>
          ) : null}
        </div>
      </Secao>
      {rodape(p)}
    </div>
  );
}

export function HubB({ camp, mil, car }: Dados) {
  const p: Proposta = 'b';
  const pares = camp?.pares ?? [];
  const noAr = pares.filter((x) => x.vigente).sort(ordemNoAr);
  const voltam = pares.filter((x) => !x.vigente && x.proximoBonus30d === 'alta').sort((a, b) => b.campanhas12m - a.campanhas12m).slice(0, 5);
  return (
    <div className="lnk-tela mkp-tela">
      {cabecalho(p, camp)}
      <div className="mkp-duas">
        <div className="mkp-pilha" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <Secao id="noar" titulo={`No ar agora (${noAr.length})`} acao={<a className="mkp-link" href={comP('/indicadores/transferencias', p)}>Todos os pares <Icone nome="arrow-right" tamanho={16} /></a>}>
            <div className="mkp-lista" style={{ padding: 0 }}>
              <div className="mkp-cab-lista" aria-hidden="true"><span>Par</span><span /><span>12 meses</span><span>Faixa</span><span style={{ textAlign: 'right' }}>Agora</span></div>
              <ul className="mkp-lista" style={{ boxShadow: 'none', borderRadius: 0 }}>{noAr.map((x) => <LinhaPar key={x.chave} p={x} href={comP(`/indicadores/transferencias/${x.slug}`, p)} />)}</ul>
            </div>
          </Secao>
          {voltam.length ? (
            <Secao id="voltam" titulo="Sem bônus agora, chance alta de voltar" sub={<>Pelo ritmo do próprio par nos últimos 24 meses. <Selo tipo="estimativa" dica={false} /></>}>
              <ul className="mkp-lista">{voltam.map((x) => <LinhaPar key={x.chave} p={x} href={comP(`/indicadores/transferencias/${x.slug}`, p)} />)}</ul>
            </Secao>
          ) : null}
        </div>
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }} aria-label="Outros indicadores">
          {mil && mil.programas.length ? (
            <Painel titulo="Milheiro" subtitulo="Mediana dos últimos 7 dias" icone="gauge" justo acoes={<a className="mkp-link" href={comP('/indicadores/milheiro', p)}>Abrir</a>}>
              <ul className="mkp-lista" style={{ boxShadow: 'none' }}>
                {mil.programas.map((m) => (
                  <li key={m.programa} className="mkp-linha" style={{ gridTemplateColumns: 'auto 1fr auto', minHeight: 56 }}>
                    <SeloLogo nome={m.programa} src={logoDe(m.programa)} />
                    <span className="mkp-linha__nome" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>{m.programa}<small className="mkp-ajuda" style={{ margin: 0, fontWeight: 400 }}>{m.citacoes30d} citações em 30 dias</small></span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Sparkline valores={m.semanas} rotulo={`Milheiro ${m.programa} nas últimas 4 semanas`} largura={64} altura={28} />
                      <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{brl(m.mediana7d)}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </Painel>
          ) : null}
          {car && car.cartoes.length ? (
            <Painel titulo="Cartões que mais pontuam" subtitulo="Pontos por dólar no Brasil" icone="credit-card" justo acoes={<a className="mkp-link" href={comP('/indicadores/cartoes', p)}>Ranking</a>}>
              <ul className="mkp-lista" style={{ boxShadow: 'none' }}>
                {car.cartoes.slice(0, 4).map((c) => (
                  <li key={`${c.emissor}${c.cartao}`} className="mkp-linha" style={{ gridTemplateColumns: 'auto 1fr auto', minHeight: 56 }}>
                    <SeloLogo nome={c.emissor} src={logoDe(c.emissor)} />
                    <span className="mkp-linha__nome" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>{c.emissor}<small className="mkp-ajuda" style={{ margin: 0, fontWeight: 400 }}>{c.cartao}</small></span>
                    <strong>{c.pontosPorDolar.toLocaleString('pt-BR')} pts</strong>
                  </li>
                ))}
              </ul>
            </Painel>
          ) : null}
        </aside>
      </div>
      {rodape(p)}
    </div>
  );
}

/** Onde o par sem bônus agora aparece em Transferências: com ritmo confirmado, sem ritmo ou com histórico curto. Null = está no ar. */
export const retornoDe = (x: ParPublico): 'ritmo' | 'sem_ritmo' | 'curto' | null =>
  x.vigente ? null : x.veredito.estado === 'aprendendo' ? 'curto' : ritmoVale(x) ? 'ritmo' : 'sem_ritmo';

const GRUPOS = [
  { id: 'bom', titulo: 'Bom momento', estados: ['bom', 'recorde'] },
  { id: 'media', titulo: 'Na média', estados: ['media'] },
  { id: 'esperar', titulo: 'Pode valer esperar', estados: ['esperar'] },
  { id: 'curto', titulo: 'Histórico ainda curto', estados: ['aprendendo'] },
];

export function HubC({ camp, mil, car }: Dados) {
  const p: Proposta = 'c';
  const pares = camp?.pares ?? [];
  const noAr = pares.filter((x) => x.vigente).sort(ordemNoAr);
  const bons = noAr.filter((x) => tomDe(x.veredito.estado) === 'ok');
  const destaque = bons[0] ?? noAr[0] ?? null;
  const grupos = GRUPOS.map((g) => ({ ...g, ps: noAr.filter((x) => g.estados.includes(x.veredito.estado)) })).filter((g) => g.ps.length);
  const voltam = pares
    .filter((x) => !x.vigente && (x.proximoBonus30d === 'alta' || x.proximoBonus30d === 'media') && ritmoVale(x))
    .sort(ordemRetorno)
    .slice(0, 6);
  const temRitmo = pares.some((x) => retornoDe(x) === 'ritmo');
  const mils = (mil?.programas ?? []).slice().sort((a, b) => b.citacoes30d - a.citacoes30d);
  const m = mils.find((x) => x.mediana7d !== null);
  const cartoes = car?.cartoes ?? [];
  const c = cartoes[0];
  const href = (x: ParPublico) => comP(`/indicadores/transferencias/${x.slug}`, p);
  return (
    <div className="lnk-tela mkp-tela dd-tela">
      <FaixaProposta p={p} caminho="/indicadores" />
      <TopoSecao titulo="Loyalty Market Data" lead="Bônus de transferência, preço do milheiro e cartões que mais pontuam, com fonte e data em cada número." trilha={[{ label: 'Market Data' }]}>
        {camp ? <Selo tipo="atualizado" data={camp.atualizadoEm} /> : null}
        <a className="mkp-link" href={comP('/indicadores/metodologia', p)}>Metodologia</a>
      </TopoSecao>
      <Abertura resposta={destaque ? {
        rotulo: bons.length ? 'Melhor oportunidade agora' : 'Maior bônus no ar',
        antes: destaque.vigente?.bonus != null ? 'até' : undefined,
        numero: destaque.vigente?.bonus != null ? pct(destaque.vigente.bonus) : 'No ar',
        marca: <LogoPar p={destaque} />,
        titulo: <a href={href(destaque)}><NomePar p={destaque} /></a>,
        apoio: [
          (destaque.vigente?.bonus != null ? distanciaDaMedia(destaque.vigente.bonus, destaque.mediaBonus12m) : null) ?? destaque.veredito.selo,
          destaque.vigenteAte ? `termina em ${dataCurta(destaque.vigenteAte)}` : null,
        ].filter(Boolean).join(', '),
      } : null}>
        <LinhaDeIndicadores rotulo="Resumo do mercado">
          {camp ? <Indicador rotulo="Pares com bônus no ar" valor={String(noAr.length)} contexto={`de ${pares.length} acompanhados`} /> : null}
          {m ? <Indicador rotulo={`Milheiro ${m.programa}`} valor={brl(m.mediana7d)} contexto="mediana de 7 dias" /> : null}
          {c ? <Indicador rotulo="Mais pontos por dólar" valor={c.pontosPorDolar.toLocaleString('pt-BR')} contexto={`${c.emissor} ${c.cartao}`} /> : null}
        </LinhaDeIndicadores>
      </Abertura>

      <Secao id="decisao" titulo="Vale transferir agora?" sub={noAr.length ? 'Cada bônus no ar comparado com o menor, a média e o maior do próprio par em 12 meses.' : undefined} acao={noAr.length ? <a className="mkp-link" href={comP('/indicadores/transferencias', p)}>Ver os {pares.length} pares</a> : null}>
        {!camp ? (
          <EstadoVazio titulo="Campanhas indisponíveis no momento">Não foi possível ler as campanhas agora. Tente de novo em alguns minutos.</EstadoVazio>
        ) : !noAr.length ? (
          <EstadoVazio
            titulo="Nenhuma transferência bonificada no ar"
            acao={temRitmo
              ? <a className="lnk-btn lnk-btn--quieto" href={`${comP('/indicadores/transferencias', p)}#g-voltam`}>Ver quando costuma voltar</a>
              : <a className="lnk-btn lnk-btn--quieto" href={comP('/indicadores/transferencias', p)}>Ver todos os pares</a>}
          >
            {temRitmo ? 'Veja há quantos dias foi o último bônus de cada par e o intervalo típico entre eles.' : 'O histórico de cada par continua disponível.'}
          </EstadoVazio>
        ) : grupos.map((g) => (
          <div key={g.id}>
            {grupos.length > 1 || g.id === 'curto' ? <h3 className="sec-grupo__t">{g.titulo} <span>({g.ps.length})</span></h3> : null}
            <ul className="sec-pares">{g.ps.map((x) => <LinhaDoPar key={x.chave} x={x} nivel={grupos.length > 1 || g.id === 'curto' ? 4 : 3} href={href(x)} grafico={<ReguaMini min={x.minimoBonus12m} media={x.mediaBonus12m} max={x.maiorBonus12m} atual={x.vigente?.bonus ?? null} />} />)}</ul>
          </div>
        ))}
      </Secao>

      {voltam.length ? (
        <Secao id="voltam" titulo="Podem voltar em breve" selo={<SeloPremium recurso="md_previsao" />} sub={<>A barra mostra os dias desde o último bônus; o traço marca o intervalo típico do par. <Selo tipo="estimativa" dica={false} /></>} acao={<a className="mkp-link" href={`${comP('/indicadores/transferencias', p)}#g-voltam`}>Ver todos</a>}>
          <BlocoPro recurso="md_previsao"><ul className="sec-pares">{voltam.map((x) => <LinhaDoPar key={x.chave} x={x} href={href(x)} grafico={<TrilhoRitmo x={x} />} />)}</ul></BlocoPro>
        </Secao>
      ) : null}

      {mils.length || cartoes.length ? (
        <div className="dd-duas is-iguais">
          {mils.length ? (
            <Secao id="milheiro" titulo="Valor do milheiro" sub="Mediana dos últimos 7 dias nas ofertas do mercado." acao={<a className="mkp-link" href={comP('/indicadores/milheiro', p)}>Ver faixa e tendência</a>}>
              <ul className="dd-mini">
                {mils.slice(0, 5).map((x) => (
                  <li key={x.programa}>
                    <SeloLogo nome={x.programa} src={logoDe(x.programa)} />
                    <p><strong>{x.programa}</strong><small>{x.citacoes30d} citações em 30 dias</small></p>
                    {x.mediana7d !== null ? <b>{brl(x.mediana7d)}</b> : <span className="dd-sem">Sem citação nos últimos 7 dias</span>}
                  </li>
                ))}
              </ul>
            </Secao>
          ) : null}
          {cartoes.length ? (
            <Secao id="cartoes" titulo="Cartões que mais pontuam" sub="Pontos por dólar gasto no Brasil." acao={<a className="mkp-link" href={comP('/indicadores/cartoes', p)}>Ver os {cartoes.length} cartões</a>}>
              <ul className="dd-mini">
                {cartoes.slice(0, 5).map((x) => (
                  <li key={`${x.emissor}${x.cartao}`}>
                    <SeloLogo nome={x.emissor} src={logoDe(x.emissor)} />
                    <p><strong>{x.emissor} {x.cartao}</strong><small>{x.programa}</small></p>
                    <b>{x.pontosPorDolar.toLocaleString('pt-BR')} <small>por US$</small></b>
                  </li>
                ))}
              </ul>
            </Secao>
          ) : null}
        </div>
      ) : null}
      {rodape(p)}
    </div>
  );
}

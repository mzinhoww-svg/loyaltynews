// Peças das propostas do Market Data (estilo LN 2027). Server components, sem JavaScript no navegador.
// Regras: a cor nunca fala sozinha (todo estado tem texto); logo só de arquivo oficial aprovado, senão monograma (SeloLogo);
// números sempre do site no ar, no padrão brasileiro. Candidatas a subir para packages/ui depois da escolha do dono.
import { diaSP } from '../../_lib/dia-sp';
import type { ReactNode } from 'react';
import { Icone, SeloLogo, Selo, type NomeIconeLn } from '@ln/ui';
import { ritmoVale } from '@/lib/ln/ritmo-par';
import type { ParPublico, VereditoPublico } from '@/app/api/_lib/campanhas-publicas';
import { comP, emPrevia, NOME_PROPOSTA, type Proposta } from './ativa';
import { logoDe } from './logos';
export { logoDe };
import './proposta.css';
import './contraste.css';

export const num = (v: number): string => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
export const pct = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : `${num(v)}%`);
export const diaMes = (iso: string): string => diaSP(iso).slice(5).split('-').reverse().join('/');
export const dataBr = (iso: string): string => diaSP(iso).split('-').reverse().join('/');
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const dataCurta = (iso: string): string => `${Number(diaSP(iso).slice(8))} ${MESES[Number(diaSP(iso).slice(5, 7)) - 1]}`;

/** Faixa de proposta: só na revisão, para o dono saber qual variação está vendo. */
export function FaixaProposta({ p, caminho }: { p: Proposta; caminho: string }) {
  if (!emPrevia()) return null;
  return (
    <nav className="mkp-faixa" aria-label="Variações da proposta">
      <span className="mkp-faixa__rot">Proposta visual</span>
      {(['a', 'b', 'c'] as const).map((x) => (
        <a key={x} href={comP(caminho, x)} aria-current={x === p ? 'page' : undefined} className={x === p ? 'is-ativa' : undefined}>{NOME_PROPOSTA[x]}</a>
      ))}
    </nav>
  );
}

const TOM: Record<string, string> = { recorde: 'ok', bom: 'ok', media: 'info', esperar: 'alerta', sem_campanha: 'neutro', aprendendo: 'neutro' };
const ICONE_V: Record<string, NomeIconeLn> = {
  recorde: 'star', bom: 'trending-up', media: 'gauge', esperar: 'arrow-down-right', sem_campanha: 'clock', aprendendo: 'history',
};
export const tomDe = (estado: string): string => TOM[estado] ?? 'neutro';

/** Veredito curto: pílula com ícone e texto (o texto leva o sentido). */
export function SeloVeredito({ v, grande }: { v: VereditoPublico; grande?: boolean }) {
  return (
    <span className={`mkp-vered is-${tomDe(v.estado)}${grande ? ' is-grande' : ''}`}>
      <Icone nome={ICONE_V[v.estado] ?? 'gauge'} tamanho={grande ? 16 : 13} />
      {v.selo}
    </span>
  );
}

/** Origem e destino lado a lado, com seta; "Todos os parceiros" quando a origem é aberta. */
export function LogoPar({ p, tamanho = 'padrao' }: { p: Pick<ParPublico, 'origem' | 'destino'>; tamanho?: 'padrao' | 'grande' }) {
  const o = p.origem?.nome ?? 'Todos os parceiros';
  const d = p.destino?.nome ?? '?';
  return (
    <span className={`mkp-logopar${tamanho === 'grande' ? ' is-grande' : ''}`} aria-hidden="true">
      {p.origem && p.origem.nome.toLowerCase() !== 'todos os parceiros'
        ? <SeloLogo nome={o} src={logoDe(p.origem.id) ?? logoDe(p.origem.nome)} tamanho={tamanho} className="mkp-logopar__o" />
        : <span className="lnk-logo is-monograma mkp-logopar__o"><Icone nome="handshake" tamanho={tamanho === 'grande' ? 28 : 20} /></span>}
      <SeloLogo nome={d} src={logoDe(p.destino?.id) ?? logoDe(p.destino?.nome)} tamanho={tamanho} className="mkp-logopar__d" />
    </span>
  );
}

export function NomePar({ p }: { p: Pick<ParPublico, 'origem' | 'destino'> }) {
  return (
    <>
      <span>{p.origem?.nome ?? 'Todos os parceiros'}</span>
      <Icone nome="arrow-right" tamanho={14} />
      <span className="lnk-sr"> para </span>
      <span>{p.destino?.nome ?? '?'}</span>
    </>
  );
}

/** Régua compacta: menor, média e maior bônus do par em 12 meses, com o de agora em destaque. */
export function ReguaMini({ min, media, max, atual, rotulo = true }: { min: number | null; media: number | null; max: number | null; atual: number | null; rotulo?: boolean }) {
  if (min === null || media === null || max === null || max <= min) return null;
  const pos = (x: number) => `${Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100))}%`;
  const texto = `Em 12 meses: de ${num(min)}% a ${num(max)}%, média ${num(media)}%${atual !== null ? `; agora ${num(atual)}%` : ''}.`;
  return (
    <figure className="mkp-regua" role="img" aria-label={texto}>
      <div className="mkp-regua__trilho" aria-hidden="true">
        <span className="mkp-regua__media" style={{ left: pos(media) }} />
        {atual !== null ? <span className="mkp-regua__agora" style={{ left: pos(atual) }} /> : null}
      </div>
      {rotulo ? (
        <div className="mkp-regua__rot" aria-hidden="true">
          <span>{num(min)}%</span><span className="mkp-regua__rot-media" style={{ left: `clamp(25%, ${pos(media)}, 75%)` }}>média {num(media)}%</span><span>{num(max)}%</span>
        </div>
      ) : null}
    </figure>
  );
}

const CHANCE = { baixa: 1, media: 2, alta: 3 } as const;
const CHANCE_TXT = { baixa: 'baixa', media: 'média', alta: 'alta' } as const;
/** Chance de novo bônus em 30 dias: três degraus com texto (é faixa, nunca número). */
export function Chance({ c, selo = true }: { c: ParPublico['proximoBonus30d']; selo?: boolean }) {
  if (!c) return null;
  const n = CHANCE[c];
  return (
    <span className="mkp-chance">
      <span className="mkp-chance__deg" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'is-on' : undefined} />)}</span>
      <span>Chance {CHANCE_TXT[c]} em 30 dias</span>
      {selo ? <Selo tipo="estimativa" dica={false} /> : null}
    </span>
  );
}

/** Cartão de par: logos e veredito no topo, o número que responde, a régua de 12 meses e o rodapé com o ritmo do par. */
export function CartaoParLn({ p, href, compacto }: { p: ParPublico; href: string; compacto?: boolean }) {
  const noAr = p.vigente;
  const bonus = noAr ? (noAr.bonus !== null ? pct(noAr.bonus) : 'no ar') : null;
  const ritmo: string[] = [`${p.campanhas12m} ${p.campanhas12m === 1 ? 'campanha' : 'campanhas'} em 12 meses`];
  if (p.mediaBonus12m !== null && compacto) ritmo.push(`média ${pct(p.mediaBonus12m)}`);
  if (!noAr && ritmoVale(p)) ritmo.push(`volta a cada ~${p.intervaloDias} ${p.intervaloDias === 1 ? 'dia' : 'dias'}`);
  return (
    <li className={`mkp-cartao is-${tomDe(p.veredito.estado)}${noAr ? ' is-noar' : ''}`}>
      <div className="mkp-cartao__topo">
        <LogoPar p={p} />
        <SeloVeredito v={p.veredito} />
      </div>
      <a href={href} className="mkp-cartao__link">
        <span className="mkp-cartao__de">{p.origem?.nome ?? 'Todos os parceiros'}</span>
        <span className="mkp-cartao__para"><Icone nome="arrow-right" tamanho={14} /><span className="lnk-sr"> para </span>{p.destino?.nome ?? '?'}</span>
      </a>
      <div className="mkp-cartao__num">
        {bonus ? <>{noAr!.bonus !== null ? <small>até</small> : null}<strong>{bonus}</strong><small>{noAr!.bonus !== null ? 'de bônus' : 'sem percentual lido'}{p.vigenteAte ? <><br />até {diaMes(p.vigenteAte)}</> : null}</small></> : p.ultima ? (
          <span className="mkp-ultimo"><small>Último bônus</small><strong>{pct(p.ultima.bonus)}</strong><small>em {dataCurta(p.ultima.vistaEm)}</small></span>
        ) : <span className="mkp-cartao__sem">Sem registro</span>}
      </div>
      {!compacto ? <ReguaMini min={p.minimoBonus12m} media={p.mediaBonus12m} max={p.maiorBonus12m} atual={noAr?.bonus ?? null} /> : null}
      <footer className="mkp-cartao__pe">
        <span>{ritmo.join(' · ')}</span>
        {!noAr ? <Chance c={p.proximoBonus30d} /> : null}
      </footer>
      <span className="mkp-cartao__seta" aria-hidden="true"><Icone nome="arrow-up-right" tamanho={16} /></span>
    </li>
  );
}

/**
 * Uma linha por par, nas mesmas quatro colunas em todos os grupos: logos, par e situação, gráfico e o número que responde
 * (o bônus de agora ou, sem campanha, o último).
 */
export function LinhaDoPar({ x, href, grafico, nivel = 3 }: { x: ParPublico; href: string; grafico?: ReactNode; nivel?: 3 | 4 }) {
  const H = `h${nivel}` as 'h3' | 'h4';
  const v = x.vigente;
  const fatos = [`${x.campanhas12m} ${x.campanhas12m === 1 ? 'campanha' : 'campanhas'} em 12 meses`, x.mediaBonus12m !== null ? `média ${pct(x.mediaBonus12m)}` : null].filter(Boolean).join(' · ');
  return (
    <li className={`sec-par${grafico ? '' : ' sem-grafico'}`}>
      <LogoPar p={x} />
      <div className="sec-par__corpo">
        <H className="sec-par__nome"><a href={href}><NomePar p={x} /></a></H>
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

/** Mini gráfico de linha (semanas). Pontos sem dado ficam de fora; o texto alternativo lista os valores. */
export function Sparkline({ valores, rotulo, largura = 120, altura = 36 }: { valores: Array<number | null>; rotulo: string; largura?: number; altura?: number }) {
  const pts = valores.map((v, i) => (v === null ? null : { i, v })).filter((x): x is { i: number; v: number } => x !== null);
  if (pts.length < 2) return <span className="mkp-ajuda">Poucas semanas</span>;
  const min = Math.min(...pts.map((p) => p.v));
  const max = Math.max(...pts.map((p) => p.v));
  const x = (i: number) => 4 + (i / Math.max(1, valores.length - 1)) * (largura - 8);
  const y = (v: number) => (max === min ? altura / 2 : 4 + (1 - (v - min) / (max - min)) * (altura - 8));
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const ult = pts[pts.length - 1]!;
  return (
    <svg className="mkp-spark" width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={rotulo}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(ult.i)} cy={y(ult.v)} r="3.5" className="mkp-spark__ult" />
    </svg>
  );
}

/** Barra de faixa (mínimo a máximo) com a mediana marcada, numa escala comum a todas as linhas. */
export function BarraFaixa({ min, max, mediana, escalaMin, escalaMax, rotulo }: { min: number; max: number; mediana: number; escalaMin: number; escalaMax: number; rotulo: string }) {
  const p = (v: number) => `${((v - escalaMin) / Math.max(0.01, escalaMax - escalaMin)) * 100}%`;
  return (
    <span className="mkp-faixa-barra" role="img" aria-label={rotulo}>
      <span className="mkp-faixa-barra__faixa" style={{ left: p(min), width: `calc(${p(max)} - ${p(min)})` }} />
      <span className="mkp-faixa-barra__med" style={{ left: p(mediana) }} />
    </span>
  );
}

export function Secao({ titulo, sub, children, acao, id, selo }: { titulo: string; sub?: ReactNode; children: ReactNode; acao?: ReactNode; id: string; selo?: ReactNode }) {
  return (
    <section className="mkp-secao" aria-labelledby={id}>
      <header className="mkp-secao__cab">
        <div>
          {selo ? (
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}><h2 id={id}>{titulo}</h2>{selo}</div>
          ) : <h2 id={id}>{titulo}</h2>}
          {sub ? <p className="mkp-ajuda">{sub}</p> : null}
        </div>
        {acao}
      </header>
      {children}
    </section>
  );
}

/** Programas que aparecem nos pares, com quantos pares cada um tem e quantos estão no ar. */
export function programasDosPares(pares: readonly ParPublico[]) {
  const m = new Map<string, { id: string; nome: string; pares: number; noAr: number }>();
  for (const p of pares) for (const x of [p.origem, p.destino]) {
    if (!x) continue;
    const e = m.get(x.id) ?? { id: x.id, nome: x.nome, pares: 0, noAr: 0 };
    e.pares++;
    if (p.vigente) e.noAr++;
    m.set(x.id, e);
  }
  return [...m.values()].sort((a, b) => b.noAr - a.noAr || b.pares - a.pares || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export const brl = (v: number | null): string => (v === null ? '—' : `R$ ${v.toFixed(2).replace('.', ',')}`);

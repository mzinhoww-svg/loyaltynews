// LN 2027, Fase 2: peças de /campanhas (design-system §3.8 e §3.9). Usadas na lista, na página da campanha, na página do
// programa e na home. Só leem dados prontos para o público: a previsão chega sem o número da chance, só a faixa.
// Leitura (pedido do dono, 17/12/2026): card com logos oficiais (as mesmas do Market Data e do cadastro), hierarquia programa > título >
// período e situação, e o bônus em destaque à direita. Estilos próprios em ../campanhas-ln.css (classes lnc-*), só com tokens LN.
import { Icone, Medidor, Selo, SeloLogo, StatusCampanha } from '@ln/ui';
import { diaSP, textoAtraso, textoBase, textoJanela } from '@ln/intelligence';
import type { CampanhaPublica, PrevisaoPublica } from '@/lib/ln/campanhas';
import { logoDe } from '../../indicadores/_proposta/logos';
import { VistaEvento } from '../../_components/VistaEvento';
import '../campanhas-ln.css';

const DIA_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' });
/** "16 dez" no fuso de São Paulo. */
export const diaMes = (iso: string) => DIA_MES.format(new Date(iso)).replace(/\./g, '').replace(/ de /g, ' ');

/** "até 80%" (o bônus é sempre o teto anunciado). */
export const textoBonus = (c: Pick<CampanhaPublica, 'bonus'>) => (c.bonus !== null ? `até ${c.bonus}%` : null);

/** Prazo em palavras: "termina em 2 dias", "começa amanhã", "encerrada em 3 nov". */
export function textoPrazo(c: Pick<CampanhaPublica, 'status' | 'prazoDias' | 'fim' | 'inicio'>): string {
  const em = (n: number, hoje: string, amanha: string, mais: string) => (n <= 0 ? hoje : n === 1 ? amanha : `${mais} ${n} dias`);
  if (c.status === 'ativa') return c.prazoDias === null ? 'sem data de fim informada' : em(c.prazoDias, 'termina hoje', 'termina amanhã', 'termina em');
  if (c.status === 'proxima') return em(c.prazoDias ?? 0, 'começa hoje', 'começa amanhã', 'começa em');
  return c.fim ? `encerrada em ${diaMes(c.fim)}` : 'encerrada';
}

/** Período "16 dez a 18 dez" (ou "a partir de 16 dez" sem fim). */
export const textoPeriodo = (c: Pick<CampanhaPublica, 'inicio' | 'fim'>) =>
  !c.fim ? `a partir de ${diaMes(c.inicio)}` : diaMes(c.inicio) === diaMes(c.fim) ? diaMes(c.inicio) : `${diaMes(c.inicio)} a ${diaMes(c.fim)}`;

export const statusVisual = (s: CampanhaPublica['status']) => (s === 'proxima' ? 'prevista' : s);

/** Programas da campanha sem repetir (acúmulo e clube têm origem igual ao destino). */
export function programasDa(c: Pick<CampanhaPublica, 'origem' | 'destino'>): { id: string; nome: string }[] {
  const lista = [c.origem, c.destino].filter((p): p is NonNullable<typeof p> => Boolean(p));
  return lista.filter((p, i) => lista.findIndex((q) => q.id === p.id) === i);
}

/** Logo oficial do programa (public/brands); sem arquivo, o SeloLogo mostra as iniciais. */
export const logoDoPrograma = (p: { id: string; nome: string }) => logoDe(p.id) ?? logoDe(p.nome);

export function Logos({ c }: { c: CampanhaPublica }) {
  const progs = programasDa(c);
  if (!progs.length) return <span className="lnc-card__marcas" aria-hidden="true" />;
  return (
    <span className={`lnc-card__marcas${progs.length > 1 ? ' is-par' : ''}`} aria-hidden="true">
      {progs.map((p) => <SeloLogo key={p.id} nome={p.nome} src={logoDoPrograma(p)} className="lnc-logo" />)}
    </span>
  );
}

/** Janela comum da linha do tempo: 30 dias, com hoje no primeiro terço. Todas as linhas usam a mesma, então dá para comparar no olho. */
export interface Eixo { de: number; ate: number; hoje: number }
const DIA_MS = 86_400_000;
export function eixoDe(hoje: string): Eixo {
  const h = Date.parse(`${hoje}T12:00:00-03:00`);
  return { de: h - 10 * DIA_MS, ate: h + 20 * DIA_MS, hoje: h };
}
const posicao = (t: number, e: Eixo) => Math.max(0, Math.min(100, (100 * (t - e.de)) / (e.ate - e.de)));

/** Barra da campanha na janela comum. Sem fim informado, a barra se apaga à direita em vez de afirmar uma data. Só desenho: as datas estão no texto. */
export function Tempo({ c, eixo }: { c: Pick<CampanhaPublica, 'inicio' | 'fim'>; eixo: Eixo }) {
  // dias inteiros: começa no início do primeiro dia e vai até o fim do último, seja qual for a hora registrada
  const ini = Date.parse(`${diaSP(new Date(c.inicio))}T00:00:00-03:00`);
  const fim = c.fim ? Date.parse(`${diaSP(new Date(c.fim))}T24:00:00-03:00`) : null;
  const a = posicao(ini, eixo);
  const b = fim ? posicao(fim, eixo) : 100;
  return (
    <span className="lnc-tempo" aria-hidden="true">
      <span className={`lnc-tempo__barra${c.fim ? '' : ' is-aberta'}${ini < eixo.de ? ' vem-antes' : ''}${fim && fim > eixo.ate ? ' vai-depois' : ''}`} style={{ left: `${a}%`, width: `${Math.max(2, b - a)}%` }} />
      <span className="lnc-tempo__hoje" style={{ left: `${posicao(eixo.hoje, eixo)}%` }} />
    </span>
  );
}

/**
 * Card de campanha: logos, programas e tipo, título com link (card inteiro clicável), período com situação e prazo, e o bônus em
 * destaque. `compacto` (home, página do programa e histórico da campanha) tira o tipo.
 * `historico`: a encerrada sem data de fim leva o estado em texto junto do período. Sem ele, "a partir de 16 dez" parecia vigente.
 */
export function ItemCampanha({ c, compacto, historico, eixo }: { c: CampanhaPublica; compacto?: boolean; historico?: boolean; eixo?: Eixo }) {
  const progs = programasDa(c);
  const encerradaSemFim = Boolean(historico) && c.status === 'encerrada' && !c.fim;
  return (
    <article className={`lnc-card is-${statusVisual(c.status)}${eixo ? ' tem-tempo' : ''}`}>
      <Logos c={c} />
      <div className="lnc-card__corpo">
        <p className="lnc-card__programas">
          {progs.length ? <span>{progs.map((p) => p.nome).join(' → ')}</span> : null}
          {compacto ? null : <span className="lnc-card__tipo">{c.tipoRotulo}</span>}
        </p>
        <h3 className="lnc-card__titulo"><a href={`/campanhas/${c.slug}`}>{c.titulo}</a></h3>
        <div className="lnc-card__info">
          {encerradaSemFim ? null : <StatusCampanha status={statusVisual(c.status)} />}
          <span className="lnc-card__periodo"><Icone nome="calendar-days" tamanho={14} />{textoPeriodo(c)}</span>
          {encerradaSemFim ? <span className="lnc-card__prazo">Encerrada, sem data de fim informada</span> : c.status === 'encerrada' ? null : <span className="lnc-card__prazo">{textoPrazo(c)}</span>}
          {c.patrocinador ? <Selo tipo="patrocinado" /> : null}
        </div>
      </div>
      {eixo ? <Tempo c={c} eixo={eixo} /> : null}
      {c.bonus !== null ? (
        <p className="lnc-card__bonus">
          <span className="lnk-sr">Bônus de até {c.bonus}%</span>
          <span className="lnc-card__bonus-ate" aria-hidden="true">até</span>
          <span className="lnc-card__bonus-num num" aria-hidden="true">{c.bonus}%</span>
          <span className="lnc-card__bonus-rot" aria-hidden="true">de bônus</span>
        </p>
      ) : null}
    </article>
  );
}

/** `hoje` (AAAA-MM-DD) liga a linha do tempo no computador. `mista`: a lista junta campanhas ativas, previstas e encerradas, então o estado de cada uma precisa aparecer (classe `is-mista`). */
export function ListaCampanhas({ campanhas, compacto, mista, historico, hoje }: { campanhas: CampanhaPublica[]; compacto?: boolean; mista?: boolean; historico?: boolean; hoje?: string }) {
  const eixo = hoje ? eixoDe(hoje) : undefined;
  const lista = (
    <ul className={`lnk-lista-camp lnc-lista${mista ? ' is-mista' : ''}`}>
      {campanhas.map((c) => <li key={c.slug}><ItemCampanha c={c} compacto={compacto} historico={historico} eixo={eixo} /></li>)}
    </ul>
  );
  if (!eixo) return lista;
  return (
    <>
      <div className="lnc-eixo" aria-hidden="true">
        <span className="lnc-eixo__escala">
          {[eixo.de, eixo.hoje, eixo.hoje + 10 * DIA_MS, eixo.ate].map((t) => <span key={t} className={t === eixo.hoje ? 'is-hoje' : undefined} style={{ left: `${posicao(t, eixo)}%` }}>{t === eixo.hoje ? 'hoje' : diaMes(new Date(t).toISOString())}</span>)}
        </span>
      </div>
      {lista}
    </>
  );
}

/** Histórico longo: as `visiveis` mais recentes e o resto num bloco que abre no lugar (sem JavaScript, com a busca do navegador). */
export function HistoricoCampanhas({ campanhas, visiveis = 6 }: { campanhas: CampanhaPublica[]; visiveis?: number }) {
  const resto = campanhas.slice(visiveis);
  return (
    <>
      <ListaCampanhas campanhas={campanhas.slice(0, visiveis)} compacto historico />
      {resto.length ? (
        <details className="lnc-mais">
          <summary>{resto.length === 1 ? 'Ver mais 1 campanha' : `Ver mais ${resto.length} campanhas`}</summary>
          <ListaCampanhas campanhas={resto} compacto historico />
        </details>
      ) : null}
    </>
  );
}

const ROTULO_FAIXA = { baixa: 'baixa', media: 'média', alta: 'alta' } as const;

/**
 * Medidor de previsão (design-system §3.9). Só aparece com 3 ou mais ocorrências (`existe`), sempre com o selo "Estimativa" e a base
 * do cálculo. `compacto` (página do programa) mostra a janela e o selo, sem o medidor.
 */
export function PrevisaoCampanha({ p, titulo, compacto, chave }: { p: PrevisaoPublica; titulo?: string; compacto?: boolean; chave?: string }) {
  if (!p.existe || !p.janela) return null;
  const janela = textoJanela(p.janela);
  return (
    <VistaEvento evento="previsao_vista" props={{ chave: chave ?? titulo ?? null, n_ocorrencias: p.n }} className="lnk-previsao">
      {titulo ? <p className="lnk-previsao__linha" style={{ fontWeight: 600 }}>{titulo}</p> : null}
      <p className="lnk-previsao__linha">
        <span>{p.atrasada ? textoAtraso(p) : <>Próxima janela provável: <strong>{janela}</strong></>}</span>
        <Selo tipo="estimativa" />
      </p>
      {compacto ? null : (
        <Medidor
          valor={p.medidor ?? 0}
          rotulo="Dias desde a última campanha em relação ao intervalo típico"
          inicio={p.diasDesdeUltima !== null ? `${p.diasDesdeUltima} ${p.diasDesdeUltima === 1 ? 'dia' : 'dias'} desde a última` : undefined}
          fim={p.mediana !== null ? `intervalo típico: ${p.mediana} dias` : undefined}
        />
      )}
      {!compacto && p.faixa ? <p className="lnk-previsao__linha lnk-ajuda">Chance de começar nos próximos 30 dias: {ROTULO_FAIXA[p.faixa]}</p> : null}
      <p className="lnk-previsao__linha lnk-ajuda">{textoBase(p)}.</p>
    </VistaEvento>
  );
}

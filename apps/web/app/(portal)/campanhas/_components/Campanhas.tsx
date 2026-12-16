// LN 2027, Fase 2: peças de /campanhas (design-system §3.8 e §3.9). Usadas na lista, na página da campanha, na página do
// programa e na home. Só leem dados prontos para o público: a previsão chega sem o número da chance, só a faixa.
import { ItemCalendario, Medidor, Selo, SeloLogo, StatusCampanha } from '@ln/ui';
import { diaSP, textoAtraso, textoBase, textoJanela } from '@ln/intelligence';
import type { CampanhaPublica, PrevisaoPublica } from '@/lib/ln/campanhas';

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
export const textoPeriodo = (c: Pick<CampanhaPublica, 'inicio' | 'fim'>) => (c.fim ? `${diaMes(c.inicio)} a ${diaMes(c.fim)}` : `a partir de ${diaMes(c.inicio)}`);

export const statusVisual = (s: CampanhaPublica['status']) => (s === 'proxima' ? 'prevista' : s);

function Logos({ c }: { c: CampanhaPublica }) {
  const nomes = [c.origem?.nome, c.destino?.nome].filter((n): n is string => Boolean(n));
  if (!nomes.length) return null;
  return (
    <span className="lnk-linha" style={{ gap: 4, flex: 'none' }} aria-hidden="true">
      {nomes.map((n, i) => <span key={n} className="lnk-linha" style={{ gap: 4 }}>{i ? <span style={{ color: 'var(--tinta-3)' }}>→</span> : null}<SeloLogo nome={n} /></span>)}
    </span>
  );
}

/** Item de campanha: data de início, logos, título, bônus, status, prazo e selo de patrocínio. `compacto` para home e programa. */
export function ItemCampanha({ c, compacto }: { c: CampanhaPublica; compacto?: boolean }) {
  const bonus = textoBonus(c);
  return (
    <ItemCalendario
      data={diaSP(c.inicio)}
      titulo={c.titulo}
      href={`/campanhas/${c.slug}`}
      logo={compacto ? null : <Logos c={c} />}
      meta={<>
        <StatusCampanha status={statusVisual(c.status)} />
        <span>{textoPrazo(c)}</span>
        {bonus ? <span className="num" style={{ fontWeight: 600, color: 'var(--tinta-1)' }}>{bonus}</span> : null}
        {compacto ? null : <span>{c.tipoRotulo}</span>}
        {c.patrocinador ? <Selo tipo="patrocinado" /> : null}
      </>}
    />
  );
}

export function ListaCampanhas({ campanhas, compacto }: { campanhas: CampanhaPublica[]; compacto?: boolean }) {
  return (
    <ul className="lnk-lista-camp">
      {campanhas.map((c) => <li key={c.slug}><ItemCampanha c={c} compacto={compacto} /></li>)}
    </ul>
  );
}

const ROTULO_FAIXA = { baixa: 'baixa', media: 'média', alta: 'alta' } as const;

/**
 * Medidor de previsão (design-system §3.9). Só aparece com 3 ou mais ocorrências (`existe`), sempre com o selo "Estimativa" e a base
 * do cálculo. `compacto` (página do programa) mostra a janela e o selo, sem o medidor.
 */
export function PrevisaoCampanha({ p, titulo, compacto }: { p: PrevisaoPublica; titulo?: string; compacto?: boolean }) {
  if (!p.existe || !p.janela) return null;
  const janela = textoJanela(p.janela);
  return (
    <div className="lnk-previsao">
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
    </div>
  );
}

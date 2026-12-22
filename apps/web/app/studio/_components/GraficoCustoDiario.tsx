// Gasto por dia do mês: uma série (barras finas, ponta arredondada na base, 2 px de vão), sem legenda (o título nomeia a série),
// dica ao passar o mouse em cada barra (área de toque maior que a barra) e tabela equivalente para leitor de tela.
import { microToUsd } from '@ln/modelops';
import { QuadroRolavel } from './QuadroRolavel';

const usd = (micro: number) => `US$ ${microToUsd(micro).toFixed(2).replace(".", ",")}`;

export function GraficoCustoDiario({ dias }: { dias: Array<{ data: string; micro: number }> }) {
  const W = 640; const H = 180; const base = H - 24; const topo = 12;
  const max = Math.max(1, ...dias.map((d) => d.micro));
  const passo = W / Math.max(dias.length, 1);
  const larg = Math.max(2, Math.min(18, passo - 2));
  const y = (m: number) => base - ((base - topo) * m) / max;
  return (
    <figure className="st-card" aria-label="Gasto por dia no mês" style={{ marginInline: 0, marginBottom: 0 }}>
      <figcaption className="st-hint">Gasto por dia (US$, horário de São Paulo). Maior dia: {usd(max)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Gasto diário de ${dias[0]?.data ?? ''} a ${dias.at(-1)?.data ?? ''}`}>
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--st-line)" strokeWidth={1} />
        {dias.map((d, i) => {
          const x = i * passo + (passo - larg) / 2;
          const h = Math.max(d.micro > 0 ? 2 : 0, base - y(d.micro));
          return (
            <g key={d.data}>
              <title>{`${d.data.slice(8)}/${d.data.slice(5, 7)}: ${usd(d.micro)}`}</title>
              <rect x={i * passo} y={topo} width={passo} height={base - topo + 20} fill="transparent" />
              {h > 0 && <rect x={x} y={base - h} width={larg} height={h} rx={Math.min(4, larg / 2)} fill="var(--st-accent)" />}
              {(i === 0 || (i + 1) % 5 === 0 || i === dias.length - 1) && (
                <text x={i * passo + passo / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--st-muted)">{Number(d.data.slice(8))}</text>
              )}
            </g>
          );
        })}
      </svg>
      <details>
        <summary className="st-hint">Ver tabela</summary>
        <QuadroRolavel rotulo="Gasto por dia">
          <table className="st-table">
            <thead><tr><th scope="col">Dia</th><th scope="col">Gasto</th></tr></thead>
            <tbody>{dias.map((d) => <tr key={d.data}><th scope="row">{d.data}</th><td>{usd(d.micro)}</td></tr>)}</tbody>
          </table>
        </QuadroRolavel>
      </details>
    </figure>
  );
}

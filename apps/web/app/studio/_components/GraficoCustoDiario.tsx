// Gasto por dia do mês: uma série de barras, sem legenda (o título nomeia a série), altura fixa e largura do quadro,
// dica ao passar o mouse em cada barra (área maior que a barra) e tabela equivalente para leitor de tela.
import { microToUsd } from '@ln/modelops';
import { QuadroRolavel } from './QuadroRolavel';

const usd = (micro: number) => `US$ ${microToUsd(micro).toFixed(2).replace(".", ",")}`;

export function GraficoCustoDiario({ dias }: { dias: Array<{ data: string; micro: number }> }) {
  // sem gasto nenhum, uma linha de texto diz tudo: gráfico vazio só ocupa espaço
  if (dias.every((d) => d.micro === 0)) return <p className="st-hint" data-sem-gasto>Gasto por dia: nenhum gasto registrado neste mês.</p>;
  const W = 1000; const H = 160;
  const max = Math.max(1, ...dias.map((d) => d.micro));
  const passo = W / dias.length;
  return (
    <figure className="st-card st-grafico" aria-label="Gasto por dia no mês">
      <figcaption className="st-hint">Gasto por dia (US$, horário de São Paulo). Maior dia: {usd(max)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Gasto diário de ${dias[0]?.data ?? ''} a ${dias.at(-1)?.data ?? ''}`}>
        {dias.map((d, i) => {
          const h = d.micro > 0 ? Math.max(2, (H * d.micro) / max) : 0;
          return (
            <g key={d.data}>
              <title>{`${d.data.slice(8)}/${d.data.slice(5, 7)}: ${usd(d.micro)}`}</title>
              <rect x={i * passo} y={0} width={passo} height={H} fill="transparent" />
              {h > 0 && <rect x={i * passo + passo * 0.15} y={H - h} width={passo * 0.7} height={h} fill="var(--st-accent)" />}
            </g>
          );
        })}
      </svg>
      <div className="st-grafico__dias" aria-hidden="true">
        {dias.map((d, i) => (
          <span key={d.data}>{i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</span>
        ))}
      </div>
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

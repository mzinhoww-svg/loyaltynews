// Gráficos e tabelas dos estudos: CSS e HTML, número sempre escrito, sem depender de passar o mouse.
import { tabelaDe, valorTxt, type TabelaEstudo } from '@/conteudo/dados';
import { Colunas } from '../secao/Secao';

function Tabela({ t }: { t: TabelaEstudo }) {
  // a primeira coluna repetida (o mesmo programa em vários anos) aparece uma vez por grupo
  const agrupa = t.linhas.some((l, i) => i > 0 && l[0] === t.linhas[i - 1]![0]);
  return (
    <div className="ct-rola" tabIndex={0} role="region" aria-label={t.titulo}>
      <table>
        <thead><tr>{t.colunas.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>
          {t.linhas.map((l, i) => {
            const repete = agrupa && i > 0 && l[0] === t.linhas[i - 1]![0];
            return (
              <tr key={i} className={agrupa && !repete && i > 0 ? 'is-grupo' : undefined}>
                {l.map((v, k) => (k === 0
                  ? <th key={k} scope="row">{repete ? <span className="lnk-sr">{v}</span> : v}</th>
                  : <td key={k} className={v === null ? 'is-nada' : typeof v === 'number' ? 'is-num' : undefined}>{valorTxt(t, v, k)}</td>))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Barras({ t }: { t: TabelaEstudo }) {
  const max = Math.max(1, ...t.linhas.map((l) => Number(l[1] ?? 0)));
  return (
    <ol className="ct-barras">
      {t.linhas.map((l) => (
        <li key={String(l[0])}>
          <span className="ct-barras__rot">{l[0]}</span>
          <span className="ct-barras__trilho" aria-hidden="true"><span style={{ width: `${(100 * Number(l[1] ?? 0)) / max}%` }} /></span>
          <span className="ct-barras__val">{valorTxt(t, l[1] ?? null, 1)}</span>
          {l.length > 2 ? <span className="ct-barras__apoio">{valorTxt(t, l[2] ?? null, 2)} {Number(l[2]) === 1 ? 'campanha' : 'campanhas'}</span> : null}
        </li>
      ))}
    </ol>
  );
}

function Paineis({ t }: { t: TabelaEstudo }) {
  const grupos = [...new Set(t.linhas.map((l) => String(l[0])))];
  const max = Math.max(...t.linhas.map((l) => Number(l[2] ?? 0)));
  return (
    <div className="ct-paineis">
      {grupos.map((g) => (
        <div key={g}>
          <h4>{g}</h4>
          <Colunas rotulo={`${t.titulo}: ${g}`} unidade={[t.unidade ?? '', t.unidade ?? '']} maximo={max} itens={t.linhas.filter((l) => l[0] === g).map((l, i, todas) => ({ id: String(l[1]), rotulo: String(l[1]), nome: String(l[1]), valor: Number(l[2] ?? 0), ativa: i === todas.length - 1 }))} />
        </div>
      ))}
    </div>
  );
}

export function Figura({ id }: { id: string }) {
  const t = tabelaDe(id);
  if (!t) return null;
  return (
    <figure className="ct-fig" id={`dado-${id}`}>
      <figcaption>{t.titulo}{t.unidade && t.forma !== 'tabela' ? <small>em {t.unidade}</small> : null}</figcaption>
      {t.forma === 'tabela' ? <Tabela t={t} /> : t.forma === 'barras' ? <Barras t={t} /> : <Paineis t={t} />}
      {t.nota ? <p className="ct-fig__nota">{t.nota}</p> : null}
    </figure>
  );
}

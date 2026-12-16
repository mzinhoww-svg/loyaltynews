import type { ReactNode } from "react";
import { cx } from "../../utils";
import { Icone } from "./Icone";

/** Medidor de vidro: só para a previsão (com o selo "Estimativa" ao lado, responsabilidade de quem usa). valor de 0 a 1. */
export function Medidor({ valor, rotulo, inicio, fim }: { valor: number; rotulo: string; inicio?: ReactNode; fim?: ReactNode }) {
  const v = Math.max(0, Math.min(1, valor));
  return (
    <div className="lnk-medidor">
      <div className="lnk-medidor__trilho" role="meter" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
        <span className="lnk-medidor__barra" style={{ ["--lnk-valor" as string]: `${Math.round(v * 100)}%` }} />
      </div>
      {inicio || fim ? (
        <div className="lnk-medidor__legenda"><span>{inicio}</span><span>{fim}</span></div>
      ) : null}
    </div>
  );
}

/** Paginação por links (funciona sem JavaScript). */
export function Paginacao({ atual, total, hrefDe }: { atual: number; total: number; hrefDe: Readonly<Record<number, string>> | ((p: number) => string) }) {
  if (total <= 1) return null;
  const href = (p: number) => (typeof hrefDe === "function" ? hrefDe(p) : hrefDe[p]!);
  const paginas = Array.from({ length: total }, (_, i) => i + 1).filter((p) => p === 1 || p === total || Math.abs(p - atual) <= 1);
  const itens: Array<number | "..."> = [];
  paginas.forEach((p, i) => { if (i > 0 && p - paginas[i - 1]! > 1) itens.push("..."); itens.push(p); });
  return (
    <nav className="lnk-pag" aria-label="Paginação">
      {atual > 1 ? <a href={href(atual - 1)} aria-label="Página anterior"><Icone nome="chevron-left" tamanho={16} /></a> : null}
      {itens.map((p, i) => (p === "..." ? <span key={`r${i}`} aria-hidden="true">…</span> : p === atual ? <span key={p} aria-current="page">{p}</span> : <a key={p} href={href(p)} aria-label={`Página ${p}`}>{p}</a>))}
      {atual < total ? <a href={href(atual + 1)} aria-label="Próxima página"><Icone nome="chevron-right" tamanho={16} /></a> : null}
    </nav>
  );
}

/** Data em bloco (dia grande, mês pequeno) para itens de calendário. */
export function BlocoData({ iso }: { iso: string }) {
  const [a, m, d] = iso.slice(0, 10).split("-");
  const mes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(m) - 1] ?? "";
  return (
    <time className="lnk-data" dateTime={iso.slice(0, 10)}>
      <span className="lnk-data__dia">{Number(d)}</span>
      <span className="lnk-data__mes">{mes}{a ? <span className="lnk-sr"> de {a}</span> : null}</span>
    </time>
  );
}

/** Item de calendário (campanha ou evento): data, título com link (cartão inteiro clicável) e linha de metadados. */
export function ItemCalendario({ data, titulo, href, meta, logo, className }: { data: string; titulo: string; href: string; meta?: ReactNode; logo?: ReactNode; className?: string }) {
  return (
    <article className={cx("lnk-item", className)}>
      <BlocoData iso={data} />
      <div className="lnk-item__corpo">
        <div className="lnk-linha">{logo}<h3 className="lnk-item__titulo"><a href={href}>{titulo}</a></h3></div>
        {meta ? <div className="lnk-item__meta">{meta}</div> : null}
      </div>
    </article>
  );
}

/** Título de tela grande e leve + subtítulo, no formato do estilo. */
export function TituloTela({ titulo, subtitulo, acao }: { titulo: string; subtitulo?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="lnk-linha" style={{ justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
      <div>
        <h1 className="lnk-titulo-tela">{titulo}</h1>
        {subtitulo ? <p className="lnk-subtitulo">{subtitulo}</p> : null}
      </div>
      {acao}
    </div>
  );
}

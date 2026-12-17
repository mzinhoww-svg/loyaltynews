import type { ReactNode } from "react";
import { cx, type LinkAs } from "../../utils";
import { Icone, type NomeIconeLn } from "./Icone";

/**
 * Indicador (KPI): ícone em círculo, rótulo, número grande e contexto pequeno ao lado ("12 programas" + "mudaram neste mês").
 * Estados: carregando (skeleton do número), sem dado ("—" + "Ainda sem dados"). Com `href`, vira cartão bento com seta.
 */
export function Indicador({ rotulo, valor, contexto, icone, variacao, href, linkAs, carregando, className }: {
  rotulo: string;
  valor?: ReactNode | null;
  contexto?: ReactNode;
  icone?: NomeIconeLn;
  variacao?: { sentido: "sobe" | "desce"; texto: string };
  href?: string;
  linkAs?: LinkAs;
  carregando?: boolean;
  className?: string;
}) {
  const L = linkAs ?? "a";
  const semDado = !carregando && (valor === null || valor === undefined || valor === "");
  return (
    <div className={cx("lnk-kpi", href && "is-bento", className)} aria-busy={carregando || undefined}>
      <div className="lnk-kpi__topo">
        {icone ? <span className="lnk-circulo"><Icone nome={icone} tamanho={18} /></span> : null}
        {href ? <L href={href} className="lnk-kpi__link-texto">{rotulo}</L> : <span>{rotulo}</span>}
      </div>
      <p className="lnk-kpi__valor">
        {carregando ? (
          <span className="lnk-esq" style={{ width: 96, height: 40 }} aria-hidden="true" />
        ) : semDado ? (
          <>
            <span className="lnk-kpi__numero" aria-hidden="true">—</span>
            <span className="lnk-kpi__contexto">Ainda sem dados</span>
          </>
        ) : (
          <>
            <span className="lnk-kpi__numero">{valor}</span>
            {contexto ? <span className="lnk-kpi__contexto">{contexto}</span> : null}
          </>
        )}
        {carregando ? <span className="lnk-sr">Carregando {rotulo}</span> : null}
      </p>
      {variacao && !carregando && !semDado ? (
        <span className={`lnk-kpi__var is-${variacao.sentido}`}>
          <Icone nome={variacao.sentido === "sobe" ? "arrow-up-right" : "arrow-down-right"} tamanho={14} />
          {variacao.texto}
        </span>
      ) : null}
      {href ? <span className="lnk-kpi__seta" aria-hidden="true"><Icone nome="arrow-up-right" tamanho={16} /></span> : null}
    </div>
  );
}

/** Linha de indicadores. */
export function LinhaDeIndicadores({ children, rotulo }: { children: ReactNode; rotulo: string }) {
  return <section className="lnk-kpis" aria-label={rotulo}>{children}</section>;
}

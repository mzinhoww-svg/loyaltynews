import type { ReactNode } from "react";
import { cx } from "../../utils";
import { Icone, type NomeIconeLn } from "./Icone";

/** Painel branco com cabeçalho (ícone em círculo, título, subtítulo, ações à direita) e corpo. */
export function Painel({ titulo, subtitulo, icone, acoes, children, nivel = 2, justo, id, className }: {
  titulo: string;
  subtitulo?: ReactNode;
  icone?: NomeIconeLn;
  acoes?: ReactNode;
  children: ReactNode;
  nivel?: 2 | 3;
  /** Corpo sem respiro interno (tabelas que vão até a borda). */
  justo?: boolean;
  id?: string;
  className?: string;
}) {
  const H = `h${nivel}` as "h2" | "h3";
  const tid = id ? `${id}-titulo` : undefined;
  return (
    <section className={cx("lnk-painel", className)} aria-labelledby={tid} id={id}>
      <header className="lnk-painel__cab">
        {icone ? <span className="lnk-circulo"><Icone nome={icone} tamanho={18} /></span> : null}
        <div className="lnk-painel__titulos">
          <H className="lnk-painel__titulo" id={tid}>{titulo}</H>
          {subtitulo ? <p className="lnk-painel__sub">{subtitulo}</p> : null}
        </div>
        {acoes ? <div className="lnk-painel__acoes">{acoes}</div> : null}
      </header>
      <div className={cx("lnk-painel__corpo", justo && "is-justo")}>{children}</div>
    </section>
  );
}

/** Cartão bento (resumo com seta para abrir). */
export function CartaoBento({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("lnk-bento-card", className)}>{children}</div>;
}

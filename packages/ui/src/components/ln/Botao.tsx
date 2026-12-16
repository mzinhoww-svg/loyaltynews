import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx, type LinkAs } from "../../utils";
import { Icone, type NomeIconeLn } from "./Icone";

export type VarianteBotao = "acao" | "quieto" | "perigo";

interface Base {
  variante?: VarianteBotao;
  icone?: NomeIconeLn;
  /** Só ícone: o texto vira o nome acessível (aria-label). */
  soIcone?: boolean;
  carregando?: boolean;
  children: ReactNode;
  className?: string;
}

/** Botão no formato do estilo: pílula; uma ação principal (variante "acao") por tela. */
export function Botao({ variante = "quieto", icone, soIcone, carregando, children, className, disabled, type = "button", ...rest }: Base & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  const rotulo = soIcone && typeof children === "string" ? children : undefined;
  return (
    <button
      type={type}
      className={cx("lnk-btn", `lnk-btn--${variante}`, soIcone && "lnk-btn--icone", className)}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      aria-label={rotulo}
      {...rest}
    >
      {carregando ? <Icone nome="loader-circle" tamanho={16} className="lnk-giro" /> : icone ? <Icone nome={icone} tamanho={16} /> : null}
      {soIcone ? null : children}
      {carregando ? <span className="lnk-sr">Carregando</span> : null}
    </button>
  );
}

/** Link com cara de botão (navegação). */
export function BotaoLink({ href, variante = "quieto", icone, children, className, linkAs }: { href: string; variante?: VarianteBotao; icone?: NomeIconeLn; children: ReactNode; className?: string; linkAs?: LinkAs }) {
  const L = linkAs ?? "a";
  return (
    <L href={href} className={cx("lnk-btn", `lnk-btn--${variante}`, className)}>
      {icone ? <Icone nome={icone} tamanho={16} /> : null}
      {children}
    </L>
  );
}

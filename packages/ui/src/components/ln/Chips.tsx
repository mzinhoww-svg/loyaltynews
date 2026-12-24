import type { ReactNode } from "react";
import { cx } from "../../utils";
import { linkFiltro } from "./link-filtro";

export interface OpcaoChip {
  valor: string;
  rotulo: ReactNode;
}

/**
 * Grupo de chips de filtro (seleção múltipla). Sem estado próprio: quem usa decide (link com ?filtro= no servidor ou estado no cliente).
 * Cada chip é um botão com aria-pressed; "Limpar filtros" aparece quando há algum ativo.
 */
export function GrupoDeChips({ legenda, opcoes, ativos, aoAlternar, aoLimpar, nome, className }: {
  legenda: string;
  opcoes: readonly OpcaoChip[];
  ativos: readonly string[];
  aoAlternar?: (valor: string) => void;
  aoLimpar?: () => void;
  /** Sem aoAlternar, os chips viram botões de formulário (name=valor) para filtrar pelo servidor. */
  nome?: string;
  className?: string;
}) {
  return (
    <fieldset className={cx("lnk-chips", className)}>
      <legend>{legenda}</legend>
      {opcoes.map((o) => {
        const on = ativos.includes(o.valor);
        return (
          <button
            key={o.valor}
            type={aoAlternar ? "button" : "submit"}
            className="lnk-chip"
            aria-pressed={on}
            {...(aoAlternar ? { onClick: () => aoAlternar(o.valor) } : { name: nome, value: o.valor })}
          >
            {o.rotulo}
          </button>
        );
      })}
      {ativos.length > 0 && aoLimpar ? (
        <button type="button" className="lnk-chip-limpar" onClick={aoLimpar}>
          Limpar filtros
        </button>
      ) : null}
    </fieldset>
  );
}

/** Chip de link (filtro por URL, funciona sem JavaScript). */
export function ChipLink({ href, ativo, children }: { href: string; ativo?: boolean; children: ReactNode }) {
  return (
    <a {...linkFiltro(href)} className={cx("lnk-chip", ativo && "is-ativo")} aria-current={ativo ? "true" : undefined}>
      {children}
    </a>
  );
}

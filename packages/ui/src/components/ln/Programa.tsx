import type { ReactNode } from "react";
import { Icone } from "./Icone";
import { SeloLogo } from "./SeloLogo";

/**
 * Card de programa (bento): selo de logo, nome, tipo, 2 a 3 fatos curtos, campanhas ativas, seta e caixa "Comparar".
 * A caixa é um checkbox de formulário (name="comparar", value=slug): funciona sem JavaScript; com 4 marcados, os demais ficam desabilitados.
 */
export function CartaoPrograma({ slug, nome, tipo, logo, fatos = [], campanhasAtivas, href, comparando, compararDesabilitado, extra, colunas }: {
  slug: string;
  nome: string;
  tipo: string;
  logo?: string | null;
  fatos?: readonly string[];
  campanhasAtivas?: number;
  href: string;
  comparando?: boolean;
  compararDesabilitado?: boolean;
  extra?: ReactNode;
  /** Dados em colunas fixas (lista de /programas): valor null aparece como "Não informado". No lugar de `fatos`. */
  colunas?: ReadonlyArray<{ rotulo: string; valor: string | null; nota?: string }>;
}) {
  return (
    <article className={`lnk-bento-card lnk-prog${comparando ? " is-comparando" : ""}`}>
      <div className="lnk-linha" style={{ flexWrap: "nowrap", gap: 12 }}>
        <SeloLogo nome={nome} src={logo} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 className="lnk-prog__nome"><a href={href}>{nome}</a></h3>
          <p className="lnk-prog__tipo">{tipo}</p>
        </div>
        <span className="lnk-kpi__seta" aria-hidden="true" style={{ position: "static" }}><Icone nome="arrow-up-right" tamanho={16} /></span>
      </div>
      {fatos.length ? <ul className="lnk-prog__fatos">{fatos.slice(0, 3).map((f) => <li key={f}>{f}</li>)}</ul> : null}
      {colunas ? (
        <dl className="lnk-prog__cols">
          {colunas.map((c) => <div key={c.rotulo}><dt>{c.rotulo}</dt><dd className={c.valor === null ? "is-vazio" : undefined}>{c.valor ?? "Não informado"}{c.nota ? <small> {c.nota}</small> : null}</dd></div>)}
        </dl>
      ) : null}
      {campanhasAtivas ? <p className="lnk-prog__camp"><span className="lnk-status is-ativa">{campanhasAtivas} {campanhasAtivas === 1 ? "campanha ativa" : "campanhas ativas"}</span></p> : null}
      {extra}
      <label className="lnk-marca lnk-prog__comparar" title={compararDesabilitado && !comparando ? "Máximo de 4 programas" : undefined}>
        <input type="checkbox" name="comparar" value={slug} defaultChecked={comparando} disabled={compararDesabilitado && !comparando} />
        <span>Comparar{compararDesabilitado && !comparando ? <span className="lnk-sr"> (máximo de 4 programas)</span> : null}</span>
      </label>
    </article>
  );
}

export interface ColunaComparacao {
  id: string;
  nome: string;
  logo?: string | null;
  href?: string;
  /** Link que remove a coluna (sem JavaScript). */
  removerHref?: string;
}
export interface SecaoComparacao {
  titulo: string;
  linhas: ReadonlyArray<{ rotulo: string; valores: ReadonlyArray<ReactNode | null | undefined> }>;
}

/** Tabela comparativa com a primeira coluna fixa e sombra que avisa a rolagem. Célula sem dado: "Não informado". */
export function TabelaComparativa({ colunas, secoes, legenda, soDiferencas }: { colunas: readonly ColunaComparacao[]; secoes: readonly SecaoComparacao[]; legenda: string; soDiferencas?: boolean }) {
  const chave = (v: ReactNode) => (typeof v === "string" || typeof v === "number" ? String(v) : JSON.stringify(v ?? null));
  return (
    <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label={`${legenda} (role para o lado para ver todos)`}>
      <table className="lnk-tabela">
        <caption className="lnk-sr">{legenda}</caption>
        <thead>
          <tr>
            <th scope="col" className="is-fixa">Atributo</th>
            {colunas.map((c) => (
              <th key={c.id} scope="col" style={{ minWidth: 200 }}>
                <span className="lnk-linha" style={{ flexWrap: "nowrap" }}>
                  <SeloLogo nome={c.nome} src={c.logo} />
                  <span style={{ textTransform: "none", letterSpacing: 0, fontSize: "0.9375rem", color: "var(--tinta-1)" }}>{c.href ? <a href={c.href}>{c.nome}</a> : c.nome}</span>
                  {c.removerHref ? <a href={c.removerHref} className="lnk-btn lnk-btn--quieto lnk-btn--icone" aria-label={`Remover ${c.nome} da comparação`} style={{ minHeight: 36, width: 36 }}><Icone nome="x" tamanho={14} /></a> : null}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {secoes.map((s) => {
            const linhas = soDiferencas ? s.linhas.filter((l) => new Set(l.valores.map(chave)).size > 1) : s.linhas;
            if (linhas.length === 0) return null;
            return [
              <tr key={`s-${s.titulo}`} className="is-secao"><th scope="colgroup" colSpan={colunas.length + 1} className="is-fixa">{s.titulo}</th></tr>,
              ...linhas.map((l) => (
                <tr key={`${s.titulo}-${l.rotulo}`}>
                  <th scope="row" className="is-fixa">{l.rotulo}</th>
                  {colunas.map((c, i) => {
                    const v = l.valores[i];
                    return <td key={c.id} className={v === null || v === undefined || v === "" ? "is-vazio" : undefined}>{v === null || v === undefined || v === "" ? "Não informado" : v}</td>;
                  })}
                </tr>
              )),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

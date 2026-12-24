import { Icone } from "./Icone";
import { linkFiltro } from "./link-filtro";
import type { AbaSegmentada } from "./Segmentado";

/** Abas segmentadas por links (servidor, sem JavaScript): cada aba é uma URL; a ativa leva aria-current="page". */
export function SegmentadoLinks({ abas, ativa, rotulo, hrefs }: { abas: readonly AbaSegmentada[]; ativa: string; rotulo: string; hrefs: Readonly<Record<string, string>> }) {
  return (
    <nav className="lnk-seg" aria-label={rotulo}>
      {abas.map((a) => (
        <a key={a.id} {...linkFiltro(hrefs[a.id] ?? "")} className={a.id === ativa ? "lnk-seg__aba is-ativo" : "lnk-seg__aba"} aria-current={a.id === ativa ? "page" : undefined}>
          {a.icone ? <Icone nome={a.icone} tamanho={14} /> : null}
          {a.rotulo}
          {typeof a.contagem === "number" ? <span className="lnk-seg__n">({a.contagem})</span> : null}
        </a>
      ))}
    </nav>
  );
}

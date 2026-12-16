"use client";

import { useRef, type KeyboardEvent } from "react";
import { Icone, type NomeIconeLn } from "./Icone";

export interface AbaSegmentada {
  id: string;
  rotulo: string;
  icone?: NomeIconeLn;
  contagem?: number;
}

/**
 * Abas segmentadas em pílula (padrão WAI-ARIA de abas): setas esquerda/direita, Home e End movem a seleção.
 * Controlado: `ativa` e `aoMudar`. O painel fica com quem usa (role="tabpanel" e aria-labelledby={`aba-${id}`}).
 */
export function Segmentado({ abas, ativa, aoMudar, rotulo, prefixo = "aba" }: { abas: readonly AbaSegmentada[]; ativa: string; aoMudar: (id: string) => void; rotulo: string; prefixo?: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const mover = (e: KeyboardEvent, i: number) => {
    const n = abas.length;
    const alvo = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (alvo < 0) return;
    e.preventDefault();
    aoMudar(abas[alvo]!.id);
    refs.current[alvo]?.focus();
  };
  return (
    <div className="lnk-seg" role="tablist" aria-label={rotulo}>
      {abas.map((a, i) => {
        const on = a.id === ativa;
        return (
          <button
            key={a.id}
            ref={(el) => { refs.current[i] = el; }}
            id={`${prefixo}-${a.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`${prefixo}-painel-${a.id}`}
            tabIndex={on ? 0 : -1}
            className="lnk-seg__aba"
            onClick={() => aoMudar(a.id)}
            onKeyDown={(e) => mover(e, i)}
          >
            {a.icone ? <Icone nome={a.icone} tamanho={14} /> : null}
            {a.rotulo}
            {typeof a.contagem === "number" ? <span className="lnk-seg__n">({a.contagem})</span> : null}
          </button>
        );
      })}
    </div>
  );
}

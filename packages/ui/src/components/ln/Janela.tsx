"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icone } from "./Icone";

/**
 * Janela e gaveta sobre <dialog> nativo com showModal(): o navegador prende o foco, fecha no Esc, marca o resto como inerte e devolve
 * o foco a quem abriu. Controlado por `aberta`; `aoFechar` recebe Esc, clique no fundo e o botão Fechar.
 */
function Dialogo({ aberta, aoFechar, titulo, children, rodape, classe }: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode; rodape?: ReactNode; classe: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    }
    if (!aberta && d.open) {
      if (typeof d.close === "function") d.close();
      else d.removeAttribute("open");
    }
  }, [aberta]);
  return (
    <dialog
      ref={ref}
      className={classe}
      aria-labelledby={`${id}-t`}
      onCancel={(e) => { e.preventDefault(); aoFechar(); }}
      onClick={(e) => { if (e.target === ref.current) aoFechar(); }}
    >
      <div className="lnk-janela__cab">
        <h2 id={`${id}-t`}>{titulo}</h2>
        <button type="button" className="lnk-btn lnk-btn--quieto lnk-btn--icone" onClick={aoFechar} aria-label="Fechar">
          <Icone nome="x" tamanho={18} />
        </button>
      </div>
      <div className="lnk-janela__corpo">{children}</div>
      {rodape ? <div className="lnk-janela__rodape">{rodape}</div> : null}
    </dialog>
  );
}

export function Janela(props: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode; rodape?: ReactNode }) {
  return <Dialogo {...props} classe="lnk-janela" />;
}

/** Gaveta lateral (detalhes, edição rápida) ou inferior no celular (`deBaixo`, filtros). */
export function Gaveta({ deBaixo, ...props }: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode; rodape?: ReactNode; deBaixo?: boolean }) {
  return <Dialogo {...props} classe={deBaixo ? "lnk-gaveta is-baixo" : "lnk-gaveta"} />;
}

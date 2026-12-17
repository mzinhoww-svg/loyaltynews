"use client";

import { useEffect, useState } from "react";
import { Icone } from "./Icone";

export const CHAVE_TEMA = "ln-tema";

/**
 * Script que aplica o tema ANTES da pintura (vai inline no topo do layout): escolha salva vence; sem escolha, segue o sistema.
 * Tema claro é o padrão. String pura para caber num <script> sem dependência.
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem('${CHAVE_TEMA}');if(t!=='dark'&&t!=='light'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)}catch(e){}})();`;

/** Botão de alternância claro/escuro (salva a escolha). */
export function AlternarTema() {
  const [escuro, setEscuro] = useState<boolean | null>(null);
  useEffect(() => { setEscuro(document.documentElement.getAttribute("data-theme") === "dark"); }, []);
  const alternar = () => {
    const novo = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", novo);
    try { localStorage.setItem(CHAVE_TEMA, novo); } catch { /* navegação privada: só não salva */ }
    setEscuro(novo === "dark");
  };
  return (
    <button type="button" className="lnk-tema" onClick={alternar} aria-pressed={escuro ?? undefined} aria-label="Tema escuro">
      <Icone nome="sun" tamanho={18} className="is-sol" />
      <Icone nome="moon" tamanho={18} className="is-lua" />
    </button>
  );
}

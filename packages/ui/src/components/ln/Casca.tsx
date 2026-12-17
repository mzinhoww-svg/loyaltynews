"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icone, type NomeIconeLn } from "./Icone";

export interface ItemMenuCasca {
  href: string;
  rotulo: string;
  icone: NomeIconeLn;
  ativo?: boolean;
  /** Contador só quando há algo a fazer. */
  contador?: number;
}

/**
 * Casca das áreas logadas (Conta LN, LN Pro): menu lateral flutuante que recolhe (só ícones), gaveta no celular e barra de cima com
 * título grande, data em chip e a ação principal. Item ativo é um bloco inteiro na cor de ação. A escolha recolhido/aberto fica salva.
 */
export function CascaLogada({ marca, itens, titulo, data, acao, rodapeMenu, children, rotuloMenu = "Menu da conta" }: {
  marca: ReactNode;
  itens: readonly ItemMenuCasca[];
  titulo: string;
  data?: string;
  acao?: ReactNode;
  rodapeMenu?: ReactNode;
  children: ReactNode;
  rotuloMenu?: string;
}) {
  const [mini, setMini] = useState(false);
  const [gaveta, setGaveta] = useState(false);
  useEffect(() => {
    try { setMini(localStorage.getItem("ln-casca-mini") === "1"); } catch { /* sem armazenamento */ }
  }, []);
  useEffect(() => {
    if (!gaveta) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setGaveta(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [gaveta]);
  const alternarMini = () => {
    setMini((m) => {
      try { localStorage.setItem("ln-casca-mini", m ? "0" : "1"); } catch { /* idem */ }
      return !m;
    });
  };
  return (
    <div className={`lnk-casca${mini ? " is-mini" : ""}${gaveta ? " is-gaveta" : ""}`}>
      <div className="lnk-casca__fundo" onClick={() => setGaveta(false)} aria-hidden="true" />
      <aside className="lnk-casca__menu" id="lnk-casca-menu">
        <div className="lnk-casca__marca">{marca}</div>
        <nav aria-label={rotuloMenu}>
          <ul>
            {itens.map((i) => (
              <li key={i.href}>
                <a href={i.href} aria-current={i.ativo ? "page" : undefined} title={mini ? i.rotulo : undefined}>
                  <Icone nome={i.icone} tamanho={18} />
                  <span className="lnk-casca__rotulo">{i.rotulo}</span>
                  {i.contador ? <span className="lnk-casca__contador">{i.contador}<span className="lnk-sr"> pendentes</span></span> : null}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {rodapeMenu ? <div className="lnk-casca__rodape">{rodapeMenu}</div> : null}
        <button type="button" className="lnk-casca__recolher" onClick={alternarMini} aria-pressed={mini} aria-label="Recolher menu">
          <Icone nome={mini ? "panel-left-open" : "panel-left-close"} tamanho={18} />
        </button>
      </aside>
      <div className="lnk-casca__area">
        <header className="lnk-casca__topo">
          <button type="button" className="lnk-btn lnk-btn--quieto lnk-btn--icone lnk-casca__abrir" onClick={() => setGaveta(true)} aria-expanded={gaveta} aria-controls="lnk-casca-menu" aria-label="Abrir menu">
            <Icone nome="menu" tamanho={18} />
          </button>
          <h1 className="lnk-titulo-tela">{titulo}</h1>
          {data ? <span className="lnk-chip" style={{ cursor: "default" }}>{data}</span> : null}
          {acao ? <div className="lnk-casca__acao">{acao}</div> : null}
        </header>
        <div className="lnk-casca__miolo">{children}</div>
      </div>
    </div>
  );
}

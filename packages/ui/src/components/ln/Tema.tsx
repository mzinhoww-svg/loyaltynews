"use client";

import { useEffect, useState } from "react";
import { Icone } from "./Icone";

export const CHAVE_TEMA = "ln-tema";

/**
 * Script que aplica o tema ANTES da pintura (vai inline no topo do layout): escolha salva vence; sem escolha, segue o sistema.
 * Tema claro é o padrão. String pura para caber num <script> sem dependência.
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem('${CHAVE_TEMA}');if(t!=='dark'&&t!=='light'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)}catch(e){}})();`;

/** Escolha do leitor: claro, escuro ou automático (segue o sistema; é o padrão, sem nada salvo). */
export type EscolhaDeTema = "light" | "dark" | "system";

const EVENTO_TEMA = "ln-tema-mudou";
const CONSULTA_ESCURO = "(prefers-color-scheme: dark)";

function lerEscolha(): EscolhaDeTema {
  try {
    const t = localStorage.getItem(CHAVE_TEMA);
    return t === "dark" || t === "light" ? t : "system";
  } catch {
    return "system";
  }
}

function sistemaEscuro(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(CONSULTA_ESCURO).matches;
}

/** Aplica e salva a escolha. "system" apaga o que estava salvo e volta a seguir o aparelho. Avisa os outros controles da página. */
export function escolherTema(escolha: EscolhaDeTema) {
  try {
    if (escolha === "system") localStorage.removeItem(CHAVE_TEMA);
    else localStorage.setItem(CHAVE_TEMA, escolha);
  } catch { /* navegação privada: só não salva */ }
  const tema = escolha === "system" ? (sistemaEscuro() ? "dark" : "light") : escolha;
  document.documentElement.setAttribute("data-theme", tema);
  window.dispatchEvent(new Event(EVENTO_TEMA));
}

/**
 * Estado do tema em tempo real: a escolha salva e o tema que está na tela. Acompanha a troca feita por outro controle
 * e, no modo automático, a troca do sistema com a página aberta.
 */
function useTema() {
  const [estado, setEstado] = useState<{ escolha: EscolhaDeTema; escuro: boolean } | null>(null);
  useEffect(() => {
    const ler = () => setEstado({ escolha: lerEscolha(), escuro: document.documentElement.getAttribute("data-theme") === "dark" });
    ler();
    const mq = typeof window.matchMedia === "function" ? window.matchMedia(CONSULTA_ESCURO) : null;
    // Sistema mudou (modo automático) ou outra aba trocou a escolha: reaplica a escolha salva.
    const reaplicar = () => {
      const e = lerEscolha();
      document.documentElement.setAttribute("data-theme", e === "system" ? (sistemaEscuro() ? "dark" : "light") : e);
      ler();
    };
    window.addEventListener(EVENTO_TEMA, ler);
    window.addEventListener("storage", reaplicar);
    mq?.addEventListener?.("change", reaplicar);
    return () => {
      window.removeEventListener(EVENTO_TEMA, ler);
      window.removeEventListener("storage", reaplicar);
      mq?.removeEventListener?.("change", reaplicar);
    };
  }, []);
  return estado;
}

/** Botão de alternância claro/escuro (salva a escolha). Fica na barra do cabeçalho. */
export function AlternarTema() {
  const estado = useTema();
  const alternar = () => escolherTema(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  return (
    <button type="button" className="lnk-tema" onClick={alternar} aria-pressed={estado ? estado.escuro : undefined} aria-label="Tema escuro" title="Alternar tema claro e escuro">
      <Icone nome="sun" tamanho={18} className="is-sol" />
      <Icone nome="moon" tamanho={18} className="is-lua" />
    </button>
  );
}

const OPCOES: ReadonlyArray<{ id: EscolhaDeTema; rotulo: string; icone?: "sun" | "moon" }> = [
  { id: "light", rotulo: "Claro", icone: "sun" },
  { id: "dark", rotulo: "Escuro", icone: "moon" },
  { id: "system", rotulo: "Automático" },
];

/** Escolha de tema em três opções (Claro, Escuro, Automático). Vai no painel do menu, onde cabe no celular. */
export function EscolhaTema({ titulo = "Tema" }: { titulo?: string }) {
  const estado = useTema();
  return (
    <div className="lnk-tema-escolha">
      <span className="lnk-tema-escolha__titulo" id="lnk-tema-escolha-titulo">{titulo}</span>
      <div className="lnk-seg" role="group" aria-labelledby="lnk-tema-escolha-titulo">
        {OPCOES.map((o) => {
          const on = estado?.escolha === o.id;
          return (
            <button key={o.id} type="button" className={on ? "lnk-seg__aba is-ativo" : "lnk-seg__aba"} aria-pressed={estado ? on : undefined} onClick={() => escolherTema(o.id)}>
              {o.icone ? <Icone nome={o.icone} tamanho={14} /> : null}
              {o.rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}

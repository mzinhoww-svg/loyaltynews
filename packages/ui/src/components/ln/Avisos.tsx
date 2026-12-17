"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export interface Aviso {
  id: number;
  texto: string;
  desfazer?: () => void;
}

const Ctx = createContext<((texto: string, desfazer?: () => void) => void) | null>(null);

/** Hook para mostrar um aviso flutuante (4 s, com "Desfazer" quando possível). Fora do provedor, não faz nada. */
export function useAviso() {
  return useContext(Ctx) ?? (() => undefined);
}

/** Provedor + região aria-live dos avisos flutuantes (leitores de tela anunciam sem roubar o foco). */
export function AvisosFlutuantes({ children, duracao = 4000 }: { children: ReactNode; duracao?: number }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const mostrar = useCallback((texto: string, desfazer?: () => void) => {
    setAvisos((a) => [...a.slice(-2), { id: Date.now() + Math.random(), texto, desfazer }]);
  }, []);
  return (
    <Ctx.Provider value={mostrar}>
      {children}
      <div className="lnk-avisos" role="status" aria-live="polite">
        {avisos.map((a) => (
          <ItemAviso key={a.id} aviso={a} duracao={duracao} fechar={() => setAvisos((l) => l.filter((x) => x.id !== a.id))} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function ItemAviso({ aviso, duracao, fechar }: { aviso: Aviso; duracao: number; fechar: () => void }) {
  const [pausado, setPausado] = useState(false);
  useEffect(() => {
    if (pausado) return;
    const t = setTimeout(fechar, duracao);
    return () => clearTimeout(t);
  }, [pausado, duracao, fechar]);
  return (
    <div className="lnk-aviso" onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)} onFocus={() => setPausado(true)} onBlur={() => setPausado(false)}>
      <p>{aviso.texto}</p>
      {aviso.desfazer ? (
        <button type="button" onClick={() => { aviso.desfazer!(); fechar(); }}>
          Desfazer
        </button>
      ) : null}
      <button type="button" onClick={fechar} aria-label="Fechar aviso">
        Fechar
      </button>
    </div>
  );
}

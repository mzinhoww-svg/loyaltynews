import { createElement } from "react";
import { DESENHOS_LUCIDE, type NomeIconeLn } from "./icones-dados";

export type { NomeIconeLn };

/**
 * Ícone Lucide (dados em icones-dados.ts). Decorativo por padrão (aria-hidden): o nome acessível fica no texto ao lado.
 * Ícone sozinho (botão só com ícone) recebe `rotulo`, que vira role="img" + aria-label.
 */
export function Icone({ nome, tamanho = 18, rotulo, className }: { nome: NomeIconeLn; tamanho?: number; rotulo?: string; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `lnk-ico ${className}` : "lnk-ico"}
      focusable="false"
      {...(rotulo ? { role: "img", "aria-label": rotulo } : { "aria-hidden": true })}
    >
      {DESENHOS_LUCIDE[nome].map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
}

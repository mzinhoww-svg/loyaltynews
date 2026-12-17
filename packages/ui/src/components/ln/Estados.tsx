import type { ReactNode } from "react";
import { Icone, type NomeIconeLn } from "./Icone";

/** Estado vazio: ícone grande em círculo, uma frase e, se fizer sentido, uma ação. */
export function EstadoVazio({ icone = "inbox", titulo, children, acao }: { icone?: NomeIconeLn; titulo?: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <div className="lnk-vazio">
      <span className="lnk-circulo"><Icone nome={icone} tamanho={32} /></span>
      {titulo ? <p className="lnk-vazio__titulo">{titulo}</p> : null}
      <p className="lnk-vazio__frase">{children}</p>
      {acao}
    </div>
  );
}

/** Skeleton com a forma do conteúdo final (linhas). Nunca spinner solto em página inteira. */
export function Skeleton({ linhas = 3, altura = 16, rotulo = "Carregando" }: { linhas?: number; altura?: number; rotulo?: string }) {
  return (
    <div className="lnk-pilha" role="status" aria-label={rotulo} style={{ gap: 10 }}>
      {Array.from({ length: linhas }, (_, i) => (
        <span key={i} className="lnk-esq" style={{ height: altura, width: `${[92, 76, 84, 64][i % 4]}%` }} aria-hidden="true" />
      ))}
    </div>
  );
}

/**
 * Erro em português claro + "Tentar de novo". Sem código de erro cru para o leitor. A ação é um link (recarrega a mesma URL)
 * para funcionar em Server Components; telas de cliente podem passar `acao` própria.
 */
export function EstadoErro({ children = "Não foi possível carregar agora.", href, acao }: { children?: ReactNode; href?: string; acao?: ReactNode }) {
  return (
    <div className="lnk-erro" role="alert">
      <Icone nome="triangle-alert" tamanho={18} />
      <p>{children}</p>
      {acao ?? (href !== undefined ? <a className="lnk-btn lnk-btn--quieto" href={href}><Icone nome="refresh-cw" tamanho={16} />Tentar de novo</a> : null)}
    </div>
  );
}

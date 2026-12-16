import type { ReactNode } from "react";

/**
 * Bloco de newsletter: explica o que a pessoa recebe e a frequência antes de pedir o e-mail. O formulário (ação) é de quem usa,
 * porque cada lugar grava num destino (The Loyal hoje; The Loyal Pro na Fase 3).
 */
export function BlocoNewsletter({ titulo, descricao, frequencia, formulario, exemploHref, nivel = 2 }: { titulo: string; descricao: ReactNode; frequencia: string; formulario: ReactNode; exemploHref?: string; nivel?: 2 | 3 }) {
  const H = `h${nivel}` as "h2" | "h3";
  return (
    <section className="lnk-news" aria-label={titulo}>
      <H>{titulo}</H>
      <p>{descricao}</p>
      <p className="lnk-campo__ajuda">{frequencia}. Grátis. Sai quando quiser, com um clique.</p>
      {formulario}
      {exemploHref ? <p><a href={exemploHref}>Ver uma edição</a></p> : null}
    </section>
  );
}

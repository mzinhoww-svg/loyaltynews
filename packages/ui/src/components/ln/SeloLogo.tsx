import { cx } from "../../utils";

/** Iniciais para o monograma neutro (até 2 letras, ignorando conectivos). */
export function iniciais(nome: string): string {
  const pal = nome.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((p) => p && !/^(de|da|do|das|dos|e)$/i.test(p));
  if (pal.length === 0) return "?";
  if (pal.length === 1) return pal[0]!.slice(0, 2).toUpperCase();
  return (pal[0]![0]! + pal[1]![0]!).toUpperCase();
}

/**
 * Selo de logo: neutro, quadrado (ou 1,6:1 quando o arquivo é o padronizado), 40 px de altura (card) ou 64 px (página do programa). Só mostra o arquivo oficial aprovado (src);
 * sem ele, monograma com as iniciais. O nome sempre aparece em texto ao lado (responsabilidade de quem usa); alt = "Logo <nome>".
 */
export function SeloLogo({ nome, src, tamanho = "padrao", className }: { nome: string; src?: string | null; tamanho?: "padrao" | "grande"; className?: string }) {
  const px = tamanho === "grande" ? 64 : 40;
  if (!src) {
    return (
      <span className={cx("lnk-logo", "is-monograma", tamanho === "grande" && "is-grande", className)} role="img" aria-label={`Logo ${nome} (provisório)`}>
        <span aria-hidden="true">{iniciais(nome)}</span>
      </span>
    );
  }
  // arquivo padronizado: a marca ocupa a faixa central do quadrado, então o selo largo a mostra legível sem distorcer
  const faixa = src.endsWith("/padrao.png");
  return (
    <span className={cx("lnk-logo", faixa && "is-faixa", tamanho === "grande" && "is-grande", className)}>
      <img src={src} alt={`Logo ${nome}`} width={px} height={px} loading="lazy" decoding="async" />
    </span>
  );
}

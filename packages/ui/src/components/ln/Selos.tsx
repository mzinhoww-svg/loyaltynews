import type { ReactNode } from "react";
import { formatDateShortPtBR } from "../../utils";
import { Icone } from "./Icone";

export type TipoSelo = "patrocinado" | "afiliado" | "estimativa" | "atualizado";

/** Texto e dica únicos em todo o site (microcopy LN 2027). Mudar aqui muda em todo lugar. */
export const SELOS: Record<TipoSelo, { texto: string; dica: string }> = {
  patrocinado: { texto: "Patrocinado", dica: "Conteúdo pago por um anunciante. A redação não escreve nem aprova." },
  afiliado: { texto: "Afiliado", dica: "A LN pode receber comissão se você contratar por este link. Isso não muda a ordem nem a avaliação." },
  estimativa: { texto: "Estimativa", dica: "Cálculo a partir do histórico. Não é anúncio do programa." },
  atualizado: { texto: "Atualizado", dica: "Data da última conferência na fonte." },
};

const ICONES = { patrocinado: "megaphone", afiliado: "link-2", estimativa: "trending-up", atualizado: "history" } as const;

/**
 * Selo de transparência ou de dado. Sempre com texto (nunca só cor). Com `dica`, o selo vira botão focável que mostra a explicação
 * no foco e no hover (teclado e toque), e a explicação fica também como texto acessível.
 */
export function Selo({ tipo, data, dica = true, children }: { tipo: TipoSelo; data?: string; dica?: boolean; children?: ReactNode }) {
  const base = SELOS[tipo];
  const texto = children ?? (tipo === "atualizado" && data ? `Atualizado em ${formatDateShortPtBR(data)}` : base.texto);
  const conteudo = (
    <>
      <Icone nome={ICONES[tipo]} tamanho={12} />
      {texto}
    </>
  );
  if (!dica) return <span className={`lnk-selo is-${tipo}`}>{conteudo}</span>;
  return (
    <span className="lnk-selo-dica">
      <button type="button" className={`lnk-selo is-${tipo}`}>
        {conteudo}
        <span className="lnk-sr">: {base.dica}</span>
      </button>
      <span className="lnk-dica" aria-hidden="true">{base.dica}</span>
    </span>
  );
}

/** Aviso de afiliado: visível, ao lado do link, nunca escondido. */
export function AvisoAfiliado() {
  return <span className="lnk-aviso-afiliado">A LN pode receber comissão</span>;
}

/** Marca de dado de desenvolvimento (exemplo: true). Nunca aparece em produção: a camada de dados bloqueia antes. */
export function SeloExemplo() {
  return <span className="lnk-selo is-exemplo">Exemplo, não publicar</span>;
}

export type StatusDeCampanha = "ativa" | "prevista" | "encerrada";
const ROTULO_STATUS: Record<StatusDeCampanha, string> = { ativa: "Ativa", prevista: "Prevista", encerrada: "Encerrada" };

/** Status de campanha: cor + ponto + texto (a cor nunca fala sozinha). */
export function StatusCampanha({ status }: { status: StatusDeCampanha }) {
  return <span className={`lnk-status is-${status}`}>{ROTULO_STATUS[status]}</span>;
}

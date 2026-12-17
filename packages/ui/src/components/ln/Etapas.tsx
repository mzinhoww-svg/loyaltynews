import type { ReactNode } from "react";

/**
 * Moldura do formulário em etapas (referência: OnboardingWizard do estilo): progresso "Etapa X de N", o que a pessoa ganha nesta etapa,
 * uma pergunta principal e os botões Voltar/Continuar. Sem estado: quem usa controla a etapa (cliente ou servidor).
 */
export function FormularioEtapas({ etapa, total, titulo, beneficio, children, acoes }: { etapa: number; total: number; titulo: string; beneficio?: ReactNode; children: ReactNode; acoes: ReactNode }) {
  return (
    <div className="lnk-etapas">
      <div className="lnk-etapas__progresso">
        <span className="lnk-etapas__rotulo">Etapa {etapa} de {total}</span>
        <div className="lnk-etapas__barra" role="progressbar" aria-label="Progresso do cadastro" aria-valuemin={1} aria-valuemax={total} aria-valuenow={etapa}>
          <span style={{ width: `${(etapa / total) * 100}%` }} />
        </div>
      </div>
      <div>
        <h2 className="lnk-painel__titulo" style={{ fontSize: "1.5rem" }}>{titulo}</h2>
        {beneficio ? <p className="lnk-subtitulo">{beneficio}</p> : null}
      </div>
      {children}
      <div className="lnk-etapas__acoes">{acoes}</div>
    </div>
  );
}

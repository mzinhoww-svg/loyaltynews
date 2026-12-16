// Diretório do Intelligence (Empresas, Pessoas, Moves) atrás da flag `intelligenceDiretorio` (desligada em produção desde 07/12/2026:
// o dono deixou só o radar de campanhas). Lida a cada chamada pelo resolvedor de execução, como `formulariosAtivos()`: nada fica embutido no build.
// Não apaga dados nem para a coleta do Intelligence; a fila de pedidos do titular continua no ar.
import { runtimeFlags } from './runtime-flags';

export function diretorioIntelligenceAtivo(): boolean {
  return runtimeFlags().intelligenceDiretorio === true;
}

/** Página pública de executivos (/executivos): liga com a flag de pessoas (intelligencePessoas), independente do diretório (dono, 16/12). */
export function executivosPublicosAtivos(): boolean {
  return runtimeFlags().intelligencePessoas === true;
}

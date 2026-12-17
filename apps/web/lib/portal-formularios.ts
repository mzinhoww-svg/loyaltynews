// Formulários públicos do portal (contato comercial / pedido de proposta) atrás da flag `portalFormularios` do contrato (ADR-022).
// A flag é lida a CADA chamada, em execução, pelo resolvedor do servidor (runtimeFlags: LN_FLAGS_ON + APP_ENV da subida). Nada é guardado
// em constante de módulo: um valor lido na hora do build ficaria embutido no pacote pré-compilado, e ligar a flag exigiria refazer o build.
// Quem liga a flag em produção é o mecanismo de liberação por commit do contrato (FLAG_RELEASES), não este arquivo.
import { flagsE2e } from '@ln-studio/e2e-backend';
import { runtimeFlags } from './runtime-flags';

export function formulariosAtivos(): boolean {
  // Só no build de e2e: a flag mexida pelos testes (definirFlag) vale aqui como no Studio (lib/studio/flags.ts). Em produção `flagsE2e` é nulo.
  const teste = flagsE2e?.();
  if (teste && 'portalFormularios' in teste) return teste.portalFormularios === true;
  return runtimeFlags().portalFormularios === true;
}

/** Inscrição na The Loyal aberta (DP-132): segue os formulários públicos; a entrega (flag theLoyal) é outra coisa e segue desligada. */
export function theLoyalInscricaoAberta(): boolean {
  return formulariosAtivos();
}

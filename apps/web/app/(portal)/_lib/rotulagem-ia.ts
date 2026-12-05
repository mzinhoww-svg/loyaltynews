import { ILLUSTRATION_LABEL, ILLUSTRATION_LABEL_AI } from '@ln/contracts';
import { runtimeFlags } from '../../../lib/runtime-flags';
import type { Article, ArticleImage, ContentType } from './types';

/**
 * Rotulagem de conteúdo produzido com IA (flag `rotulagemIa`, D09: pronta e desligada; liberada junto da publicação autônoma).
 * Desligada: nada muda no portal (nenhum selo, nenhuma menção a IA; a ilustração gerada segue só "Ilustração conceitual").
 *
 * Sinal de autoria por IA: o registro público da matéria NÃO tem campo que diga quem redigiu (articles e /api/publico/* não guardam
 * modelo, agente nem gatilho de publicação). O sinal mais confiável disponível ao portal é o TIPO + PATROCÍNIO: a fábrica editorial
 * impõe `tipoConteudo` pelo sistema (o modelo não o define): 'noticia' (PUBLISHABLE_DEFAULTS) ou 'analise' (pauta autoral), e nunca
 * produz patrocinado (regra `sponsored_not_editorial`). Entrevista, opinião, estudo, flash, cobertura de evento e patrocinado ficam sem
 * selo. Limite conhecido: uma notícia/análise escrita à mão no CMS também recebe o selo enquanto a API pública não expuser a origem.
 *
 * Ilustração: só a ilustração GERADA (origem 'ilustracao_gerada', ADR-018) vira "Ilustração conceitual gerada por IA". A ilustração
 * padrão da vitrine (F-04, arte do Brandkit em /ilustracoes/*.svg) não é gerada por IA e mantém "Ilustração conceitual".
 */

/** Selo da página da matéria. */
export const ROTULO_IA_MATERIA = 'Conteúdo produzido com IA e checagem automática · Loyalty News';
/** Selo curto dos cards (mesma informação, sem a marca, que o card já carrega). */
export const ROTULO_IA_CARD = 'Produzido com IA e checagem automática';
/** Seção da política editorial que explica o processo. */
export const POLITICA_IA_ID = 'ia';
export const POLITICA_IA_HREF = `/politica-editorial#${POLITICA_IA_ID}`;

/** Tipos que a fábrica editorial produz (impostos pelo sistema em packages/editorial/src/pipeline/stages.ts). */
export const TIPOS_PRODUZIDOS_COM_IA: readonly ContentType[] = ['noticia', 'analise'];

/** Flag lida em execução (ADR-022): ligar ou desligar não exige refazer o build. Só servidor. */
export function rotulagemIaAtiva(): boolean {
  return runtimeFlags().rotulagemIa === true;
}

/** A matéria leva o selo de conteúdo produzido com IA? */
export function materiaProduzidaComIa(article: Pick<Article, 'contentType' | 'sponsored'>, rotulagemIa: boolean): boolean {
  return rotulagemIa && !article.sponsored && TIPOS_PRODUZIDOS_COM_IA.includes(article.contentType);
}

/** Rótulo visível da imagem: com a flag ligada, a ilustração gerada por IA diz isso; o resto fica como está. */
export function rotuloDaImagem(img: Pick<ArticleImage, 'label' | 'aiGenerated'> | undefined, rotulagemIa: boolean): string | null | undefined {
  if (!img) return undefined;
  if (rotulagemIa && img.aiGenerated && img.label === ILLUSTRATION_LABEL) return ILLUSTRATION_LABEL_AI;
  return img.label;
}

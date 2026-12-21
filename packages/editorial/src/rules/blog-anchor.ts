import type { Evidence } from '../types';
import { isPortalTopic } from './loyalty-topic';

/**
 * DP-59 (proprietário, 25/11/2026; confirmada pela DP-103 em 28/11): estes blogs de milhas podem ser a âncora principal de uma
 * matéria. Continuam obrigatórios: checagem por provedor diferente do redator, revisão independente, link, correção pública e não
 * reproduzir (DP-29, limite de cópia de fonte secundária). Citação entre aspas continua pedindo fonte primária.
 * Outro blog só entra por nova decisão registrada e commit revisado nesta lista. A entrada em decisions.yaml segue o 5º ato.
 * DP-117 (proprietário, 06/12/2026): entram Pontos pra Voar e Melhores Cartões (blogs de milhas) e, só em fidelidade e finanças ligadas
 * à fidelidade (`escopo: 'fidelidade'`, filtro em rules/loyalty-topic.ts), InfoMoney e Seu Dinheiro. Mesmas travas da DP-59.
 * DP-130 (proprietário, 08/12/2026): entram Panrotas, Mobile Time e StartSe (imprensa do setor), sem escopo, com as mesmas travas.
 * Refino das editorias (proprietário, 17/12/2026): entram InfoMoney (feed de cartão de crédito) e Brazil Journal, sem escopo, mesmas travas.
 * Texto flexível (proprietário, 21/12/2026: "flexibilize o texto"): entram as demais fontes secundárias brasileiras de imprensa e blogs do
 * cadastro (Exame, Viaje na Viagem, Aeroflap, Finsiders, Meio & Mensagem etc.), sem escopo; pauta fora das 10 editorias continua barrada
 * antes do modelo (isOffTopicSecondary) e as travas da DP-59 seguem iguais. Blogs de empresa (RD Station, Blip...) ficam de fora.
 */
export interface BlogAnchorSource { id: string; host: string; name: string; decisionId: string; escopo?: 'fidelidade' }
export interface BlogAnchorList { decisionId: string; decidedOn: string; extendedBy: ReadonlyArray<string>; sources: ReadonlyArray<BlogAnchorSource> }

export const BLOG_ANCHOR_ALLOWLIST: BlogAnchorList = Object.freeze({
  decisionId: 'DP-59',
  decidedOn: '2026-11-25',
  extendedBy: Object.freeze(['DP-117', 'DP-120', 'DP-121', 'DP-130', 'editorias-2026-12-17', 'texto-flexivel-2026-12-21']),
  sources: Object.freeze([
    Object.freeze({ id: 'passageiro-de-primeira', host: 'passageirodeprimeira.com', name: 'Passageiro de Primeira', decisionId: 'DP-59' }),
    Object.freeze({ id: 'mestre-das-milhas', host: 'mestredasmilhas.com', name: 'Mestre das Milhas', decisionId: 'DP-59' }),
    Object.freeze({ id: 'pontos-pra-voar', host: 'pontospravoar.com', name: 'Pontos pra Voar', decisionId: 'DP-117' }),
    Object.freeze({ id: 'melhores-cartoes', host: 'www.melhorescartoes.com.br', name: 'Melhores Cartões', decisionId: 'DP-117' }),
    Object.freeze({ id: 'infomoney', host: 'www.infomoney.com.br', name: 'InfoMoney', decisionId: 'DP-117', escopo: 'fidelidade' as const }),
    Object.freeze({ id: 'seu-dinheiro', host: 'www.seudinheiro.com', name: 'Seu Dinheiro', decisionId: 'DP-117', escopo: 'fidelidade' as const }),
    Object.freeze({ id: 'melhores-destinos', host: 'www.melhoresdestinos.com.br', name: 'Melhores Destinos', decisionId: 'DP-120' }),
    Object.freeze({ id: 'consumidor-moderno', host: 'consumidormoderno.com.br', name: 'Consumidor Moderno', decisionId: 'DP-120' }),
    Object.freeze({ id: 'passagens-promo', host: 'passagenspromo.com.br', name: 'Passagens Promo', decisionId: 'DP-121' }),
    Object.freeze({ id: 'panrotas', host: 'www.panrotas.com.br', name: 'Panrotas', decisionId: 'DP-130' }),
    Object.freeze({ id: 'mobile-time', host: 'www.mobiletime.com.br', name: 'Mobile Time', decisionId: 'DP-130' }),
    Object.freeze({ id: 'startse', host: 'www.startse.com', name: 'StartSe', decisionId: 'DP-130' }),
    Object.freeze({ id: 'infomoney-cartoes', host: 'www.infomoney.com.br', name: 'InfoMoney', decisionId: 'editorias-2026-12-17' }),
    Object.freeze({ id: 'brazil-journal', host: 'braziljournal.com', name: 'Brazil Journal', decisionId: 'editorias-2026-12-17' }),
    Object.freeze({ id: 'exame', host: 'exame.com', name: 'Exame', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'viaje-na-viagem', host: 'www.viajenaviagem.com', name: 'Viaje na Viagem', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'dinheirama', host: 'investimentos.com.br', name: 'Dinheirama', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'guia-bolso-blog', host: 'meubolsoemdia.com.br', name: 'Meu Bolso em Dia / Educação financeira', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'aeroflap', host: 'aeroflap.com.br', name: 'Aeroflap', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'finsiders', host: 'finsidersbrasil.com.br', name: 'Finsiders Brasil', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'mobile-marketing-br', host: 'startups.com.br', name: 'Startups.com.br', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'meio-e-mensagem', host: 'www.meioemensagem.com.br', name: 'Meio & Mensagem', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'mercado-e-consumo', host: 'mercadoeconsumo.com.br', name: 'Mercado & Consumo', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'proxxima', host: 'propmark.com.br', name: 'Propmark / Proxxima', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'ecommerce-brasil', host: 'www.ecommercebrasil.com.br', name: 'E-Commerce Brasil', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'mundo-do-marketing', host: 'mundodomarketing.com.br', name: 'Mundo do Marketing', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'tecmundo-negocios', host: 'canaltech.com.br', name: 'Canaltech', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'tiinside', host: 'tiinside.com.br', name: 'TI Inside', decisionId: 'texto-flexivel-2026-12-21' }),
    Object.freeze({ id: 'administradores', host: 'www.administradores.com.br', name: 'Administradores.com', decisionId: 'texto-flexivel-2026-12-21' }),
  ]),
});

const hostOf = (url: string): string | null => {
  try { const u = new URL(url); return u.protocol === 'https:' ? u.hostname : null; } catch { return null; }
};

/**
 * A evidência vale como âncora de blog quando: é de fonte secundária da lista, o endereço lido E o canônico são do host dela, foi lida
 * pelo próprio coletor (nunca por provedor de leitura) e não tem instrução embutida. Na dúvida, não vale.
 */
export function isPermittedBlogAnchor(e: Evidence, list: BlogAnchorList = BLOG_ANCHOR_ALLOWLIST): boolean {
  if (e.sourceTier !== 'secondary' || e.suspicious || e.acesso === 'via-provedor') return false;
  const entry = list.sources.find((s) => s.id === e.sourceId);
  if (!entry || hostOf(e.url) !== entry.host || hostOf(e.canonicalUrl) !== entry.host) return false;
  // DP-117, ampliado pelo DP-124: imprensa geral ancora pauta das 10 editorias do portal (não só fidelidade)
  return entry.escopo !== 'fidelidade' || isPortalTopic(e);
}

/**
 * Item de fonte secundária que sai antes de gastar âncora ou modelo (DP-117): fora das 10 editorias do portal, ou de imprensa geral com
 * escopo 'fidelidade' (InfoMoney, Seu Dinheiro) cujo assunto não é fidelidade (a triagem recusava como not_relevant depois de gastar modelo).
 */
export function isOffTopicSecondary(e: Evidence): boolean {
  if (e.sourceTier !== 'secondary') return false;
  // DP-124: fonte de finanças/marketing também traz pauta das 10 editorias; o escopo 'fidelidade' não restringe mais a pauta
  return !isPortalTopic(e);
}

/**
 * Checagem de relevância da foto da matéria (pedido do proprietário, 17/12/2026: a matéria "Anac recomenda chegar mais cedo ao aeroporto por
 * falha digital da Latam" saiu com a arte do Fórum PANROTAS 2027, sem relação com a notícia e com "IA" em destaque, e o card do LinkedIn
 * repetiu a arte).
 *
 * Um modelo barato (o de triagem) olha a foto e a manchete e diz se a foto serve. Recusa: arte de evento, banner, cartaz, peça publicitária,
 * imagem dominada por texto, logotipo isolado, foto de OUTRA marca ou sem relação com o assunto. Foto real genérica do assunto (avião,
 * aeroporto, cartão, loja) serve. Recusada, a Fábrica cai no próximo passo da ordem (og:image → banco próprio → imagem padrão da editoria).
 * Sem veredito (modelo fora, orçamento, imagem que o provedor não consegue abrir) a foto é mantida: a checagem nunca trava a publicação.
 */

export const IMAGE_RELEVANCE_PROMPT_VERSION = 'img-relevancia-v3';

export interface ImageVerdict {
  fits: boolean;
  /**
   * `not_a_photo`: banner, cartaz, arte com texto, logotipo, print de tela; não serve para NENHUMA matéria (o banco a desativa).
   * `source_art`: arte ou montagem limpa que a própria fonte fez SOBRE este assunto; só serve de reserva, quando nenhuma foto real casa (22/12/2026).
   * `off_topic`: foto real, mas sem relação com esta matéria (ou de outra marca); pode servir para outra.
   */
  kind: 'ok' | 'not_a_photo' | 'source_art' | 'off_topic';
  reason: string;
}

/** Juiz de relevância. null = sem veredito (mantém a foto). */
export type ImageJudge = (
  img: { url: string; alt?: string | null; credit?: string | null; /** Manchete da matéria em que a foto do banco saiu primeiro: diz que lugar ela mostra. */ origem?: string | null },
  article: { articleId: string; headline: string; resumo?: string | null; editoria?: string | null },
) => Promise<ImageVerdict | null>;

export const IMAGE_RELEVANCE_SYSTEM = [
  'Você é editor de fotografia de um portal de notícias sobre programas de fidelidade, milhas, cartões, aviação, hotelaria e varejo.',
  'Recebe UMA imagem e a manchete e o resumo de uma notícia. Decida se a imagem pode ilustrar a notícia.',
  'RECUSE com "nao_e_foto" se a imagem for: banner ou arte de evento (fórum, congresso, feira, prêmio), cartaz, convite, peça publicitária,',
  'imagem dominada por texto ou números grandes, logotipo isolado, montagem gráfica ou print de tela de site/app.',
  'Exceção: responda "arte_do_assunto" se for montagem, ilustração ou infográfico limpo que trata do MESMO assunto da notícia, sem ser propaganda,',
  'sem convite ou marca de evento em destaque, sem logotipo de outra empresa e sem texto grande dominando a imagem.',
  'RECUSE com "sem_relacao" se for foto real mas sem relação com o assunto da notícia, ou se mostrar em destaque marca, empresa, avião ou produto',
  'de OUTRA empresa que não a da notícia.',
  'RECUSE também com "sem_relacao" a foto de um lugar identificado (aeroporto, cidade, estado, hotel, prédio) quando a notícia for sobre OUTRO lugar:',
  'a foto do Galeão não ilustra o aeroporto de Brasília. A legenda e a origem da foto, quando vierem, dizem que lugar ela mostra.',
  'ACEITE foto real que combine com o assunto, mesmo genérica (avião da companhia citada, aeroporto, balcão de check-in, cartão, loja, hotel,',
  'pessoas em atendimento, fachada ou executivo da empresa citada).',
  'Responda só com JSON, sem texto fora dele: {"veredito":"aceita"|"nao_e_foto"|"arte_do_assunto"|"sem_relacao","motivo":"até 15 palavras"}.',
].join('\n');

export function imageRelevanceUser(article: { headline: string; resumo?: string | null; editoria?: string | null }, img: { alt?: string | null; origem?: string | null } = {}): string {
  const lines = [`Manchete: ${article.headline.trim()}`];
  if (article.resumo?.trim()) lines.push(`Resumo: ${article.resumo.trim()}`);
  if (article.editoria) lines.push(`Editoria: ${article.editoria}`);
  if (img.alt?.trim()) lines.push(`Legenda da foto: ${img.alt.trim().slice(0, 300)}`);
  if (img.origem?.trim()) lines.push(`A foto saiu antes na matéria: ${img.origem.trim().slice(0, 300)}`);
  lines.push('A imagem serve para ilustrar esta notícia?');
  return lines.join('\n');
}

/** Lê a resposta do modelo. null = resposta ilegível (sem veredito: a foto é mantida). */
export function parseImageVerdict(text: string): ImageVerdict | null {
  const m = /\{[\s\S]*\}/.exec(text ?? '');
  if (!m) return null;
  let o: unknown;
  try { o = JSON.parse(m[0]); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  const v = String((o as Record<string, unknown>)['veredito'] ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const reason = String((o as Record<string, unknown>)['motivo'] ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (v === 'aceita') return { fits: true, kind: 'ok', reason };
  if (v === 'nao_e_foto') return { fits: false, kind: 'not_a_photo', reason };
  if (v === 'arte_do_assunto') return { fits: false, kind: 'source_art', reason };
  if (v === 'sem_relacao') return { fits: false, kind: 'off_topic', reason };
  return null;
}

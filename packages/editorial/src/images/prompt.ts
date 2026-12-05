import { ALT_PREFIX } from '../publishable';
import { ILLUSTRATION_PALETTE } from './palette';

/**
 * Prompt SEGURO da ilustração conceitual (ADR-018). A manchete NUNCA entra no prompt: dela só se extraem conceitos de uma lista
 * fechada (milhas, cartão, hotel...), cada um com um motivo visual genérico. Nome de empresa, pessoa, produto ou marca que esteja na
 * manchete não chega ao modelo de imagem, então não há como ele desenhar logotipo, rosto conhecido ou produto real a partir dela.
 * O texto alternativo (pt-BR) descreve a cena e não cita IA, modelo ou ferramenta (D09; o gate `checkImage` confere).
 */

export const ILLUSTRATION_PROMPT_VERSION = 'ln-illustration/1';

export interface IllustrationMotif {
  /** motivo visual para o prompt (inglês: os modelos de imagem seguem melhor) */
  en: string;
  /** a mesma cena descrita para o texto alternativo */
  pt: string;
}

/** Conceitos reconhecidos na manchete (sem acento, minúsculas). Ordem = prioridade. */
const CONCEPTS: readonly { re: RegExp; motif: IllustrationMotif }[] = [
  { re: /\b(passage(m|ns)|voos?|aere[ao]s?|aeroportos?|viage(m|ns)|turismo|embarque|bagage(m|ns))\b/, motif: { en: 'a simplified airplane silhouette gliding over geometric clouds', pt: 'silhueta simplificada de avião sobre nuvens geométricas' } },
  { re: /\b(hote(l|is)|hospedage(m|ns)|resorts?|diarias?|hotelaria)\b/, motif: { en: 'an abstract hotel building with softly lit windows', pt: 'prédio de hotel abstrato com janelas iluminadas' } },
  { re: /\b(milhas?|pontos?|pontuacao|fidelidade|resgates?|recompensas?|beneficios?|clube|status|elite)\b/, motif: { en: 'stylized reward tokens stacked along a rising arc', pt: 'fichas de recompensa estilizadas ao longo de um arco ascendente' } },
  { re: /\b(cart(ao|oes)|credito|debito|anuidade|bandeiras?)\b/, motif: { en: 'plain generic payment card shapes with no markings', pt: 'formas genéricas de cartão de pagamento, sem marcas' } },
  { re: /\b(cashback|descontos?|varejo|lojas?|compras?|e-?commerce|marketplace|supermercados?|farmacias?)\b/, motif: { en: 'a shopping bag with a circular return arrow', pt: 'sacola de compras com uma seta circular de retorno' } },
  { re: /\b(bancos?|bancari[ao]s?|financeir[ao]s?|pix|pagamentos?|fintechs?|investimentos?|juros)\b/, motif: { en: 'abstract coins connected by flowing arrows', pt: 'moedas abstratas ligadas por setas de fluxo' } },
  { re: /\b(dados|lgpd|privacidade|regulacao|regulament\w*|anpd|lei|leis|normas?|procon|justica|multas?|consumidor)\b/, motif: { en: 'a shield, stacked documents and a balance scale', pt: 'escudo, documentos empilhados e uma balança' } },
  { re: /\b(ia|inteligencia artificial|tecnologia|apps?|aplicativos?|plataformas?|digita(l|is)|algoritmos?|automacao)\b/, motif: { en: 'an abstract smartphone surrounded by connected nodes', pt: 'smartphone abstrato cercado por nós conectados' } },
  { re: /\b(crm|clientes?|experiencia|atendimento|engajamento|personalizacao|cx)\b/, motif: { en: 'speech bubbles around a heart-shaped badge', pt: 'balões de conversa em volta de um selo em forma de coração' } },
  { re: /\b(mercado|resultados?|lucros?|receitas?|aquisicao|fusao|balanco|crescimento|vendas|trimestre|ipo|parceria)\b/, motif: { en: 'a rising bar chart with abstract growth arrows', pt: 'gráfico de barras ascendente com setas de crescimento' } },
  { re: /\b(global|internaciona(l|is)|mundo|mundial|exterior|europa|eua|asia)\b/, motif: { en: 'a stylized globe wrapped in orbit lines', pt: 'globo estilizado envolto por linhas de órbita' } },
];

/** Motivo padrão de cada editoria (as 10 de @ln/contracts), usado quando a manchete não traz conceito reconhecido. */
const BY_EDITORIA: Record<string, IllustrationMotif> = {
  mercado: CONCEPTS[9]!.motif,
  programas: CONCEPTS[2]!.motif,
  pontos: CONCEPTS[2]!.motif,
  bancos: CONCEPTS[3]!.motif,
  varejo: CONCEPTS[4]!.motif,
  travel: CONCEPTS[0]!.motif,
  tech: CONCEPTS[7]!.motif,
  crm: CONCEPTS[8]!.motif,
  global: CONCEPTS[10]!.motif,
  regulacao: CONCEPTS[6]!.motif,
};
const GENERIC: IllustrationMotif = { en: 'abstract interlocking geometric shapes suggesting loyalty and exchange', pt: 'formas geométricas entrelaçadas que sugerem fidelidade e troca' };

const normalize = (s: string): string => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Até `max` motivos: primeiro os conceitos da manchete (na ordem de prioridade), depois o da editoria; sem repetição. */
export function illustrationMotifs(input: { headline: string; editoria: string }, max = 2): IllustrationMotif[] {
  const h = normalize(input.headline);
  const out: IllustrationMotif[] = [];
  for (const c of CONCEPTS) {
    if (out.length >= max) break;
    if (c.re.test(h) && !out.includes(c.motif)) out.push(c.motif);
  }
  const ed = BY_EDITORIA[input.editoria] ?? GENERIC;
  if (out.length < max && !out.includes(ed)) out.push(ed);
  return out;
}

/** Regras de conteúdo que vão em TODO prompt (ADR-018). Exportadas para o teste conferir que nunca somem. */
export const ILLUSTRATION_PROHIBITIONS = [
  'no people, no human figures, no faces, no hands, no silhouettes of identifiable persons',
  'no company logos, brand marks, trademarks, mascots or real commercial products',
  'no text, letters, numbers, words, captions, watermarks or signage of any kind',
  'no flags, no real landmarks, not a photograph, not a documentary or news scene',
] as const;

export function buildIllustrationPrompt(input: { headline: string; editoria: string }): string {
  const p = ILLUSTRATION_PALETTE;
  const subject = illustrationMotifs(input).map((m) => m.en).join(', together with ');
  return [
    'Flat editorial illustration for the header of a business news article, wide 16:9 landscape composition.',
    `Subject: ${subject}, as a calm conceptual scene.`,
    'Style: flat vector-like shapes, clean geometric forms, soft flat shading, generous negative space, minimal detail, no photorealism, no 3D render.',
    `Color palette strictly limited to deep petrol green ${p.primary} as the dominant background, teal ${p.secondary}, mint ${p.mint}, signal green ${p.signal}, near-black ${p.black} and white ${p.white}.`,
    `Strict rules: ${ILLUSTRATION_PROHIBITIONS.join('; ')}.`,
  ].join(' ');
}

/** Texto alternativo descritivo em português, com o prefixo "Ilustração conceitual: " e sem citar IA/ferramenta (D09). */
export function buildIllustrationAlt(input: { headline: string; editoria: string }): string {
  const scene = illustrationMotifs(input).map((m) => m.pt).join(' e ');
  return `${ALT_PREFIX}${scene}, em traço plano nos tons verde-petróleo, verde-água e menta.`;
}

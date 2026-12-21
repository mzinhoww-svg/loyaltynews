import type { Editoria, ImageDecision, ImageRightsBasis, RightsBasisKind } from '../types';

/**
 * Banco de imagens próprio (pedido do proprietário, 07/12/2026). Toda matéria vai ao ar com imagem real e a etapa de imagem NUNCA trava a
 * publicação. Ordem: og:image da página da fonte (decideImage, DP-119/DP-126) → foto do BANCO escolhida por etiquetas → imagem padrão da editoria.
 * O banco nasce das fotos já publicadas (com crédito, link e a base de direito de origem) e cresce a cada matéria publicada com foto.
 * Aqui só a lógica pura (etiquetas, escolha, decisão); a persistência é do worker (apps/workers/src/image-bank.ts).
 *
 * Etiquetas `tipo:valor`: `editoria:<slug>`, `marca:<id>`, `tema:<id>`, `fonte:<sourceId>`. Marca e tema saem da manchete, subtítulo e resumo
 * (não do corpo: o corpo cita marcas de passagem e a foto ficaria errada).
 */

export interface BankImage {
  id: string;
  url: string;
  credit: string;
  creditLink: string;
  basis: ImageRightsBasis;
  alt: string | null;
  tags: string[];
  editoria: string | null;
  sourceId: string | null;
  useCount: number;
  lastUsedAt: string | null;
  /** Matéria em que a foto saiu primeiro (diz que lugar ela mostra). */
  firstArticleId?: string | null;
}

export type NewBankImage = Omit<BankImage, 'useCount' | 'lastUsedAt'> & { origin: 'materia' | 'curadoria'; firstArticleId: string | null };

/**
 * Marcas (programas, bancos, aéreas, hotéis, varejo, bandeiras) e os nomes com que aparecem no texto. Nomes que também são palavras comuns
 * (Azul, Gol, Esfera, Visa, TAP) só contam com maiúscula: "azul" (cor), "gol", "esfera pública" e "visa" (verbo) não são a marca.
 */
export const BANK_BRANDS: ReadonlyArray<{ id: string; re: RegExp }> = [
  { id: 'livelo', re: /\blivelo\b/i },
  { id: 'smiles', re: /\bsmiles\b/i },
  { id: 'latam', re: /\blatam( pass| airlines)?\b|\bmultiplus\b/i },
  { id: 'azul', re: /\b(Azul|AZUL|TudoAzul|Tudo Azul)\b/ },
  { id: 'gol', re: /\b(Gol|GOL|Gollog|GOLLOG)\b/ },
  { id: 'esfera', re: /\bEsfera\b/ },
  { id: 'itau', re: /\bita[uú](?![a-z\u00e0-\u00ff])|\biupp\b|\bpersonnalit/i },
  { id: 'bradesco', re: /\bbradesco\b/i },
  { id: 'santander', re: /\bsantander\b/i },
  { id: 'nubank', re: /\bnubank\b|\bnu ?pay\b/i },
  { id: 'inter', re: /\bbanco inter\b|\binter loop\b/i },
  { id: 'c6', re: /\bc6( bank)?\b|\b[áa]tomos\b/i },
  { id: 'btg', re: /\bbtg\b/i },
  { id: 'xp', re: /\bxp (investimentos|inc|visa)\b/i },
  { id: 'banco-do-brasil', re: /\bbanco do brasil\b|\bourocard\b/i },
  { id: 'caixa', re: /\bcaixa econ[oô]mica\b/i },
  { id: 'mastercard', re: /\bmastercard\b/i },
  { id: 'visa', re: /\b(Visa|VISA)\b/ },
  { id: 'amex', re: /\bamerican express\b|\bamex\b/i },
  { id: 'elo', re: /\bbandeira elo\b|\bcart[ãa]o elo\b|\belo (cart[õo]es|mais)\b/i },
  { id: 'meliuz', re: /\bm[ée]liuz\b/i },
  { id: 'dotz', re: /\bdotz\b/i },
  { id: 'stix', re: /\bstix\b|\bp[ãa]o de a[çc][úu]car\b|\bgpa\b/i },
  { id: 'accor', re: /\baccor\b|\ball accor\b/i },
  { id: 'marriott', re: /\bmarriott\b|\bbonvoy\b/i },
  { id: 'hilton', re: /\bhilton\b/i },
  { id: 'ihg', re: /\bihg\b/i },
  { id: 'tap', re: /\bTAP\b|\btap (air portugal|miles)\b/i },
  { id: 'iberia', re: /\biberia\b/i },
  { id: 'american-airlines', re: /\bamerican airlines\b|\baadvantage\b/i },
  { id: 'copa', re: /\bcopa airlines\b|\bconnectmiles\b/i },
  { id: 'mercado-livre', re: /\bmercado (livre|pago)\b|\bmeli\+?\b/i },
  { id: 'magalu', re: /\bmagalu\b|\bmagazine luiza\b/i },
  { id: 'amazon', re: /\bamazon\b/i },
  { id: 'ifood', re: /\bifood\b/i },
  { id: 'shopee', re: /\bshopee\b/i },
  { id: 'ipiranga', re: /\bipiranga\b|\bkm de vantagens\b/i },
  { id: 'shell', re: /\bshell box\b|\bra[íi]zen\b/i },
  { id: 'petrobras', re: /\bpetrobras\b|\bpremmia\b/i },
  { id: 'abemf', re: /\babemf\b/i },
  { id: 'banco-central', re: /\bbanco central\b|\bbacen\b|\bpix\b/i },
  { id: 'anpd', re: /\banpd\b|\blgpd\b/i },
];

/** Temas visuais: o que a foto costuma mostrar. */
export const BANK_THEMES: ReadonlyArray<{ id: string; re: RegExp }> = [
  { id: 'aviao', re: /\bavi[ãa]o\b|\baeronave\b|\bvoos?\b|\ba[ée]rea\b|\bcompanhia a[ée]rea\b|\bpassagens?\b/i },
  { id: 'aeroporto', re: /\baeroporto\b|\bsala vip\b|\blounge\b|\bembarque\b/i },
  { id: 'hotel', re: /\bhot[ée]is?\b|\bhospedage(m|ns)\b|\bresort\b|\bdi[áa]rias?\b/i },
  { id: 'viagem', re: /\bviage(m|ns)\b|\bturismo\b|\bdestinos?\b|\bf[ée]rias\b/i },
  { id: 'cartao', re: /\bcart[ãa]o\b|\bcart[õo]es\b|\banuidade\b/i },
  { id: 'milhas', re: /\bmilhas\b|\bpontos\b|\btransfer[êe]ncia bonificada\b|\bb[ôo]nus\b/i },
  { id: 'cashback', re: /\bcashback\b|\bdinheiro de volta\b/i },
  { id: 'varejo', re: /\bvarejo\b|\bloja\b|\bsupermercado\b|\be-?commerce\b|\bcompras?\b/i },
  { id: 'banco', re: /\bbanco\b|\bbanc[áa]ri[oa]\b|\bfintech\b|\bconta digital\b/i },
  { id: 'regulacao', re: /\bregula(ç[ãa]o|dor|mento)\b|\bprocon\b|\bjusti[çc]a\b|\blei\b|\bconsumidor\b/i },
  { id: 'dados', re: /\bdados\b|\bprivacidade\b|\blgpd\b/i },
  { id: 'tecnologia', re: /\btecnologia\b|\baplicativo\b|\bapp\b|\bdigital\b|\bintelig[êe]ncia artificial\b/i },
  { id: 'resultados', re: /\bresultados?\b|\blucro\b|\breceita\b|\bbalan[çc]o\b|\btrimestre\b|\bipo\b|\ba[çc][õo]es\b/i },
  { id: 'evento', re: /\bevento\b|\bcongresso\b|\bsummit\b|\bconfer[êe]ncia\b|\bpr[êe]mio\b/i },
];

const uniq = (xs: string[]) => [...new Set(xs)];

/** Etiquetas de uma matéria (ou de uma foto cadastrada a partir dela). */
export function imageTagsFor(a: { editoria?: string | null; headline: string; subtitulo?: string | null; resumo?: string | null; sourceId?: string | null }): string[] {
  const text = [a.headline, a.subtitulo ?? '', a.resumo ?? ''].join(' \n ');
  const tags: string[] = [];
  if (a.editoria) tags.push(`editoria:${a.editoria}`);
  for (const b of BANK_BRANDS) if (b.re.test(text)) tags.push(`marca:${b.id}`);
  for (const t of BANK_THEMES) if (t.re.test(text)) tags.push(`tema:${t.id}`);
  if (a.sourceId) tags.push(`fonte:${a.sourceId}`);
  return uniq(tags);
}

/** Endereço que não é foto de matéria: logotipo, favicon, imagem padrão do site, gráfico de rastreio. */
const NOT_A_PHOTO = /(logo|favicon|sprite|placeholder|default[-_]?(image|og|share)|og[-_]?default|blank|pixel|avatar|icon|banner|cartaz|flyer|save[-_]?the[-_]?date|key[-_]?visual)/i;

/** Normaliza o endereço para deduplicar (sem fragmento; host minúsculo). Null se não for https válido. */
export function normalizeImageUrl(u: string): string | null {
  try {
    const url = new URL(u.trim());
    if (url.protocol !== 'https:') return null;
    url.hash = '';
    url.hostname = url.hostname.toLowerCase();
    return url.toString();
  } catch { return null; }
}

/** A foto pode entrar no banco? (https, não é logotipo/padrão do site, não é do próprio portal, crédito e link presentes). */
export function bankable(img: { url: string; credit?: string | null; creditLink?: string | null }, ownHosts: readonly string[] = []): boolean {
  const n = normalizeImageUrl(img.url);
  if (!n || !img.credit?.trim() || !img.creditLink?.trim()) return false;
  const host = new URL(n).hostname;
  if (ownHosts.some((h) => host === h || host.endsWith(`.${h}`))) return false;
  return !looksLikeNonPhoto(n);
}

/** Endereço com cara de logotipo, banner, cartaz ou arte padrão do site (olha o caminho e a query, onde CDNs põem o arquivo original). */
export function looksLikeNonPhoto(url: string): boolean {
  try { const u = new URL(url); return NOT_A_PHOTO.test(decodeURIComponent(u.pathname + u.search)); } catch { return true; }
}

/** Entrada do banco a partir da imagem de uma matéria publicada pela Fábrica (registro editorial). */
export function bankEntryFromDecision(
  a: { articleId: string; editoria: Editoria | string; headline: string; subtitulo?: string | null; resumo?: string | null; image: ImageDecision },
  idOf: (url: string) => string,
  ownHosts: readonly string[] = [],
): NewBankImage | null {
  const img = a.image;
  if (img.mode !== 'source_image' || !img.basis || !bankable(img, ownHosts)) return null;
  const url = normalizeImageUrl(img.url)!;
  return {
    id: idOf(url), url, credit: img.credit.trim(), creditLink: img.creditLink.trim(), basis: img.basis, alt: img.alt?.trim() || null,
    tags: imageTagsFor({ editoria: a.editoria, headline: a.headline, subtitulo: a.subtitulo ?? null, resumo: a.resumo ?? null, sourceId: img.sourceId }),
    editoria: a.editoria, sourceId: img.sourceId, origin: 'materia', firstArticleId: a.articleId,
  };
}

const PORTAL_BASIS: Record<string, RightsBasisKind | undefined> = {
  licenca: 'license', autorizacao: 'authorization', dominio_publico: 'public_domain', excecao_validada: 'validated_exception', propria: 'authorization',
};

/**
 * Entrada do banco a partir de uma matéria do PORTAL (tabela `articles`, inclusive as publicadas à mão no Studio). Ilustração gerada e imagem
 * sem base de direito ('pendente', 'gerada_ia') ficam de fora: o banco é só de fotos com crédito e base.
 */
export function bankEntryFromPortal(
  a: { id: string; slug: string; editoria: string; titulo: string; subtitulo?: string | null; resumo?: string | null; imagem: unknown },
  idOf: (url: string) => string,
  ownHosts: readonly string[] = [],
): NewBankImage | null {
  const im = a.imagem as { url?: unknown; origem?: unknown; credito?: unknown; link?: unknown; baseDeDireito?: unknown; textoAlternativo?: unknown } | null;
  if (!im || typeof im.url !== 'string' || im.origem === 'ilustracao_gerada') return null;
  const kind = typeof im.baseDeDireito === 'string' ? PORTAL_BASIS[im.baseDeDireito] : undefined;
  const credit = typeof im.credito === 'string' ? im.credito : '';
  const link = typeof im.link === 'string' && im.link.trim() ? im.link : null;
  if (!kind || !link || !bankable({ url: im.url, credit, creditLink: link }, ownHosts)) return null;
  const url = normalizeImageUrl(im.url)!;
  return {
    id: idOf(url), url, credit: credit.trim(), creditLink: link.trim(),
    basis: { kind, reference: `banco de imagens: foto da matéria ${a.slug} (base ${String(im.baseDeDireito)})`, registeredAt: new Date(0).toISOString(), validatedBy: 'proprietario' },
    alt: typeof im.textoAlternativo === 'string' && im.textoAlternativo.trim() ? im.textoAlternativo.trim() : null,
    tags: imageTagsFor({ editoria: a.editoria, headline: a.titulo, subtitulo: a.subtitulo ?? null, resumo: a.resumo ?? null }),
    editoria: a.editoria, sourceId: null, origin: 'materia', firstArticleId: a.id,
  };
}

export interface BankPick { image: BankImage; score: number; matched: string[]; /** false = último recurso (genérica da mesma editoria) */ strong: boolean }

/** Não repete a mesma foto em matérias seguidas: uma foto usada há menos disto só volta se não houver outra. */
export const BANK_REUSE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/**
 * Escolhe a foto do banco para a matéria. Regras:
 *  - foto com marca que a matéria NÃO cita fica de fora (nunca a foto da Smiles numa matéria da Livelo);
 *  - foto de EVENTO (banner, palco, cartaz de congresso) só ilustra matéria de evento (17/12: a arte do Fórum PANROTAS foi parar numa
 *    matéria sobre a falha digital da Latam, casada só pelo tema "tecnologia");
 *  - pontos: marca em comum 5, tema VISUAL em comum 2 (avião, aeroporto, hotel...), tema abstrato 1 (tecnologia, dados, regulação,
 *    resultados, evento), mesma editoria 1, mesma fonte 1; casamento FORTE com 3 ou mais;
 *    matéria de marca só casa forte com foto genérica (sem marca) se houver tema VISUAL em comum;
 *  - sem casamento forte, último recurso: foto genérica (sem marca) da mesma editoria. Foto real da editoria vale mais que a arte padrão;
 *  - empate: a menos usada e, depois, a usada há mais tempo; foto usada nas últimas 24 h só se não houver outra.
 */
/** Temas que não dizem o que a foto mostra: sozinhos não bastam para casar uma foto genérica com a matéria. */
export const ABSTRACT_THEMES: ReadonlySet<string> = new Set(['tema:tecnologia', 'tema:dados', 'tema:regulacao', 'tema:resultados', 'tema:evento']);
const EVENT_TAG = 'tema:evento';

/** Todas as fotos que podem ilustrar a matéria, da melhor para a pior (a Fábrica tenta na ordem; a checagem de relevância pode recusar). */
export function rankBankImages(candidates: readonly BankImage[], wanted: readonly string[], now: Date = new Date()): BankPick[] {
  const want = new Set(wanted);
  const wantedBrands = wanted.filter((t) => t.startsWith('marca:'));
  const scored: BankPick[] = [];
  for (const image of candidates) {
    const brands = image.tags.filter((t) => t.startsWith('marca:'));
    if (brands.length && !brands.some((b) => want.has(b))) continue;
    if (image.tags.includes(EVENT_TAG) && !want.has(EVENT_TAG)) continue;
    const matched = image.tags.filter((t) => want.has(t));
    const score = matched.reduce((s, t) => s + (t.startsWith('marca:') ? 5 : t.startsWith('tema:') ? (ABSTRACT_THEMES.has(t) ? 1 : 2) : 1), 0);
    const visualTheme = matched.some((t) => t.startsWith('tema:') && !ABSTRACT_THEMES.has(t));
    const strong = score >= 3 && !(wantedBrands.length && !brands.length && !visualTheme);
    const sameEditoria = !brands.length && matched.some((t) => t.startsWith('editoria:'));
    if (strong || sameEditoria) scored.push({ image, score, matched, strong });
  }
  const recent = (p: BankPick) => (p.image.lastUsedAt ? now.getTime() - Date.parse(p.image.lastUsedAt) < BANK_REUSE_COOLDOWN_MS : false);
  scored.sort((a, b) =>
    Number(b.strong) - Number(a.strong)
    || Number(recent(a)) - Number(recent(b))
    || b.score - a.score
    || a.image.useCount - b.image.useCount
    || (a.image.lastUsedAt ? Date.parse(a.image.lastUsedAt) : 0) - (b.image.lastUsedAt ? Date.parse(b.image.lastUsedAt) : 0)
    || a.image.id.localeCompare(b.image.id));
  return scored;
}

export function pickBankImage(candidates: readonly BankImage[], wanted: readonly string[], now: Date = new Date()): BankPick | null {
  return rankBankImages(candidates, wanted, now)[0] ?? null;
}

/** Decisão de imagem da matéria a partir da foto do banco: mesmo crédito, link e base de direito da origem; texto alternativo neutro. */
export function bankImageDecision(img: BankImage): Extract<ImageDecision, { mode: 'source_image' }> {
  return {
    mode: 'source_image', sourceId: img.sourceId ?? 'banco-de-imagens', url: img.url, credit: img.credit, creditLink: img.creditLink,
    basis: { ...img.basis }, alt: `Imagem de arquivo (${img.credit})`,
  };
}

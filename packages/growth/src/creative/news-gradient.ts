import type { Article, CreativeAsset } from '../types';
import { CONTEXT_SVG, LOGO_WHITE_SVG } from './assets.data';
import { CreativeRefusal, TOKENS, contextKeyFor } from './post';
import { font, measure, textPath, wrap } from './type-paths';

// Template T01 "News gradient" (baseline Social Growth §4): card de notícia geral para o post de imagem do LinkedIn.
// Foto ocupando 54% da arte (dentro dos 50–55% pedidos), degradê teal sobre a base da foto, editoria, manchete (título da matéria),
// subtítulo opcional, assinatura (logo + "Redação Loyalty News") e crédito da imagem. Por código, a partir do brandkit (cores, Inter
// em curvas, logo e ilustrações de contexto). SEM geração de imagem: a foto é a da própria matéria (com base de direito e crédito) ou,
// sem ela, a ilustração de contexto do brandkit, identificada como "ILUSTRAÇÃO CONCEITUAL". Nunca foto de terceiro sem base.
//
// Saída 1080×1350 (4:5, `vertical` do brandkit): formato de feed do LinkedIn que o envio de mídia do mLabs aceita como PNG (o
// rasterizador aceita até 4096 px; o limite de bytes do envio é 5 MB). Área segura de 72 px. Determinístico: mesma entrada (incluindo os
// mesmos bytes da foto já recortada) = mesmo SVG, byte a byte. Todo texto fica sobre fundo sólido teal/carvão (contraste ≥ 9:1) ou numa
// etiqueta opaca (crédito, ≥ 9:1); a manchete NUNCA é cortada com reticências e o subtítulo só entra se couber inteiro.
// Este módulo é puro (sem rede, sem sharp): a foto chega pronta, como data URI, recortada no tamanho de `T01_PHOTO_BOX`
// (ver `pipeline/article-photo.ts`, só Node).

export const T01_TEMPLATE = 'T01' as const;
export const T01_WIDTH = TOKENS.social.vertical[0];
export const T01_HEIGHT = TOKENS.social.vertical[1];
/** Área da foto: largura total, 54% da altura. O carregador de foto recorta exatamente neste tamanho. */
export const T01_PHOTO_BOX = Object.freeze({ width: T01_WIDTH, height: Math.round(T01_HEIGHT * 0.54) });
export const T01_SIGNATURE = 'Redação Loyalty News';
export const T01_ILLUSTRATION_TAG = 'ILUSTRAÇÃO CONCEITUAL';
/** Teto da foto embutida (data URI). Acima disso, recusa (o PNG final passaria do limite do envio). */
export const T01_MAX_PHOTO_URI = 3_000_000;

/** Foto da matéria já recortada para `T01_PHOTO_BOX` (JPEG ou PNG em base64). */
export interface T01Photo {
  dataUri: string;
  width: number;
  height: number;
  /** Crédito exibido como "Foto: <crédito>". Obrigatório: foto de terceiro sem crédito não entra. */
  credit: string;
}

export interface NewsGradientOptions {
  /** Sem foto: ilustração de contexto da editoria (brandkit), identificada como conceitual. */
  photo?: T01Photo;
  /** Manchete; padrão = título da matéria. Nunca é encurtada. */
  headline?: string;
  /** Subtítulo opcional (ex.: 1–2 frases do resumo). Só entra se couber INTEIRO (até 3 linhas); senão é omitido, nunca cortado. */
  deck?: string;
}

const W = T01_WIDTH;
const H = T01_HEIGHT;
const PH = T01_PHOTO_BOX.height;
const M = TOKENS.social.safe_area; // 72 px em 1080
const C = TOKENS.colors;
const HEAD_MAX = 68;
const HEAD_MIN = 40;
const HEAD_LINES = 5;
const HEAD_TRACK = -20;
const LEAD = 1.14;
const DECK_SIZE = 28;
const DECK_LEAD = Math.round(DECK_SIZE * 1.4);
const DECK_LINES = 3;
const PILL_H = 52;
const PILL_SIZE = 22;
const LOGO_W = 220;
const LOGO_H = Math.round((LOGO_W * 132) / 606);
const SIG_SIZE = 24;
const BADGE_OPACITY = 0.86;
const MOCK_RED = '#b3261e';
const DATA_URI_RE = /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inner = (svg: string): string => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

/** Normaliza e recusa glifo que a Inter não cobre (sairia o "quadradinho"). */
function clean(text: string, what: string): string {
  const t = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  const f = font(400);
  for (const ch of t) {
    if (ch === ' ') continue;
    if (f.charToGlyph(ch).index === 0) throw new CreativeRefusal('glifo_ausente', `${what} tem o caractere "${ch}" (U+${ch.codePointAt(0)!.toString(16).toUpperCase()}), que a fonte do criativo não cobre`);
  }
  return t;
}

/** Rótulo da editoria no card: sem a sigla de IA do nome da editoria de tecnologia (decisão do Founder: nada de IA no post público). */
export function t01EditoriaLabel(nome: string): string {
  return nome.replace(/\s*&\s*(?:IA|AI)\s*$/i, '').trim().toUpperCase();
}

interface Fit {
  size: number;
  lines: string[];
  lead: number;
  deckLines: string[];
}

/** Maior manchete que cabe; o subtítulo só entra inteiro. Nunca reticências. */
function fit(headline: string, deck: string, width: number, avail: number): Fit {
  const attempt = (deckLines: string[]): Fit | null => {
    const deckH = deckLines.length ? 24 + DECK_LEAD * deckLines.length : 0;
    for (let size = HEAD_MAX; size >= HEAD_MIN; size -= 2) {
      const lines = wrap(headline, size, width, { weight: 700, tracking: HEAD_TRACK });
      if (lines.length > HEAD_LINES) continue;
      if (lines.some((l) => measure(l, size, { weight: 700, tracking: HEAD_TRACK }) > width + 0.5)) continue;
      const lead = Math.round(size * LEAD);
      const total = Math.round(size * 0.8) + lead * (lines.length - 1) + Math.round(size * 0.22) + deckH;
      if (total <= avail) return { size, lines, lead, deckLines };
    }
    return null;
  };
  let deckLines = deck ? wrap(deck, DECK_SIZE, width, { weight: 400 }) : [];
  if (deckLines.length > DECK_LINES || deckLines.some((l) => measure(l, DECK_SIZE, { weight: 400 }) > width + 0.5)) deckLines = [];
  const f = (deckLines.length ? attempt(deckLines) : null) ?? attempt([]);
  if (!f) throw new CreativeRefusal('manchete_longa', `"${headline.slice(0, 50)}" não cabe em ${HEAD_LINES} linhas com corpo ≥ ${HEAD_MIN}px`);
  return f;
}

/** Etiqueta opaca (carvão) com texto branco, alinhada pela direita em `right`. Diminui o corpo até caber; não cabendo, recusa. */
function badge(label: string, right: number, top: number, maxW: number, rule: string): string {
  for (let size = 20; size >= 14; size -= 2) {
    const tw = measure(label, size, { weight: 600, tracking: 20 });
    const w = Math.round(tw + 28);
    if (w > maxW) continue;
    const h = Math.round(size * 2.2);
    const x = right - w;
    return `<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="4" fill="${C.black}" fill-opacity="${BADGE_OPACITY}"/>${textPath(label, x + 14, top + Math.round(h / 2 + size * 0.36), size, { weight: 600, tracking: 20, fill: C.white })}`;
  }
  throw new CreativeRefusal(rule, `"${label.slice(0, 60)}" não cabe na largura da arte`);
}

function assertPhoto(p: T01Photo): string {
  if (p.width !== T01_PHOTO_BOX.width || p.height !== T01_PHOTO_BOX.height) throw new CreativeRefusal('foto_fora_do_recorte', `foto ${p.width}×${p.height}, esperado ${T01_PHOTO_BOX.width}×${T01_PHOTO_BOX.height}`);
  if (typeof p.dataUri !== 'string' || p.dataUri.length > T01_MAX_PHOTO_URI || !DATA_URI_RE.test(p.dataUri)) throw new CreativeRefusal('foto_invalida', 'a foto precisa vir como data URI JPEG/PNG em base64, dentro do teto');
  const credit = clean(p.credit ?? '', 'o crédito da foto');
  if (!credit) throw new CreativeRefusal('foto_sem_credito', 'foto de terceiro sem crédito não entra no card');
  return credit;
}

/** Card T01 "News gradient" em SVG (texto em curvas, sem <text>) + prévia HTML. Formato `vertical` 1080×1350. */
export function renderNewsGradientCard(article: Article, opts: NewsGradientOptions = {}): CreativeAsset {
  const headline = clean(opts.headline ?? article.title, 'a manchete');
  if (!headline) throw new CreativeRefusal('sem_manchete', 'título vazio');
  const deck = clean(opts.deck ?? '', 'o subtítulo');
  const editoria = clean(t01EditoriaLabel(article.editoria), 'a editoria');
  if (!editoria) throw new CreativeRefusal('sem_editoria', 'editoria vazia');
  const key = contextKeyFor(article.editoria);
  const credit = opts.photo ? assertPhoto(opts.photo) : null;

  const pillY = PH - Math.round(PILL_H / 2);
  const headTop = pillY + PILL_H + 40;
  const logoY = H - M - LOGO_H;
  const ruleY = logoY - 32;
  const textW = W - M * 2;
  const f = fit(headline, deck, textW, ruleY - 36 - headTop);

  const creditLabel = credit ? `Foto: ${credit}` : article.mock ? 'MOCK · EXEMPLO · ILUSTRAÇÃO' : T01_ILLUSTRATION_TAG;
  const alt = `Card da Loyalty News, editoria ${editoria.toLowerCase()}: ${headline}.${f.deckLines.length ? ` ${deck}` : ''} ${credit ? `Foto: ${credit}.` : 'Ilustração conceitual.'}${article.mock ? ' Exemplo de demonstração.' : ''}`;

  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(headline)}" data-brand-status="${esc(TOKENS.status)}" data-brand-version="${esc(TOKENS.brand_version)}" data-kind="noticia-foto" data-template="${T01_TEMPLATE}" data-format="vertical" data-context="${key}" data-photo="${credit ? 'fonte' : 'ilustracao'}">`);
  parts.push(`<title>${esc(headline)}</title><desc>${esc(alt)}</desc>`);
  parts.push(
    `<defs><linearGradient id="t01-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="${(PH / H).toFixed(4)}" stop-color="${C.primary}"/><stop offset="1" stop-color="${C.black}"/></linearGradient>`
    + `<linearGradient id="t01-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.40" stop-color="${C.primary}" stop-opacity="0"/><stop offset="0.78" stop-color="${C.primary}" stop-opacity="0.74"/><stop offset="1" stop-color="${C.primary}"/></linearGradient>`
    + `<linearGradient id="t01-tint" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.secondary}" stop-opacity="0.22"/><stop offset="0.6" stop-color="${C.secondary}" stop-opacity="0"/></linearGradient></defs>`,
  );
  parts.push(`<rect width="${W}" height="${H}" fill="url(#t01-bg)"/>`);
  if (opts.photo) parts.push(`<image href="${opts.photo.dataUri}" x="0" y="0" width="${W}" height="${PH}" preserveAspectRatio="xMidYMid slice"/>`);
  else parts.push(`<svg x="0" y="0" width="${W}" height="${PH}" viewBox="0 0 1080 640" preserveAspectRatio="xMidYMid slice">${inner(CONTEXT_SVG[key])}</svg>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${PH}" fill="url(#t01-tint)"/><rect x="0" y="0" width="${W}" height="${PH + 1}" fill="url(#t01-fade)"/>`);
  parts.push(badge(creditLabel, W - M, M, textW, credit ? 'credito_longo' : 'etiqueta_longa'));

  // editoria: pílula menta (texto teal, contraste ~10:1) na divisa entre foto e base
  const pillW = Math.round(measure(editoria, PILL_SIZE, { weight: 700, tracking: 120 }) + 52);
  if (pillW > textW) throw new CreativeRefusal('editoria_longa', editoria);
  parts.push(`<rect x="${M}" y="${pillY}" width="${pillW}" height="${PILL_H}" rx="${PILL_H / 2}" fill="${C.mint}"/>${textPath(editoria, M + 26, pillY + Math.round(PILL_H / 2 + PILL_SIZE * 0.36), PILL_SIZE, { weight: 700, tracking: 120, fill: C.primary })}`);

  const firstBase = headTop + Math.round(f.size * 0.8);
  f.lines.forEach((ln, i) => parts.push(textPath(ln, M, firstBase + i * f.lead, f.size, { weight: 700, tracking: HEAD_TRACK, fill: C.white })));
  if (f.deckLines.length) {
    const deckFirst = firstBase + (f.lines.length - 1) * f.lead + Math.round(f.size * 0.22) + 24 + Math.round(DECK_SIZE * 0.8);
    f.deckLines.forEach((ln, i) => parts.push(textPath(ln, M, deckFirst + i * DECK_LEAD, DECK_SIZE, { weight: 400, fill: C.mint })));
  }

  // assinatura: fio verde, logo branco e "Redação Loyalty News"
  parts.push(`<rect x="${M}" y="${ruleY}" width="${textW}" height="2" fill="${C.secondary}"/>`);
  parts.push(`<svg x="${M}" y="${logoY}" width="${LOGO_W}" height="${LOGO_H}" viewBox="0 0 606 132">${inner(LOGO_WHITE_SVG)}</svg>`);
  parts.push(textPath(T01_SIGNATURE, W - M, logoY + LOGO_H - Math.round(LOGO_H * 0.2), SIG_SIZE, { weight: 600, fill: C.mint, anchor: 'end' }));
  if (article.mock) {
    const label = 'MOCK — NÃO PUBLICAR';
    const w = Math.round(measure(label, 24, { weight: 700 }) + 36);
    parts.push(`<rect x="0" y="${H - 56}" width="${w}" height="56" fill="${MOCK_RED}"/>${textPath(label, 18, H - Math.round(28 - 24 * 0.36), 24, { weight: 700, fill: C.white })}`);
  }
  parts.push('</svg>');
  const svg = parts.join('');
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(headline)} — ${T01_TEMPLATE} News gradient</title><body style="margin:0;background:#e8eeeb;display:flex;justify-content:center;padding:24px"><div style="max-width:${W}px;width:100%">${svg}<p style="font:12px Inter,Arial,sans-serif;color:#456560">Brandkit ${esc(TOKENS.brand_version)} — status: ${esc(TOKENS.status)} · ${T01_TEMPLATE}${article.mock ? ' · MOCK' : ''}</p></div></body></html>`;
  return { format: 'vertical', width: W, height: H, svg, html, contextKey: key, brandStatus: TOKENS.status, mock: Boolean(article.mock) };
}

/** Razão de contraste WCAG entre duas cores #RRGGBB. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string): number => {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

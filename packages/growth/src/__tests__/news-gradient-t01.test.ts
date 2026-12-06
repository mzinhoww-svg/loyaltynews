// Template T01 "News gradient" (card de notícia do post de imagem do LinkedIn). Só dados MOCK e uma "foto" sintética desenhada por código.
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { TOKENS } from '../creative/post';
import {
  contrastRatio, renderNewsGradientCard, T01_HEIGHT, T01_ILLUSTRATION_TAG, T01_PHOTO_BOX, T01_SIGNATURE, T01_WIDTH, t01EditoriaLabel, type T01Photo,
} from '../creative/news-gradient';
import { rasterizeCreative, rasterPixelSha256 } from '../creative/raster';
import { cropPhotoForT01 } from '../pipeline/article-photo';
import type { Article } from '../types';

const ARTICLE: Article = {
  id: 'MOCK-T01', title: 'Programa Exemplo amplia parceria com rede de varejo fictícia', editoria: 'Programas de Fidelidade',
  url: 'https://www.loyaltynews.com.br/noticia/mock-t01', facts: [], gatesPassed: true, mock: false,
};

async function syntheticPhoto(w = 1600, h = 1000, credit = 'Divulgação/Programa Exemplo'): Promise<T01Photo> {
  const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#7fb6d9"/><rect y="${Math.round(h * 0.7)}" width="${w}" height="${Math.round(h * 0.3)}" fill="#5b7f6a"/><circle cx="${Math.round(w * 0.7)}" cy="${Math.round(h * 0.3)}" r="${Math.round(h * 0.12)}" fill="#fff3c4"/></svg>`;
  const jpg = await sharp(Buffer.from(scene)).jpeg({ quality: 90 }).toBuffer();
  return cropPhotoForT01(new Uint8Array(jpg), credit);
}

describe('T01 News gradient: layout e determinismo', () => {
  test('formato 4:5 (1080×1350), foto em 54% da arte, área segura de 72 px', () => {
    assert.equal(T01_WIDTH, 1080);
    assert.equal(T01_HEIGHT, 1350);
    assert.deepEqual({ ...T01_PHOTO_BOX }, { width: 1080, height: 729 });
    const share = T01_PHOTO_BOX.height / T01_HEIGHT;
    assert.ok(share >= 0.5 && share <= 0.55, String(share));
    assert.equal(TOKENS.social.safe_area, 72);
  });

  test('com foto: mesma entrada = mesmo SVG (byte a byte) e mesmos pixels; crédito "Foto:" presente; sem <text>', async () => {
    const photo = await syntheticPhoto();
    const again = await syntheticPhoto();
    assert.equal(photo.dataUri, again.dataUri, 'o recorte é determinístico');
    const a = renderNewsGradientCard(ARTICLE, { photo, deck: 'O programa mudou a regra de acúmulo.' });
    const b = renderNewsGradientCard(ARTICLE, { photo: again, deck: 'O programa mudou a regra de acúmulo.' });
    assert.equal(a.svg, b.svg);
    assert.equal(a.format, 'vertical');
    assert.equal(a.width, 1080);
    assert.equal(a.height, 1350);
    assert.equal(a.brandStatus, 'approved');
    assert.match(a.svg, /data-template="T01"/);
    assert.match(a.svg, /data-photo="fonte"/);
    assert.match(a.svg, /<image href="data:image\/jpeg;base64,/);
    assert.doesNotMatch(a.svg, /<text[\s>]/);
    assert.match(a.svg, /<desc>[^<]*Foto: Divulgação\/Programa Exemplo\.<\/desc>/);
    assert.ok(!a.svg.includes(T01_ILLUSTRATION_TAG));
    const [ra, rb] = await Promise.all([rasterizeCreative(a), rasterizeCreative(b)]);
    assert.equal(ra.width, 1080);
    assert.equal(ra.height, 1350);
    assert.equal(await rasterPixelSha256(ra.png), await rasterPixelSha256(rb.png));
    assert.ok(ra.sizeBytes < 5 * 1024 * 1024, `${ra.sizeBytes} bytes`);
    assert.match(ra.filename, /^ln-noticia-foto-.*-1080x1350-[0-9a-f]{8}\.png$/);
    // a foto aparece de fato no topo (pixel do céu sintético, não o teal de fundo)
    const { data } = await sharp(Buffer.from(ra.png)).raw().toBuffer({ resolveWithObject: true });
    const px = (x: number, y: number): [number, number, number] => [data[(y * 1080 + x) * 3]!, data[(y * 1080 + x) * 3 + 1]!, data[(y * 1080 + x) * 3 + 2]!];
    const [r, g, bl] = px(40, 200);
    assert.ok(bl > 150 && r < 160 && g > 120, `pixel da foto ${r},${g},${bl}`);
    // base do card: teal/carvão sólido
    const [r2, g2, b2] = px(1060, 1340);
    assert.ok(r2 < 40 && g2 < 60 && b2 < 60, `base ${r2},${g2},${b2}`);
  });

  test('sem foto aprovada: ilustração de contexto da marca no mesmo layout, identificada como conceitual', async () => {
    const c = renderNewsGradientCard(ARTICLE);
    assert.match(c.svg, /data-photo="ilustracao"/);
    assert.doesNotMatch(c.svg, /<image /);
    assert.match(c.svg, /<desc>[^<]*Ilustração conceitual\.<\/desc>/);
    assert.equal(c.contextKey, 'retail');
    assert.equal(renderNewsGradientCard(ARTICLE).svg, c.svg);
    const r = await rasterizeCreative(c);
    assert.equal(r.width * r.height, 1080 * 1350);
  });

  test('manchete longa: quebra e reduz o corpo, NUNCA reticências; subtítulo só entra inteiro', () => {
    const long = 'Programa Exemplo anuncia nova parceria com rede de varejo fictícia, muda a regra de acúmulo de pontos e amplia a validade para clientes';
    const c = renderNewsGradientCard({ ...ARTICLE, title: long }, { deck: 'Primeira frase curta do resumo. Segunda frase curta.' });
    assert.ok(!c.svg.includes('…'));
    assert.ok(!c.svg.includes('...'));
    assert.match(c.svg, new RegExp(`<title>${long}</title>`));
    const hugeDeck = Array.from({ length: 40 }, (_, i) => `palavra${i}`).join(' ');
    const d = renderNewsGradientCard(ARTICLE, { deck: hugeDeck });
    assert.ok(!d.svg.includes('…'));
    assert.ok(!d.svg.includes(hugeDeck), 'subtítulo que não cabe é omitido, não cortado');
    const ok = renderNewsGradientCard(ARTICLE, { deck: 'O programa mudou a regra.' });
    assert.ok(ok.svg.includes('O programa mudou a regra.'), 'subtítulo que cabe vai no texto alternativo');
  });

  test('assinatura e editoria; rótulo da editoria de tecnologia sem a sigla de IA', () => {
    const c = renderNewsGradientCard({ ...ARTICLE, editoria: 'LoyaltyTech & IA' });
    assert.equal(t01EditoriaLabel('LoyaltyTech & IA'), 'LOYALTYTECH');
    assert.equal(t01EditoriaLabel('Programas de Fidelidade'), 'PROGRAMAS DE FIDELIDADE');
    assert.doesNotMatch(c.svg.replace(/<path[^>]*>/g, ''), /\bIA\b/);
    assert.equal(T01_SIGNATURE, 'Redação Loyalty News');
  });

  test('contraste ≥ 4,5:1 em todo texto (sobre fundo sólido ou etiqueta opaca)', () => {
    const c = TOKENS.colors;
    assert.ok(contrastRatio(c.white, c.primary) >= 4.5); // manchete
    assert.ok(contrastRatio(c.white, c.black) >= 4.5); // manchete no fim do degradê
    assert.ok(contrastRatio(c.mint, c.primary) >= 4.5); // subtítulo e assinatura
    assert.ok(contrastRatio(c.mint, c.black) >= 4.5);
    assert.ok(contrastRatio(c.primary, c.mint) >= 4.5); // pílula da editoria
    // etiqueta de crédito: carvão a 86% sobre o pior caso (foto branca) → fundo efetivo
    const mix = Math.round(0.14 * 255 + 0.86 * 0x10).toString(16).padStart(2, '0');
    const mixG = Math.round(0.14 * 255 + 0.86 * 0x1c).toString(16).padStart(2, '0');
    assert.ok(contrastRatio(c.white, `#${mix}${mixG}${mixG}`) >= 4.5);
  });
});

describe('T01: recusas', () => {
  test('foto fora do recorte, URL externa, data URI inválido ou sem crédito → recusa', async () => {
    const good = await syntheticPhoto();
    const cases: [Partial<T01Photo>, string][] = [
      [{ width: 1080, height: 600 }, 'foto_fora_do_recorte'],
      [{ dataUri: 'https://fonte.com.br/foto.jpg' }, 'foto_invalida'],
      [{ dataUri: 'data:image/svg+xml;base64,PHN2Zz4=' }, 'foto_invalida'],
      [{ dataUri: 'data:image/jpeg;base64,"/><script>' }, 'foto_invalida'],
      [{ credit: '  ' }, 'foto_sem_credito'],
    ];
    for (const [over, rule] of cases) {
      assert.throws(() => renderNewsGradientCard(ARTICLE, { photo: { ...good, ...over } }), (e: Error & { rule?: string }) => e.rule === rule, rule);
    }
  });

  test('manchete que não cabe nem no menor corpo, glifo ausente e crédito longo demais → recusa (quem chama cai no plano B)', async () => {
    const giant = Array.from({ length: 60 }, () => 'Manchete').join(' ');
    assert.throws(() => renderNewsGradientCard({ ...ARTICLE, title: giant }), (e: Error & { rule?: string }) => e.rule === 'manchete_longa');
    assert.throws(() => renderNewsGradientCard({ ...ARTICLE, title: 'Manchete com emoji 🚀' }), (e: Error & { rule?: string }) => e.rule === 'glifo_ausente');
    const photo = await syntheticPhoto(1600, 1000, 'Crédito '.repeat(30));
    assert.throws(() => renderNewsGradientCard(ARTICLE, { photo }), (e: Error & { rule?: string }) => e.rule === 'credito_longo');
  });
});

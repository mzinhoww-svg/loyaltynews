/**
 * Tipo e dimensões de uma imagem raster pelo CONTEÚDO (cabeçalho do arquivo), sem decodificar: PNG (IHDR), JPEG (SOFn) e WebP
 * (VP8, VP8L, VP8X). São os formatos que a biblioteca de mídia aceita (apps/web/app/api/_lib/midia.ts, `sniff`), menos GIF.
 */
export type RasterMime = 'image/png' | 'image/jpeg' | 'image/webp';
export interface RasterInfo { mime: RasterMime; width: number; height: number }

const ascii = (b: Uint8Array, off: number, s: string): boolean => [...s].every((ch, i) => b[off + i] === ch.charCodeAt(0));

export function rasterInfo(b: Uint8Array): RasterInfo | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // PNG: assinatura de 8 bytes e o primeiro bloco é IHDR (largura e altura big-endian)
  if (b.length >= 24 && b[0] === 0x89 && ascii(b, 1, 'PNG') && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a && ascii(b, 12, 'IHDR')) {
    return ok('image/png', dv.getUint32(16), dv.getUint32(20));
  }
  // JPEG: percorre os segmentos até um SOFn (exceto DHT C4, JPG C8 e DAC CC)
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      if (marker === 0xff) { i += 1; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = dv.getUint16(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return ok('image/jpeg', dv.getUint16(i + 7), dv.getUint16(i + 5));
      }
      if (len < 2) return null;
      i += 2 + len;
    }
    return null;
  }
  // WebP: RIFF....WEBP + bloco VP8 / VP8L / VP8X
  if (b.length >= 30 && ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')) {
    if (ascii(b, 12, 'VP8 ')) return ok('image/webp', dv.getUint16(26, true) & 0x3fff, dv.getUint16(28, true) & 0x3fff);
    if (ascii(b, 12, 'VP8L')) {
      const bits = dv.getUint32(21, true);
      return ok('image/webp', (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (ascii(b, 12, 'VP8X')) {
      const w = 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16));
      const h = 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16));
      return ok('image/webp', w, h);
    }
  }
  return null;
}

function ok(mime: RasterMime, width: number, height: number): RasterInfo | null {
  return width > 0 && height > 0 ? { mime, width, height } : null;
}

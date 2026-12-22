import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getArticle = vi.fn();
const baixar = vi.fn();
vi.mock('../app/(portal)/_lib/source', () => ({ getSource: () => ({ getArticle }) }));
vi.mock('@ln/growth/article-photo', async (orig) => ({ ...(await orig<typeof import('@ln/growth/article-photo')>()), fetchPhotoBytes: baixar }));

import { GET } from '../app/og/foto/[slug]/route';

const pedir = () => GET(new Request('https://x.test/og/foto/a'), { params: Promise.resolve({ slug: 'a' }) });
const SRC = 'https://cdn.example/foto.jpg';

describe('/og/foto/[slug]', () => {
  beforeEach(() => { getArticle.mockReset(); baixar.mockReset(); });

  it('devolve a foto da matéria em JPEG 1200×630', async () => {
    getArticle.mockResolvedValue({ article: { image: { src: SRC } } });
    baixar.mockResolvedValue(await sharp({ create: { width: 800, height: 800, channels: 3, background: '#336699' } }).png().toBuffer());
    const r = await pedir();
    expect(r.status).toBe(200);
    const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    expect([m.format, m.width, m.height]).toEqual(['jpeg', 1200, 630]);
    expect(baixar).toHaveBeenCalledWith(SRC);
  });

  it('foto que não abre segue para o endereço original', async () => {
    getArticle.mockResolvedValue({ article: { image: { src: SRC } } });
    baixar.mockRejectedValue(new Error('403'));
    const r = await pedir();
    expect([r.status, r.headers.get('location')]).toEqual([302, SRC]);
  });

  it('matéria sem foto de outro site: 404, sem buscar nada', async () => {
    getArticle.mockResolvedValue({ article: { image: null } });
    expect((await pedir()).status).toBe(404);
    expect(baixar).not.toHaveBeenCalled();
  });
});

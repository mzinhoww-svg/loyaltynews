// Carregador da foto da matéria (card T01): anti-SSRF, limites e recorte. SEM rede: resolvedor e GET falsos, imagem sintética.
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  assertPhotoUrl, cropPhotoForT01, fetchPhotoBytes, isPublicAddress, loadArticlePhoto, PhotoRefusal, type PinnedGet, type ResolvedAddress,
} from '../pipeline/article-photo';
import { T01_PHOTO_BOX } from '../creative/news-gradient';

const PUBLIC: ResolvedAddress[] = [{ address: '93.184.216.34', family: 4 }];
const jpeg = async (w: number, h: number) => new Uint8Array(await sharp({ create: { width: w, height: h, channels: 3, background: { r: 120, g: 160, b: 200 } } }).jpeg().toBuffer());
const refused = (reason: string) => (e: unknown) => e instanceof PhotoRefusal && e.reason === reason;

describe('anti-SSRF', () => {
  test('forma da URL: só https:443, sem credencial, sem host local ou IP literal', () => {
    for (const bad of ['http://fonte.com.br/a.jpg', 'ftp://fonte.com.br/a.jpg', 'https://u:p@fonte.com.br/a.jpg', 'https://fonte.com.br:8443/a.jpg', 'nada']) {
      assert.throws(() => assertPhotoUrl(bad), refused('url_invalida'), bad);
    }
    for (const bad of ['https://localhost/a.jpg', 'https://127.0.0.1/a.jpg', 'https://[::1]/a.jpg', 'https://169.254.169.254/latest', 'https://servico.internal/a.jpg', 'https://2130706433/a.jpg', 'https://intranet/a.jpg', 'https://foto.example/a.jpg']) {
      assert.throws(() => assertPhotoUrl(bad), refused('host_privado'), bad);
    }
    assert.equal(assertPhotoUrl('https://www.fonte.com.br/og.jpg').hostname, 'www.fonte.com.br');
  });

  test('IP público × reservado (v4, v6, mapeado)', () => {
    for (const ok of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) assert.equal(isPublicAddress(ok), true, ok);
    for (const bad of ['10.0.0.1', '127.0.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:10.0.0.1', '2001:db8::1', '64:ff9b::a00:1', 'nao-e-ip']) {
      assert.equal(isPublicAddress(bad), false, bad);
    }
  });

  test('host que resolve para IP privado: nenhuma conexão é aberta', async () => {
    let gets = 0;
    const get: PinnedGet = async () => {
      gets++;
      return { status: 200, headers: { 'content-type': 'image/jpeg' }, body: await jpeg(800, 600) };
    };
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/og.jpg', { resolve: async () => [{ address: '10.1.2.3', family: 4 }], get }), refused('ip_nao_publico'));
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/og.jpg', { resolve: async () => [...PUBLIC, { address: '127.0.0.1', family: 4 }], get }), refused('ip_nao_publico'));
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/og.jpg', { resolve: async () => { throw new Error('nx'); }, get }), refused('dns_falhou'));
    assert.equal(gets, 0);
  });

  test('redirecionamento: cada salto é revalidado (http e host interno recusados); conecta no IP validado', async () => {
    const seen: string[] = [];
    const hops: Record<string, string> = {
      'https://www.fonte.com.br/og.jpg': 'https://cdn.fonte.com.br/og.jpg',
      'https://cdn.fonte.com.br/og.jpg': 'http://cdn.fonte.com.br/og.jpg',
    };
    const get: PinnedGet = async (u, pinned) => {
      seen.push(`${u.toString()}@${pinned.address}`);
      const to = hops[u.toString()];
      if (to) return { status: 302, headers: { location: to } as Record<string, string>, body: new Uint8Array() };
      return { status: 200, headers: { 'content-type': 'image/jpeg' } as Record<string, string>, body: await jpeg(800, 600) };
    };
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/og.jpg', { resolve: async () => PUBLIC, get }), refused('url_invalida'));
    assert.deepEqual(seen, ['https://www.fonte.com.br/og.jpg@93.184.216.34', 'https://cdn.fonte.com.br/og.jpg@93.184.216.34']);
    hops['https://cdn.fonte.com.br/og.jpg'] = 'https://metadata.internal/x';
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/og.jpg', { resolve: async () => PUBLIC, get }), refused('host_privado'));
    hops['https://cdn.fonte.com.br/og.jpg'] = 'https://cdn.fonte.com.br/og.jpg'; // laço
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/og.jpg', { resolve: async () => PUBLIC, get }), refused('redirecionamentos'));
  });

  test('tipo, tamanho, HTTP e prazo', async () => {
    const reply = (status: number, type: string, body: Uint8Array): PinnedGet => async () => ({ status, headers: { 'content-type': type }, body });
    const img = await jpeg(800, 600);
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/a', { resolve: async () => PUBLIC, get: reply(200, 'text/html', img) }), refused('tipo_nao_imagem'));
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/a', { resolve: async () => PUBLIC, get: reply(200, 'image/svg+xml', img) }), refused('tipo_nao_imagem'));
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/a', { resolve: async () => PUBLIC, get: reply(404, 'image/jpeg', img) }), refused('http'));
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/a', { resolve: async () => PUBLIC, get: reply(200, 'image/jpeg', img), maxBytes: 100 }), refused('grande_demais'));
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/a', { resolve: async () => PUBLIC, get: async () => { throw new Error('reset'); } }), refused('rede'));
    await assert.rejects(() => fetchPhotoBytes('https://www.fonte.com.br/a', { resolve: async () => PUBLIC, get: reply(200, 'image/jpeg', img), timeoutMs: -1 }), refused('tempo_esgotado'));
    assert.equal((await fetchPhotoBytes('https://www.fonte.com.br/a', { resolve: async () => PUBLIC, get: reply(200, 'image/jpeg; charset=binary', img) })).byteLength, img.byteLength);
  });
});

describe('recorte para o T01', () => {
  test('cover no tamanho exato da área de foto, JPEG, determinístico', async () => {
    const src = await jpeg(1920, 1080);
    const a = await cropPhotoForT01(src, 'Divulgação/Fonte');
    const b = await cropPhotoForT01(src, 'Divulgação/Fonte');
    assert.equal(a.dataUri, b.dataUri);
    assert.equal(a.width, T01_PHOTO_BOX.width);
    assert.equal(a.height, T01_PHOTO_BOX.height);
    assert.equal(a.credit, 'Divulgação/Fonte');
    const meta = await sharp(Buffer.from(a.dataUri.split(',')[1]!, 'base64')).metadata();
    assert.equal(meta.format, 'jpeg');
    assert.equal(meta.width, 1080);
    assert.equal(meta.height, 729);
  });

  test('recusa: imagem pequena, bytes que não são imagem, sem crédito', async () => {
    const small = await jpeg(400, 300);
    await assert.rejects(() => cropPhotoForT01(small, 'Fonte'), refused('foto_pequena'));
    await assert.rejects(() => cropPhotoForT01(new TextEncoder().encode('<html>não é imagem</html>'), 'Fonte'), refused('formato_invalido'));
    const big = await jpeg(1200, 800);
    await assert.rejects(() => cropPhotoForT01(big, ' '), refused('sem_credito'));
    let gets = 0;
    await assert.rejects(() => loadArticlePhoto('https://www.fonte.com.br/og.jpg', '', { resolve: async () => PUBLIC, get: async () => { gets++; throw new Error('x'); } }), refused('sem_credito'));
    assert.equal(gets, 0);
  });

  test('busca + recorte de ponta a ponta (rede falsa)', async () => {
    const body = await jpeg(1600, 900);
    const p = await loadArticlePhoto('https://www.fonte.com.br/og.jpg', 'Divulgação/Fonte', { resolve: async () => PUBLIC, get: async () => ({ status: 200, headers: { 'content-type': 'image/jpeg' }, body }) });
    assert.match(p.dataUri, /^data:image\/jpeg;base64,/);
  });
});

// DP-119: imagem de divulgação declarada pela página oficial (og:image), só fonte primária, crédito e link registrados.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ogImage, parseHtml } from '../collector/parse';
import { decideImage, DP119_BASIS, DP126_BASIS } from '../rules/rules';
import type { Source } from '../types';

const fonte = (kind: Source['kind'], imageRights: Source['imageRights'] = null): Source => ({
  id: 'f1', name: 'Programa MOCK', kind, editorias: ['programas'], host: 'mock.example', listingUrl: null, feedUrl: null, termsUrl: null,
  termsStatus: 'approved', urlVerified: true, robotsRespected: true, paywall: 'none', enabled: true, imageRights, maxRequestsPerHour: 4,
});
const ev = { url: 'https://mock.example/noticia', imageUrl: 'https://mock.example/img/divulgacao.jpg' };

test('og:image: atributos em qualquer ordem, relativa resolvida, só https', () => {
  assert.equal(ogImage('<meta content="/a.jpg" property="og:image">', 'https://mock.example/x'), 'https://mock.example/a.jpg');
  assert.equal(ogImage('<meta property="og:image" content="http://mock.example/a.jpg">'), null);
  assert.equal(ogImage('<meta property="og:title" content="https://mock.example/a.jpg">'), null);
  assert.equal(parseHtml('<html><head><meta property="og:image" content="https://cdn.mock.example/b.png"></head><body><p>x</p></body></html>').image, 'https://cdn.mock.example/b.png');
});

test('fonte primária sem cadastro de direitos: usa a imagem da página com crédito Divulgação e base DP-119', () => {
  const d = decideImage(fonte('loyalty_program'), null, ev);
  assert.equal(d.mode, 'source_image');
  if (d.mode !== 'source_image') return;
  assert.equal(d.url, ev.imageUrl);
  assert.equal(d.credit, 'Divulgação/Programa MOCK');
  assert.equal(d.creditLink, ev.url);
  assert.deepEqual(d.basis, DP119_BASIS);
});

test('DP-126: fonte secundária (blog, imprensa) usa a imagem da página com crédito Reprodução, link e base DP-126', () => {
  for (const k of ['blog', 'trade_media', 'company_blog'] as const) {
    const d = decideImage(fonte(k), null, ev);
    assert.equal(d.mode, 'source_image');
    if (d.mode !== 'source_image') return;
    assert.equal(d.url, ev.imageUrl);
    assert.equal(d.credit, 'Reprodução/Programa MOCK');
    assert.equal(d.creditLink, ev.url);
    assert.deepEqual(d.basis, DP126_BASIS);
  }
});

test('URL vinda do modelo nunca basta sem base registrada; sem evidência o comportamento antigo continua', () => {
  assert.equal(decideImage(fonte('press_room'), { url: 'https://x.example/a.jpg', credit: 'c', creditLink: 'https://x.example' }).mode, 'none');
  assert.equal(decideImage(fonte('press_room'), null, { url: ev.url }).mode, 'none');
});

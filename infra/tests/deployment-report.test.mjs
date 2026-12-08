import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFlags, parseGitLog, extractBuildCommit, countNoticiaUrls, formatMarkdown, indisponivel, URLS_PADRAO } from '../scripts/deployment-report.mjs';

test('parseFlags: padrão, env e flags repetidas', () => {
  assert.deepEqual(parseFlags([], {}).urls, URLS_PADRAO);
  assert.deepEqual(parseFlags([], { DEPLOY_REPORT_URLS: 'https://a.x/, https://b.x' }).urls, ['https://a.x', 'https://b.x']);
  const f = parseFlags(['--url', 'https://c.x', '--url=https://d.x/', '--json', '--timeout', '100'], { DEPLOY_REPORT_URLS: 'https://z' });
  assert.deepEqual(f.urls, ['https://c.x', 'https://d.x']);
  assert.equal(f.json, true);
  assert.equal(f.timeout, 100);
});

test('parseGitLog', () => {
  const c = parseGitLog('abcdef1234\x1fAna\x1f2026-01-02T00:00:00Z\x1fassunto: com\x1fseparador\n');
  assert.equal(c.length, 1);
  assert.equal(c[0].curto, 'abcdef1');
  assert.equal(c[0].autor, 'Ana');
  assert.equal(c[0].assunto, 'assunto: com\x1fseparador');
});

test('extractBuildCommit', () => {
  assert.equal(extractBuildCommit('{"status":"ok","buildCommit":"abc123"}'), 'abc123');
  assert.equal(extractBuildCommit('{"status":"ok"}'), null);
  assert.equal(extractBuildCommit('<html>'), null);
  assert.equal(extractBuildCommit('{"buildCommit":5}'), null);
});

test('countNoticiaUrls', () => {
  const xml = '<urlset><url><loc>https://x/noticia/a</loc></url><url><loc> https://x/noticia/b </loc></url><url><loc>https://x/</loc></url><url><loc>https://x/noticias</loc></url></urlset>';
  assert.equal(countNoticiaUrls(xml), 2);
  assert.equal(countNoticiaUrls(''), 0);
});

test('formatMarkdown mostra indisponível com motivo', () => {
  const md = formatMarkdown({
    geradoEm: 'agora',
    git: [{ ref: 'origin/main', erro: indisponivel('sem ref') }],
    http: [{ url: 'https://x', health: { status: null, motivo: 'ENOTFOUND' }, ready: { status: 200 }, buildCommit: indisponivel('ENOTFOUND'), artigos: 3 }],
    modulos: { apps: 1, packages: 0, total: 1, itens: [{ nome: 'apps/web', testes: 4 }] },
  });
  assert.match(md, /indisponível \(sem ref\)/);
  assert.match(md, /\| https:\/\/x \| indisponível \(ENOTFOUND\) \| 200 \|/);
  assert.match(md, /\| apps\/web \| 4 \|/);
});

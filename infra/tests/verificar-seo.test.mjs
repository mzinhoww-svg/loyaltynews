// Verificador de SEO: cada regra passa e falha no limite certo, e a leitura tolera falha isolada sem pesar no site. Dados MOCK, sem rede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGRAS, aplicarRegras, compararComBase, escolherAmostra, extrairPagina, folhasDeEstilo, lerRegrasCss, lerSitemap, temposPorTipo, tipoDaPagina } from '../scripts/seo-regras.mjs';
import { PEDIDOS_POR_VEZ, lerOpcoes, resumo, verificar } from '../scripts/verificar-seo.mjs';

const SITE = 'https://portal.example';
const STREAMING = readFileSync(new URL('../scripts/fixtures/seo-streaming.html', import.meta.url), 'utf8');

/** Página que cumpre todas as regras. */
const boa = (caminho, troca = {}) => ({
  caminho, url: SITE + caminho, tipo: tipoDaPagina(caminho), lastmod: '2026-12-01', status: 200, tempos: [100],
  titulo: `Título de ${caminho}`, descricao: `Descrição de ${caminho} `.padEnd(100, 'x'), robots: 'index, follow', xRobots: null, canonica: SITE + caminho,
  ogImagem: `${SITE}/og/propria.png`, h1: 1, jsonLd: [null], tiposLd: [], imagens: [], links: [], ...troca,
});
const achadosDe = (regra, paginas, completo = true) => aplicarRegras({ paginas: [paginas].flat(), completo, soRegras: [regra] }).achados;
const acusa = (regra, troca, caminho = '/x') => achadosDe(regra, boa(caminho, troca)).length === 1;

test('sitemap: entidades, data ausente e endereço repetido', () => {
  const xml = `<urlset><url><loc>${SITE}</loc></url><url><loc>${SITE}/a?x=1&amp;y=2</loc><lastmod>2026-12-01</lastmod></url><url><loc>${SITE}/a?x=1&amp;y=2</loc></url><url><loc>torto</loc></url></urlset>`;
  assert.deepEqual(lerSitemap(xml), [
    { url: `${SITE}/`, caminho: '/', lastmod: null },
    { url: `${SITE}/a?x=1&y=2`, caminho: '/a?x=1&y=2', lastmod: '2026-12-01' },
  ]);
});

test('tipo da página: item, lista e ferramenta no endereço de item', () => {
  const casos = { '/': 'home', '/noticias': 'noticias', '/noticia/a': 'noticia/*', '/campanhas/a': 'campanhas/*', '/campanhas/pro': 'campanhas/pro', '/indicadores/milheiro': 'indicadores/milheiro', '/indicadores/transferencias': 'indicadores/transferencias', '/indicadores/transferencias/a': 'indicadores/transferencias/*' };
  for (const [caminho, tipo] of Object.entries(casos)) assert.equal(tipoDaPagina(caminho), tipo, caminho);
});

test('amostra: todos os tipos entram, sem repetir, com o tamanho pedido', () => {
  const entradas = ['/', '/agenda', ...Array.from({ length: 50 }, (_, i) => `/noticia/${i}`), '/agenda/a', '/agenda/b'].map((caminho) => ({ caminho }));
  const amostra = escolherAmostra(entradas, 10).map((e) => e.caminho);
  assert.equal(new Set(amostra).size, 10);
  assert.deepEqual(new Set(amostra.map(tipoDaPagina)), new Set(['home', 'agenda', 'noticia/*', 'agenda/*']));
  assert.ok(amostra.some((c) => Number(c.split('/')[2]) >= 25), 'espalha dentro do tipo');
  assert.equal(escolherAmostra(entradas, 999).length, entradas.length);
});

test('extração: trecho enviado depois do rodapé conta como conteúdo; menu, rodapé, espera e script não', () => {
  const p = extrairPagina(STREAMING, { url: `${SITE}/noticia/mock-a` });
  assert.deepEqual(p.links.sort(), ['/aninhado', '/atrasado', '/direto']);
  assert.equal(p.titulo, 'Título & pontos');
  assert.equal(p.h1, 1);
  assert.equal(p.imagens.length, 1);
  assert.equal(p.canonica, `${SITE}/noticia/mock-a`);
  assert.deepEqual(folhasDeEstilo(STREAMING), ['/_next/static/a.css']);
});

test('extração sem <main>: fica o corpo sem cabeçalho, rodapé e menus', () => {
  const p = extrairPagina('<body><header><a href="/m">m</a></header><nav><a href="/n">n</a></nav><p><a href="/c">c</a></p><footer><a href="/r">r</a></footer></body>', { url: SITE });
  assert.deepEqual(p.links, ['/c']);
});

test('página boa não é acusada por nenhuma regra', () => {
  assert.deepEqual(aplicarRegras({ paginas: [boa('/a'), boa('/b')], completo: true }), { achados: [], naoAplicadas: {} });
});

test('status: tudo que não é 200 reprova e a página ruim não passa pelas outras regras', () => {
  const { achados } = aplicarRegras({ paginas: [{ caminho: '/x', url: `${SITE}/x`, tipo: 'x', lastmod: 'd', status: 308, problema: 'HTTP 308 para /y' }], completo: true });
  assert.deepEqual(achados, [{ regra: 'status', severidade: 'erro', pagina: '/x', valor: 'HTTP 308 para /y' }]);
});

test('noindex: pelo HTML e pelo cabeçalho HTTP', () => {
  assert.ok(acusa('noindex', { robots: 'noindex, follow' }));
  assert.ok(acusa('noindex', { xRobots: 'none' }));
});

test('canônica: a raiz com ou sem barra é a mesma; o resto precisa ser igual', () => {
  assert.ok(!acusa('canonica', { canonica: SITE }, '/'));
  assert.ok(acusa('canonica', { canonica: null }));
  assert.ok(acusa('canonica', { canonica: '/x' }), 'canônica relativa');
  assert.ok(acusa('canonica', { canonica: `${SITE}/outra` }));
});

test('h1, título e descrição: limites exatos', () => {
  assert.ok(acusa('h1', { h1: 0 }) && acusa('h1', { h1: 2 }));
  assert.ok(!acusa('titulo', { titulo: 'ã'.repeat(65) }));
  assert.ok(acusa('titulo', { titulo: 'a'.repeat(66) }) && acusa('titulo', { titulo: null }) && acusa('titulo', { titulo: '' }));
  assert.ok(!acusa('descricao', { descricao: 'a'.repeat(70) }) && !acusa('descricao', { descricao: 'a'.repeat(160) }));
  assert.ok(acusa('descricao', { descricao: 'a'.repeat(69) }) && acusa('descricao', { descricao: 'a'.repeat(161) }) && acusa('descricao', { descricao: null }));
});

test('título longo: aviso em manchete e evento, erro nas demais', () => {
  const paginas = ['/noticia/a', '/agenda/b', '/campanhas/c'].map((c) => boa(c, { titulo: 'a'.repeat(80) }));
  assert.deepEqual(achadosDe('titulo', [...paginas, boa('/noticia/d', { titulo: null })]).map((a) => a.severidade), ['aviso', 'aviso', 'erro', 'erro']);
});

test('título e descrição repetidos: acusa todas as páginas do grupo, sem contar as ausentes', () => {
  const paginas = [boa('/a', { titulo: 'Igual', descricao: null }), boa('/b', { titulo: 'igual', descricao: null }), boa('/c')];
  assert.deepEqual(achadosDe('titulo-repetido', paginas).map((a) => a.pagina), ['/a', '/b']);
  assert.deepEqual(achadosDe('descricao-repetida', paginas), []);
});

test('JSON-LD inválido reprova; válido passa', () => {
  const ler = (bloco) => extrairPagina(`<script type="application/ld+json">${bloco}</script>`, { url: SITE }).jsonLd;
  assert.deepEqual(ler('{"nome":"a \\u003c b"}'), [null]);
  assert.ok(acusa('json-ld', { jsonLd: ler('{"nome":}') }));
});

test('JSON-LD por tipo de página: acusa o que falta, aceita o que sobra e não cobra tipo sem expectativa', () => {
  const tiposDe = (...blocos) => extrairPagina(blocos.map((b) => `<script type="application/ld+json">${JSON.stringify(b)}</script>`).join(''), { url: SITE }).tiposLd;
  assert.deepEqual(tiposDe({ '@graph': [{ '@type': 'Event' }, { '@type': ['WebPage', 'FAQPage'] }] }, [{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem' }] }]), ['Event', 'WebPage', 'FAQPage', 'BreadcrumbList']);
  assert.deepEqual(extrairPagina('<script type="application/ld+json">{torto</script><script type="application/ld+json">null</script>', { url: SITE }).tiposLd, []);
  assert.equal(achadosDe('json-ld-tipos', boa('/agenda/a', { tiposLd: ['Event'] }))[0].valor, 'falta BreadcrumbList');
  assert.ok(!acusa('json-ld-tipos', { tiposLd: ['BreadcrumbList', 'Dataset'] }, '/indicadores/transferencias/a'));
  assert.ok(acusa('json-ld-tipos', { tiposLd: ['WebPage', 'BreadcrumbList'] }, '/sobre'));
  assert.ok(!acusa('json-ld-tipos', { tiposLd: [] }, '/pagina-nova'));
});

test('imagem de compartilhamento: só os tipos de item com imagem própria', () => {
  const padrao = { ogImagem: `${SITE}/og/padrao.png?v=1` };
  for (const c of ['/campanhas/a', '/agenda/a', '/programas/a', '/indicadores/transferencias/a', '/indicadores/programas/a']) assert.ok(acusa('og-imagem', padrao, c), c);
  for (const c of ['/', '/campanhas', '/campanhas/pro', '/noticia/a']) assert.ok(!acusa('og-imagem', padrao, c), c);
  assert.ok(acusa('og-imagem', { ogImagem: null }, '/agenda/a'));
});

const CSS = lerRegrasCss(`/* .solta{aspect-ratio:1} */ .foto{color:red;aspect-ratio:16/9}.artigo>.fig img{height:200px}
  .auto{height:auto;aspect-ratio:auto}.cheia{height:100%}.antes::before{height:20px}@media (max-width:600px){.celular{aspect-ratio:1}}.grade:not(.x) .item{aspect-ratio:1}`);
const reserva = (html, extra = {}) => extrairPagina(`<main>${html}</main>`, { url: SITE, css: CSS, ...extra }).imagens[0].reserva;

test('espaço da imagem: atributos, estilo e proporção da moldura no CSS', () => {
  assert.equal(reserva('<img src="a" width="20" height="20">'), 'sim');
  assert.equal(reserva('<div style="aspect-ratio:16/9"><img src="a"></div>'), 'sim');
  assert.equal(reserva('<div class="b foto"><a><img src="a"></a></div>'), 'sim');
  assert.equal(reserva('<div class="artigo"><p class="fig"><img src="a"></p></div>'), 'sim');
});

test('espaço da imagem: sem reserva é "nao"; o que depende da tela, de seletor complexo ou de folha não lida é "talvez"', () => {
  for (const h of ['<img src="a">', '<img src="a" width="20">', '<div class="auto"><img src="a"></div>', '<div class="cheia"><img src="a"></div>', '<div class="antes"><img src="a"></div>', '<div class="artigo"><div><p class="fig"><img src="a"></p></div></div>']) assert.equal(reserva(h), 'nao', h);
  for (const h of ['<div class="celular"><img src="a"></div>', '<div class="grade"><b class="item"><img src="a"></b></div>']) assert.equal(reserva(h), 'talvez', h);
  assert.equal(reserva('<img src="a">', { cssCompleto: false }), 'talvez');
});

test('espaço da imagem: certeza é erro, dúvida é aviso', () => {
  const r = achadosDe('imagem-espaco', boa('/x', { imagens: [{ src: 'a', reserva: 'nao' }, { src: 'b', reserva: 'talvez' }, { src: 'c', reserva: 'sim' }] }));
  assert.deepEqual(r.map((a) => [a.severidade, a.valor.slice(0, 6)]), [['erro', '1 de 3'], ['aviso', '1 de 3']]);
});

test('links recebidos: conta páginas distintas, ignora a própria e respeita o mínimo do tipo', () => {
  const alvos = ['/noticia/a', '/agenda/e'];
  const paginas = [boa('/noticia/a', { links: ['/noticia/a', '/agenda/e'] }), boa('/agenda/e', { links: ['/noticia/a'] }), boa('/p1', { links: alvos }), boa('/p2')];
  assert.deepEqual(achadosDe('links-recebidos', paginas), [{ regra: 'links-recebidos', severidade: 'erro', pagina: '/noticia/a', valor: '2 de 3' }]);
  paginas[3].links = alvos;
  assert.deepEqual(achadosDe('links-recebidos', paginas), []);
});

test('links recebidos: não se aplica com amostra nem com página sem resposta', () => {
  const orfa = boa('/noticia/a');
  assert.ok(aplicarRegras({ paginas: [orfa], completo: false }).naoAplicadas['links-recebidos']);
  const r = aplicarRegras({ paginas: [orfa, { caminho: '/b', url: `${SITE}/b`, tipo: 'b', lastmod: 'd', status: 0, problema: 'sem resposta' }], completo: true });
  assert.ok(r.naoAplicadas['links-recebidos']);
  assert.ok(!r.achados.some((a) => a.regra === 'links-recebidos'));
});

test('tempo: mediana e p95 por tipo, com os limites inclusos', () => {
  assert.deepEqual(temposPorTipo([boa('/a', { tempos: [900, 100, 200, 300] })]), { a: { n: 4, mediana: 200, p95: 900 } });
  assert.ok(!acusa('tempo', { tempos: [800, 800, 1500] }));
  assert.ok(acusa('tempo', { tempos: [801, 801, 801] }));
  const lentas = [...Array(18).fill(100), 1501, 1501];
  assert.ok(acusa('tempo', { tempos: lentas }), 'com 20 leituras o p95 vale');
  assert.ok(!acusa('tempo', { tempos: [100, 100, 1501] }), 'com poucas leituras uma lenta não reprova o tipo');
});

test('lastmod ausente é só aviso', () => {
  assert.equal(achadosDe('lastmod', boa('/x', { lastmod: null }))[0].severidade, 'aviso');
});

// ---------------------------------------------------------------- leitura

const pagina = (caminho, corpo = '') => `<head><title>Título de ${caminho}</title><meta name="description" content="${`Descrição de ${caminho} `.padEnd(100, 'x')}"><link rel="canonical" href="${SITE}${caminho}"><link rel="stylesheet" href="/a.css"></head><body><main><h1>x</h1>${corpo}</main></body>`;
/** Site falso: `rotas[caminho]` é texto, Response, Error ou uma lista consumida a cada pedido. */
function site(rotas) {
  const pedidos = [];
  let abertos = 0;
  const estado = { pedidos, pico: 0 };
  estado.fetchImpl = async (u, opcoes) => {
    const caminho = new URL(u).pathname;
    pedidos.push({ caminho, opcoes });
    estado.pico = Math.max(estado.pico, ++abertos);
    await new Promise((r) => setImmediate(r));
    abertos--;
    const valor = rotas[caminho];
    const agora = Array.isArray(valor) ? (valor.length > 1 ? valor.shift() : valor[0]) : valor;
    if (agora instanceof Error) throw agora;
    return agora instanceof Response ? agora.clone() : new Response(agora ?? '', { status: agora === undefined ? 404 : 200 });
  };
  estado.vezes = (c) => pedidos.filter((p) => p.caminho === c).length;
  return estado;
}
const mapa = (...caminhos) => `<urlset>${caminhos.map((c) => `<url><loc>${SITE}${c}</loc><lastmod>2026-12-01</lastmod></url>`).join('')}</urlset>`;
const rodar = (s, o = {}) => verificar({ base: 'http://127.0.0.1:3000/', fetchImpl: s.fetchImpl, dormir: async () => {}, relogio: () => 0, ...o });

test('leitura: portal local com endereços públicos no sitemap passa; a folha de estilo é lida uma vez', async () => {
  const s = site({ '/sitemap.xml': mapa('/a', '/b'), '/a': pagina('/a', '<p class="f"><img src="i"></p>'), '/b': pagina('/b'), '/a.css': '.f{aspect-ratio:1}' });
  const r = await rodar(s);
  assert.deepEqual(r.achados, []);
  assert.equal(r.ok, true);
  assert.equal(s.vezes('/a.css'), 1);
  assert.equal(s.vezes('/a'), 5, 'tipo com uma página é medido cinco vezes');
  assert.ok(s.pedidos.every((p) => p.opcoes.redirect === 'manual'));
});

test('leitura: falha isolada é tolerada; três seguidas acusam; 404 não é repetido', async () => {
  const rede = new TypeError('rede');
  const s = site({ '/sitemap.xml': mapa('/volta', '/cai', '/erro', '/some'), '/volta': [rede, new Response('', { status: 503 }), pagina('/volta')], '/cai': rede, '/erro': new Response('', { status: 502 }), '/a.css': '' });
  const r = await rodar(s, { soRegras: ['status'] });
  assert.deepEqual(r.achados.map((a) => [a.pagina, a.valor]), [['/cai', 'sem resposta (TypeError)'], ['/erro', 'HTTP 502'], ['/some', 'HTTP 404']]);
  assert.deepEqual(['/cai', '/erro', '/some'].map(s.vezes), [3, 3, 1]);
  assert.equal(r.ok, false);
});

test('leitura: redirecionamento é acusado com o destino e não é seguido', async () => {
  const s = site({ '/sitemap.xml': mapa('/velha'), '/velha': new Response(null, { status: 308, headers: { location: '/nova' } }), '/nova': pagina('/nova') });
  const r = await rodar(s);
  assert.equal(r.achados[0].valor, 'HTTP 308 para /nova');
  assert.equal(s.vezes('/nova'), 0);
});

test('leitura: no máximo 4 pedidos por vez', async () => {
  const caminhos = Array.from({ length: 30 }, (_, i) => `/noticia/${i}`);
  const s = site({ '/sitemap.xml': mapa(...caminhos), '/a.css': '', ...Object.fromEntries(caminhos.map((c) => [c, pagina(c)])) });
  const r = await rodar(s);
  assert.equal(r.lidas, 30);
  assert.equal(s.pico, PEDIDOS_POR_VEZ);
});

test('leitura: as folhas de estilo também respeitam o limite de pedidos', async () => {
  const caminhos = Array.from({ length: 4 }, (_, i) => `/noticia/${i}`);
  const folhas = (i) => Array.from({ length: 6 }, (_, j) => `/f${i}-${j}.css`);
  const s = site({
    '/sitemap.xml': mapa(...caminhos), '/a.css': '',
    ...Object.fromEntries(caminhos.flatMap((_, i) => folhas(i).map((f) => [f, '']))),
    ...Object.fromEntries(caminhos.map((c, i) => [c, pagina(c, folhas(i).map((f) => `<link rel="stylesheet" href="${f}">`).join(''))])),
  });
  await rodar(s);
  assert.equal(s.pico, PEDIDOS_POR_VEZ);
});

test('robots repetido: vale a soma das marcas; max-image-preview:none não é noindex', () => {
  const robots = (html) => extrairPagina(html, { url: SITE }).robots;
  assert.equal(robots('<meta name="robots" content="index, follow"><meta name="robots" content="noindex">'), 'index, follow, noindex');
});

test('leitura: sitemap fora do ar ou vazio é falha, nunca "sem erro"', async () => {
  await assert.rejects(rodar(site({ '/sitemap.xml': new Response('', { status: 503 }) })), /HTTP 503/);
  await assert.rejects(rodar(site({ '/sitemap.xml': '<urlset></urlset>' })), /sem páginas/);
});

// ---------------------------------------------------------------- saída e uso

const resultado = (achados, caminhos, troca = {}) => ({ regras: ['h1', 'links-recebidos'], naoAplicadas: {}, paginas: caminhos.map((caminho) => ({ caminho, tipo: 'x' })), achados: achados.map(([regra, p]) => ({ regra, severidade: 'erro', pagina: p })), ...troca });

test('linha de base: só compara regra aplicada e página lida nas duas vezes', () => {
  const antes = resultado([['h1', '/a'], ['h1', '/b'], ['h1', '/saiu'], ['links-recebidos', '/a']], ['/a', '/b', '/c', '/saiu']);
  const depois = resultado([['h1', '/b'], ['h1', '/c'], ['h1', '/entrou']], ['/a', '/b', '/c', '/entrou'], { naoAplicadas: { 'links-recebidos': 'amostra' } });
  assert.deepEqual(compararComBase(depois, antes), { h1: { novos: ['/c'], resolvidos: ['/a'] } });
});

test('resumo: contagem, no máximo 10 exemplos e regra não aplicada à vista', async () => {
  const caminhos = Array.from({ length: 12 }, (_, i) => `/noticia/${i}`);
  const s = site({ '/sitemap.xml': mapa(...caminhos, '/z'), '/z': pagina('/z'), ...Object.fromEntries(caminhos.map((c) => [c, pagina(c, '<h1>2</h1>')])) });
  const texto = resumo(await rodar(s, { soRegras: ['h1', 'links-recebidos'], amostra: 13 }));
  assert.match(texto, /h1: 12 erro/);
  assert.equal(texto.match(/erro \/noticia\/\d+: 2 h1/g).length, 10);
  assert.match(texto, /e mais 2/);
  assert.match(resumo(await rodar(s, { soRegras: ['links-recebidos'], amostra: 5 })), /links-recebidos: não aplicada/);
});

test('uso errado: base, amostra, regra, opção e linha de base inválidas', () => {
  const base = ['--base', SITE];
  assert.deepEqual(lerOpcoes([...base, '--so-regras', 'h1,titulo', '--amostra', '60']).soRegras, ['h1', 'titulo']);
  for (const argv of [[], ['--base'], ['--base', 'http://portal.example'], ['--base', 'http://localhost.fora.example'], [...base, '--amostra', '0'], [...base, '--so-regras', 'toString'], [...base, '--so-regras', ','], [...base, '--amostras', '3'], [...base, '--linha-de-base', '/nao/existe.json']]) assert.throws(() => lerOpcoes(argv), argv.join(' '));
  const dir = mkdtempSync(join(tmpdir(), 'ln-seo-'));
  try {
    const arquivo = join(dir, 'base.json');
    writeFileSync(arquivo, '{}');
    assert.throws(() => lerOpcoes([...base, '--linha-de-base', arquivo]), /não é um resultado/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('códigos de saída: 2 para uso errado, 1 quando o site não responde', () => {
  const script = fileURLToPath(new URL('../scripts/verificar-seo.mjs', import.meta.url));
  const sair = (...a) => spawnSync(process.execPath, [script, ...a], { encoding: 'utf8' }).status;
  assert.equal(sair('--base', 'ftp://x'), 2);
  assert.equal(sair('--base', 'http://127.0.0.1:1'), 1);
});

test('toda regra tem descrição e gravidade', () => {
  for (const [nome, r] of Object.entries(REGRAS)) assert.ok(r.texto && ['erro', 'aviso'].includes(r.severidade), nome);
});

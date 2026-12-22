#!/usr/bin/env node
// Verificador de SEO (só leitura, sem credencial, nenhum POST): lê o sitemap, baixa as páginas e aplica as regras de seo-regras.mjs.
// Uso: node infra/scripts/verificar-seo.mjs --base <url> [--amostra N] [--json <arquivo>] [--so-regras r1,r2] [--linha-de-base <json anterior>]
// Saída: resumo por regra, com até 10 exemplos; o detalhe completo vai para --json. Código 0 = sem erro; 1 = algum erro; 2 = uso errado.
// Os tempos são medidos de onde o script roda, com 4 pedidos por vez: compare só medições feitas do mesmo lugar.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from './lib/util.mjs';
import { REGRAS, aplicarRegras, compararComBase, contarPorRegra, escolherAmostra, extrairPagina, folhasDeEstilo, lerRegrasCss, lerSitemap, temposPorTipo, tipoDaPagina } from './seo-regras.mjs';

export const PEDIDOS_POR_VEZ = 4;
export const TENTATIVAS = 3;
/** Tipo com uma página só (home, listas) é medido de novo até somar isto: uma leitura isolada não decide a mediana. */
export const LEITURAS_POR_TIPO = 5;
const EXEMPLOS = 10;

async function emParalelo(itens, tarefa) {
  const saida = [];
  let proximo = 0;
  await Promise.all(Array.from({ length: PEDIDOS_POR_VEZ }, async () => {
    while (proximo < itens.length) { const i = proximo++; saida[i] = await tarefa(itens[i]); }
  }));
  return saida;
}

export async function verificar({ base, amostra, soRegras = Object.keys(REGRAS), timeout = 25_000, fetchImpl = fetch, dormir = (ms) => new Promise((r) => setTimeout(r, ms)), agora = () => new Date(), relogio = () => performance.now() }) {
  const raiz = base.replace(/\/+$/, '');
  // O limite vale para todo pedido (página ou folha de estilo); o relógio só anda depois de a vaga abrir.
  let livres = PEDIDOS_POR_VEZ;
  const fila = [];
  const comVaga = async (tarefa) => {
    if (livres > 0) livres--; else await new Promise((r) => fila.push(r));
    try { return await tarefa(); } finally { const proximo = fila.shift(); if (proximo) proximo(); else livres++; }
  };
  /** Nova tentativa em falha de rede, 429 e 5xx; o tempo é só o da tentativa que valeu. */
  const ler = async (rota) => {
    let ultima;
    for (let t = 1; t <= TENTATIVAS; t++) {
      if (t > 1) await dormir(1000 * (t - 1));
      try {
        ultima = await comVaga(async () => {
          const inicio = relogio();
          const r = await fetchImpl(raiz + rota, { redirect: 'manual', signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'ln-verificar-seo/1' } });
          const texto = await r.text();
          return { status: r.status, texto, ms: Math.round(relogio() - inicio), destino: r.headers.get('location'), xRobots: r.headers.get('x-robots-tag') };
        });
        if (ultima.status < 500 && ultima.status !== 429) return ultima;
      } catch (e) { ultima = { status: 0, problema: `sem resposta (${e?.name ?? 'erro'})` }; }
    }
    return ultima;
  };

  const sitemap = await ler('/sitemap.xml');
  const entradas = sitemap.status === 200 ? lerSitemap(sitemap.texto) : [];
  if (!entradas.length) throw new Error(`sitemap.xml sem páginas: ${sitemap.problema ?? `HTTP ${sitemap.status}`}`);
  const escolhidas = amostra ? escolherAmostra(entradas, amostra) : entradas;

  const folhas = new Map();
  const lerFolha = (href, paginaUrl) => {
    const u = new URL(href, paginaUrl);
    if (u.origin !== new URL(paginaUrl).origin) return null;
    const rota = u.pathname + u.search;
    if (!folhas.has(rota)) folhas.set(rota, ler(rota).then((r) => (r.status === 200 ? lerRegrasCss(r.texto) : null)));
    return folhas.get(rota);
  };

  const paginas = await emParalelo(escolhidas, async ({ url, caminho, lastmod }) => {
    const r = await ler(caminho);
    const comum = { caminho, url, tipo: tipoDaPagina(caminho), lastmod, status: r.status };
    if (r.status !== 200) return { ...comum, problema: r.problema ?? `HTTP ${r.status}${r.destino ? ` para ${r.destino}` : ''}` };
    const css = soRegras.includes('imagem-espaco') ? await Promise.all(folhasDeEstilo(r.texto).map((h) => lerFolha(h, url))) : [];
    return { ...comum, tempos: [r.ms], xRobots: r.xRobots, ...extrairPagina(r.texto, { url, css: css.filter(Boolean).flat(), cssCompleto: !css.includes(null) }) };
  });

  if (soRegras.includes('tempo')) {
    const boas = paginas.filter((p) => p.status === 200);
    const releituras = [...new Set(boas.map((p) => p.tipo))].flatMap((tipo) => {
      const doTipo = boas.filter((p) => p.tipo === tipo);
      return Array.from({ length: Math.max(0, LEITURAS_POR_TIPO - doTipo.length) }, (_, i) => doTipo[i % doTipo.length]);
    });
    await emParalelo(releituras, async (p) => { const r = await ler(p.caminho); if (r.status === 200) p.tempos.push(r.ms); });
  }

  const { achados, naoAplicadas } = aplicarRegras({ paginas, completo: escolhidas.length === entradas.length, soRegras });
  return {
    ok: !achados.some((a) => a.severidade === 'erro'), em: agora().toISOString(), base: raiz, noSitemap: entradas.length, lidas: paginas.length,
    regras: soRegras, naoAplicadas, contagem: contarPorRegra(achados, soRegras), tempos: temposPorTipo(paginas), achados, paginas,
  };
}

export function resumo(r, comparacao) {
  const linhas = [`SEO de ${r.base}: ${r.lidas} de ${r.noSitemap} páginas lidas em ${r.em}`];
  for (const regra of r.regras) {
    const { erros, avisos } = r.contagem[regra];
    const estado = regra in r.naoAplicadas ? `não aplicada (${r.naoAplicadas[regra]})` : erros || avisos ? `${erros} erro(s), ${avisos} aviso(s)` : 'ok';
    const c = comparacao?.[regra];
    linhas.push('', `${regra}: ${estado}. Regra: ${REGRAS[regra].texto}${c ? `. Desde a linha de base: ${c.novos.length} novo(s), ${c.resolvidos.length} resolvido(s)` : ''}`);
    const novos = new Set(c?.novos);
    const daRegra = r.achados.filter((a) => a.regra === regra).sort((a, b) => Number(novos.has(b.pagina)) - Number(novos.has(a.pagina)) || Number(b.severidade === 'erro') - Number(a.severidade === 'erro'));
    for (const a of daRegra.slice(0, EXEMPLOS)) linhas.push(`  ${a.severidade}${novos.has(a.pagina) ? ' novo' : ''} ${a.pagina}: ${a.valor}`);
    if (daRegra.length > EXEMPLOS) linhas.push(`  e mais ${daRegra.length - EXEMPLOS}`);
  }
  linhas.push('', r.ok ? 'Resultado: sem erro' : 'Resultado: há erros');
  return linhas.join('\n');
}

/** Lê os argumentos ou lança com a explicação do uso errado. */
export function lerOpcoes(argv) {
  const args = parseArgs(argv);
  const conhecidos = ['_', 'base', 'amostra', 'json', 'so-regras', 'linha-de-base'];
  for (const [k, v] of Object.entries(args)) {
    if (!conhecidos.includes(k)) throw new Error(`opção desconhecida: --${k}`);
    if (v === true) throw new Error(`--${k} precisa de um valor`);
  }
  if (args._.length) throw new Error(`argumento solto: ${args._[0]}`);
  if (!/^https:\/\/|^http:\/\/(?:127\.0\.0\.1|localhost)(?:[:/]|$)/.test(args.base ?? '') || !URL.canParse(args.base)) throw new Error('use --base https://host');
  if (args.amostra !== undefined && !/^[1-9]\d*$/.test(args.amostra)) throw new Error('--amostra precisa de um número inteiro maior que zero');
  const soRegras = args['so-regras']?.split(',').map((s) => s.trim()).filter(Boolean);
  const estranha = soRegras?.find((r) => !Object.hasOwn(REGRAS, r));
  if (estranha || soRegras?.length === 0) throw new Error(`regra desconhecida: ${estranha ?? '(vazia)'}. Regras: ${Object.keys(REGRAS).join(', ')}`);
  let linhaDeBase;
  if (args['linha-de-base']) {
    try { linhaDeBase = JSON.parse(readFileSync(args['linha-de-base'], 'utf8')); } catch (e) { throw new Error(`linha de base ilegível: ${e.message}`, { cause: e }); }
    if (![linhaDeBase?.achados, linhaDeBase?.paginas, linhaDeBase?.regras].every(Array.isArray) || !linhaDeBase.naoAplicadas) throw new Error('linha de base não é um resultado deste verificador');
  }
  return { base: args.base, amostra: args.amostra ? Number(args.amostra) : undefined, json: args.json, soRegras, linhaDeBase };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let opcoes;
  try { opcoes = lerOpcoes(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  try {
    const r = await verificar(opcoes);
    const comparacao = opcoes.linhaDeBase && compararComBase(r, opcoes.linhaDeBase);
    console.log(resumo(r, comparacao));
    if (opcoes.json) writeFileSync(opcoes.json, `${JSON.stringify({ ...r, ...(comparacao ? { comparacao } : {}) }, null, 1)}\n`);
    process.exitCode = r.ok ? 0 : 1;
  } catch (e) { console.error(`ERRO: ${e.message}`); process.exitCode = 1; }
}

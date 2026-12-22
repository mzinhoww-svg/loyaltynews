// Regras puras do verificador de SEO (infra/scripts/verificar-seo.mjs): recebem texto e devolvem dados, sem rede e sem relógio.
// Requisitos: specs/projects/seo_completo/functional_spec.md, R2 a R8.

export const LIMITES = { tituloMax: 65, descricaoMin: 70, descricaoMax: 160, medianaMs: 800, p95Ms: 1500 };

/** `erro` reprova (código 1); `aviso` só informa. Em `imagem-espaco` a gravidade depende de a falta de espaço ser certa ou só provável. */
export const REGRAS = {
  status: { severidade: 'erro', texto: 'página do sitemap responde 200' },
  noindex: { severidade: 'erro', texto: 'página do sitemap sem noindex' },
  canonica: { severidade: 'erro', texto: 'canônica igual ao próprio endereço' },
  h1: { severidade: 'erro', texto: 'exatamente um h1' },
  titulo: { severidade: 'erro', texto: `título presente, até ${LIMITES.tituloMax} letras` },
  'titulo-repetido': { severidade: 'erro', texto: 'título único no site' },
  descricao: { severidade: 'erro', texto: `descrição presente, de ${LIMITES.descricaoMin} a ${LIMITES.descricaoMax} letras` },
  'descricao-repetida': { severidade: 'erro', texto: 'descrição única no site' },
  'json-ld': { severidade: 'erro', texto: 'todo bloco JSON-LD é JSON válido' },
  'json-ld-tipos': { severidade: 'erro', texto: 'dados estruturados esperados para o tipo de página' },
  'imagem-espaco': { severidade: 'erro', texto: 'imagem do conteúdo reserva espaço' },
  'og-imagem': { severidade: 'erro', texto: 'imagem de compartilhamento própria' },
  'links-recebidos': { severidade: 'erro', texto: 'mínimo de páginas que apontam para esta no conteúdo' },
  tempo: { severidade: 'erro', texto: `tempo total por tipo: mediana até ${LIMITES.medianaMs} ms e p95 até ${LIMITES.p95Ms} ms` },
  lastmod: { severidade: 'aviso', texto: 'data da última mudança no sitemap' },
};

const TIPOS_COM_IMAGEM_PROPRIA = new Set(['campanhas/*', 'agenda/*', 'programas/*', 'indicadores/transferencias/*', 'indicadores/programas/*']);
/** Tipos com meta de tempo (R2). Os demais são medidos, e o excesso é só aviso. */
const TIPOS_COM_META_DE_TEMPO = new Set(['home', 'noticias', 'noticia/*', 'campanhas', 'campanhas/*', 'programas', 'programas/*', 'indicadores/transferencias/*']);
/** Com menos leituras que isto, o p95 é só a leitura mais lenta: vale a mediana. */
const LEITURAS_PARA_P95 = 20;
const MINIMO_DE_LINKS = { 'noticia/*': 3, 'campanhas/*': 3, 'programas/*': 3, 'agenda/*': 2 };
/** Manchete e nome de evento não são cortados para caber (o corte já trocou o sentido): o buscador encurta, e o excesso é só aviso. */
const TITULO_LIVRE = new Set(['noticia/*', 'agenda/*']);
const LISTA = ['CollectionPage', 'BreadcrumbList'];
const PAGINA = ['WebPage', 'BreadcrumbList'];
/** `@type` que cada tipo de página precisa declarar. Tipo fora do mapa não é cobrado. */
const TIPOS_LD_ESPERADOS = new Map(Object.entries({
  home: ['WebSite', 'Organization'],
  'noticia/*': ['NewsArticle', 'BreadcrumbList'],
  'agenda/*': ['Event', 'BreadcrumbList'],
  programas: ['ItemList', 'BreadcrumbList'],
  'indicadores/transferencias/*': ['BreadcrumbList'],
  'midia-kit': ['WebPage'],
  sobre: ['AboutPage', 'BreadcrumbList'],
  contato: ['ContactPage', 'BreadcrumbList'],
  ...Object.fromEntries(['noticias', 'flash', 'analises', 'entrevistas', 'opiniao', 'em-alta', 'agenda', 'executivos', 'editoria/*', 'indicadores', 'indicadores/transferencias'].map((t) => [t, LISTA])),
  ...Object.fromEntries(['campanhas', 'campanhas/*', 'campanhas/pro', 'programas/*', 'indicadores/milheiro', 'indicadores/cartoes', 'indicadores/metodologia', 'indicadores/programas/*', 'politica-editorial', 'correcoes', 'privacidade', 'termos', 'publicidade', 'the-loyal', 'pro'].map((t) => [t, PAGINA])),
}));
/** Ferramentas e listas que moram no mesmo endereço das páginas de item. */
const NAO_SAO_ITENS = new Set(['/campanhas/pro', '/programas/comparar']);

// ---------------------------------------------------------------- endereços

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
export const decodificar = (s) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (tudo, hex, dec, nome) => {
  if (nome) return ENTIDADES[nome.toLowerCase()] ?? tudo;
  const n = hex ? parseInt(hex, 16) : Number(dec);
  return n <= 0x10ffff ? String.fromCodePoint(n) : tudo;
});

const semBarraFinal = (caminho) => (caminho.length > 1 ? caminho.replace(/\/+$/, '') || '/' : caminho);

/** Páginas do sitemap na ordem publicada, sem repetição: [{ url, caminho, lastmod }]. */
export function lerSitemap(xml) {
  const porCaminho = new Map();
  for (const [, bloco] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = /<loc>\s*([^<]+?)\s*<\/loc>/.exec(bloco)?.[1];
    if (!loc || !URL.canParse(decodificar(loc))) continue;
    const u = new URL(decodificar(loc));
    const caminho = semBarraFinal(u.pathname) + u.search;
    if (!porCaminho.has(caminho)) porCaminho.set(caminho, { url: u.href, caminho, lastmod: /<lastmod>\s*([^<]+?)\s*<\/lastmod>/.exec(bloco)?.[1] ?? null });
  }
  return [...porCaminho.values()];
}

/** Página de item vira `secao/*`; as demais são o próprio caminho (cada lista é um tipo). */
export function tipoDaPagina(caminho) {
  const limpo = caminho.split('?')[0];
  if (limpo === '/') return 'home';
  if (NAO_SAO_ITENS.has(limpo)) return limpo.slice(1);
  const partes = limpo.split('/').filter(Boolean);
  if (partes.length === 1) return partes[0];
  if (partes[0] === 'indicadores' && partes.length === 2) return partes.join('/');
  return `${partes.slice(0, -1).join('/')}/*`;
}

const agrupar = (lista, chave) => {
  const grupos = new Map();
  for (const item of lista) {
    const k = chave(item);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(item);
  }
  return grupos;
};

/** Amostra estável: reparte as vagas entre os tipos, uma por vez, e espalha a escolha dentro de cada tipo. */
export function escolherAmostra(entradas, n) {
  if (n >= entradas.length) return entradas;
  const grupos = [...agrupar(entradas, (e) => tipoDaPagina(e.caminho)).values()].map((itens) => ({ itens, vagas: 0 }));
  for (let restam = n; restam > 0;) {
    for (const g of grupos) if (restam > 0 && g.vagas < g.itens.length) { g.vagas++; restam--; }
  }
  return grupos.flatMap(({ itens, vagas }) => Array.from({ length: vagas }, (_, i) => itens[Math.floor((i * itens.length) / vagas)]));
}

// ---------------------------------------------------------------- HTML

const SEM_FECHAMENTO = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const TEXTO_CRU = new Set(['script', 'style', 'title', 'textarea']);

function lerAtributos(texto) {
  const attrs = {};
  for (const m of texto.matchAll(/([^\s"'=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) attrs[m[1].toLowerCase()] ??= decodificar(m[2] ?? m[3] ?? m[4] ?? '');
  return attrs;
}

/** Árvore leve: só elementos, comentários e o texto cru de script e título. Basta para HTML gerado pelo React, sempre com fechamento. */
function montarArvore(html) {
  const raiz = { tag: '#raiz', attrs: {}, filhos: [], pai: null };
  let atual = raiz;
  const token = /<!--([\s\S]*?)-->|<(\/?)([a-zA-Z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  for (let m; (m = token.exec(html));) {
    if (m[1] !== undefined) { atual.filhos.push({ comentario: m[1], pai: atual }); continue; }
    const tag = m[3].toLowerCase();
    if (m[2]) {
      let aberto = atual;
      while (aberto && aberto.tag !== tag) aberto = aberto.pai;
      if (aberto) atual = aberto.pai;
      continue;
    }
    const no = { tag, attrs: lerAtributos(m[4]), filhos: [], pai: atual };
    atual.filhos.push(no);
    if (TEXTO_CRU.has(tag)) {
      const fecho = new RegExp(`</${tag}\\s*>`, 'gi');
      fecho.lastIndex = token.lastIndex;
      const fim = fecho.exec(html);
      no.texto = html.slice(token.lastIndex, fim ? fim.index : html.length);
      token.lastIndex = fim ? fecho.lastIndex : html.length;
    } else if (!SEM_FECHAMENTO.has(tag) && !m[4].endsWith('/')) atual = no;
  }
  return raiz;
}

function* percorrer(no) {
  for (const filho of no.filhos ?? []) if (filho.tag) { yield filho; yield* percorrer(filho); }
}

const temAncestral = (no, tags) => { for (let p = no.pai; p; p = p.pai) if (tags.has(p.tag)) return true; return false; };

/** O React envia o trecho lento num `<div hidden id="S:n">` depois do rodapé e o script `$RC`/`$RS` o põe no lugar do `<template>`. Aqui se faz a mesma troca. */
function recolocarTrechos(raiz) {
  const nos = [...percorrer(raiz)];
  const porId = new Map(nos.filter((n) => n.attrs.id).map((n) => [n.attrs.id, n]));
  const scripts = nos.filter((n) => n.tag === 'script').map((n) => n.texto).join('\n');
  for (const [, funcao, a, b] of scripts.matchAll(/\$R([CRS])\("([^"]+)","([^"]+)"/g)) {
    const [vaga, trecho] = (funcao === 'S' ? [b, a] : [a, b]).map((id) => porId.get(id));
    if (!vaga || !trecho) continue;
    const irmaos = vaga.pai.filhos;
    const inicio = irmaos.indexOf(vaga);
    let fim = inicio + 1;
    if (funcao !== 'S') { // a espera (esqueleto) vai do template até o fim da fronteira, `<!--/$-->`
      for (let nivel = 0; fim < irmaos.length; fim++) {
        const c = irmaos[fim].comentario;
        if (c === '/$' && nivel-- === 0) break;
        if (/^\$[?!~]?$/.test(c ?? '')) nivel++;
      }
    }
    trecho.pai.filhos.splice(trecho.pai.filhos.indexOf(trecho), 1);
    for (const f of trecho.filhos) f.pai = vaga.pai;
    irmaos.splice(irmaos.indexOf(vaga), fim - inicio, ...trecho.filhos);
  }
}

const MOLDURA = new Set(['header', 'footer', 'nav']);
/** Elementos do conteúdo: dentro de `<main>`; sem ele, tudo que não é cabeçalho, rodapé ou menu. */
function elementosDoConteudo(nos) {
  const dentro = nos.filter((n) => temAncestral(n, new Set(['main'])));
  return nos.some((n) => n.tag === 'main') ? dentro : nos.filter((n) => !temAncestral(n, MOLDURA));
}

/** Folhas de estilo da página, na ordem. */
export const folhasDeEstilo = (html) => [...percorrer(montarArvore(html))]
  .filter((n) => n.tag === 'link' && n.attrs.rel === 'stylesheet' && n.attrs.href).map((n) => n.attrs.href);

/** `@type` dos objetos de primeiro nível de um bloco, contando lista e `@graph`. */
function tiposDoBloco(texto) {
  let dados;
  try { dados = JSON.parse(texto); } catch { return []; } // bloco inválido é da regra `json-ld`
  return [dados].flat().flatMap((o) => o?.['@graph'] ?? [o]).flatMap((o) => o?.['@type'] ?? []);
}

/** O que as regras precisam de uma página. `css`: regras de `lerRegrasCss`; `cssCompleto` falso = alguma folha não foi lida. */
export function extrairPagina(html, { url, css = [], cssCompleto = true }) {
  const raiz = montarArvore(html);
  recolocarTrechos(raiz);
  const nos = [...percorrer(raiz)];
  const meta = (nome) => nos.find((n) => n.tag === 'meta' && (n.attrs.name ?? n.attrs.property)?.toLowerCase() === nome)?.attrs.content?.trim() ?? null;
  const titulo = nos.find((n) => n.tag === 'title' && !temAncestral(n, new Set(['svg'])))?.texto;
  const conteudo = elementosDoConteudo(nos);
  const origem = new URL(url).origin;
  const blocosLd = nos.filter((n) => n.tag === 'script' && n.attrs.type === 'application/ld+json').map((n) => n.texto);
  const links = new Set();
  for (const a of conteudo) {
    if (a.tag !== 'a' || !a.attrs.href || !URL.canParse(a.attrs.href, url)) continue;
    const destino = new URL(a.attrs.href, url);
    if (destino.origin === origem) links.add(semBarraFinal(destino.pathname));
  }
  return {
    titulo: titulo === undefined ? null : decodificar(titulo).trim(),
    descricao: meta('description'),
    robots: nos.filter((n) => n.tag === 'meta' && /^(?:robots|googlebot)$/i.test(n.attrs.name ?? '')).map((n) => n.attrs.content?.trim()).filter(Boolean).join(', ') || null,
    canonica: nos.find((n) => n.tag === 'link' && n.attrs.rel === 'canonical')?.attrs.href ?? null,
    ogImagem: meta('og:image'),
    h1: nos.filter((n) => n.tag === 'h1').length,
    jsonLd: blocosLd.map((texto) => {
      try { JSON.parse(texto); return null; } catch (e) { return e.message; }
    }),
    tiposLd: [...new Set(blocosLd.flatMap(tiposDoBloco))],
    imagens: conteudo.filter((n) => n.tag === 'img').map((n) => ({ src: n.attrs.src ?? '', reserva: reservaDeEspaco(n, css, cssCompleto) })),
    links: [...links],
  };
}

// ---------------------------------------------------------------- espaço das imagens

const DECLARA_ESPACO = /(?:^|;)\s*(?:aspect-ratio\s*:\s*(?!auto\s*(?:;|$|!))|height\s*:\s*[^;%]*\d(?:px|rem|em|vh|svh|vw)\b)/i;
const NIVEIS_DA_MOLDURA = 3;

/** Regras que reservam espaço. `certa` falsa = vale só em parte das telas ou usa seletor que este leitor não entende por inteiro. */
export function lerRegrasCss(css) {
  const regras = [];
  const blocos = [];
  const token = /([^{};]*)([{};])/g;
  const texto = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (let m; (m = token.exec(texto));) {
    const topo = blocos.at(-1);
    if (m[2] === '{') { blocos.push({ cabeca: m[1].trim(), corpo: '' }); continue; }
    if (topo) topo.corpo += m[1] + (m[2] === ';' ? ';' : '');
    if (m[2] === ';' || !topo) continue;
    blocos.pop();
    if (topo.cabeca.startsWith('@') || !DECLARA_ESPACO.test(topo.corpo)) continue;
    const emParteDasTelas = blocos.some((b) => /^@(?:media|container|supports)/i.test(b.cabeca));
    for (const seletor of topo.cabeca.split(/,(?![^(]*\))/)) {
      const compilado = compilarSeletor(seletor.trim());
      if (compilado) regras.push({ partes: compilado.partes, certa: compilado.certo && !emParteDasTelas });
    }
  }
  return regras;
}

function compilarSeletor(seletor) {
  if (/::|:(?:before|after)\b/.test(seletor)) return null;
  const simples = seletor.replace(/:[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?|\[[^\]]*\]/g, '');
  const partes = [];
  let filho = false;
  for (const p of simples.replace(/([>+~])/g, ' $1 ').trim().split(/\s+/)) {
    if (/^[>+~]$/.test(p)) { filho = p === '>'; continue; }
    partes.push({ tag: /^[a-z][\w-]*/i.exec(p)?.[0].toLowerCase() ?? null, classes: [...p.matchAll(/\.([\w-]+)/g)].map((m) => m[1]), id: /#([\w-]+)/.exec(p)?.[1] ?? null, filho });
    filho = false;
  }
  const ultima = partes.at(-1);
  if (!ultima || (!ultima.tag && !ultima.classes.length && !ultima.id)) return null;
  return { partes, certo: simples === seletor && !/[+~\\]/.test(seletor) };
}

const casaParte = (no, p) => (!p.tag || p.tag === no.tag) && (!p.id || p.id === no.attrs.id) && p.classes.every((c) => (no.attrs.class ?? '').split(/\s+/).includes(c));
function casaSeletor(no, partes, i = partes.length - 1) {
  if (!casaParte(no, partes[i])) return false;
  if (i === 0) return true;
  for (let p = no.pai; p; p = p.pai) {
    if (casaSeletor(p, partes, i - 1)) return true;
    if (partes[i].filho) return false;
  }
  return false;
}

/** 'sim', 'nao' ou 'talvez' (não dá para afirmar sem abrir a página num navegador). */
function reservaDeEspaco(img, css, cssCompleto) {
  if (/^\d+$/.test(img.attrs.width ?? '') && /^\d+$/.test(img.attrs.height ?? '')) return 'sim';
  let talvez = !cssCompleto;
  for (let no = img, nivel = 0; no && no.tag !== 'main' && no.tag !== 'body' && nivel <= NIVEIS_DA_MOLDURA; no = no.pai, nivel++) {
    if (DECLARA_ESPACO.test(no.attrs.style ?? '')) return 'sim';
    for (const regra of css) if (casaSeletor(no, regra.partes)) { if (regra.certa) return 'sim'; talvez = true; }
  }
  return talvez ? 'talvez' : 'nao';
}

// ---------------------------------------------------------------- regras

const letras = (s) => [...s].length;
const quantil = (ordenados, q) => ordenados[Math.max(0, Math.ceil(ordenados.length * q) - 1)];

/** Tempo por tipo de página: { tipo: { n, mediana, p95 } }. */
export function temposPorTipo(paginas) {
  const saida = {};
  for (const [tipo, grupo] of agrupar(paginas, (p) => p.tipo)) {
    const t = grupo.flatMap((p) => p.tempos ?? []).sort((a, b) => a - b);
    if (t.length) saida[tipo] = { n: t.length, mediana: quantil(t, 0.5), p95: quantil(t, 0.95) };
  }
  return saida;
}

function problemaDeTamanho(texto, min, max) {
  if (!texto) return 'ausente';
  const n = letras(texto);
  return n < min || n > max ? `${n} letras: ${texto}` : null;
}

/** Regras que olham uma página por vez: { regra: (pagina) => problema | null }. */
const POR_PAGINA = {
  noindex: (p) => { const r = [p.robots, p.xRobots].filter(Boolean).join(', '); return /\bnoindex\b|(?<!max-image-preview:\s*)\bnone\b/i.test(r) ? r : null; },
  canonica: (p) => {
    if (!p.canonica) return 'ausente';
    return URL.canParse(p.canonica) && new URL(p.canonica).href === new URL(p.url).href ? null : p.canonica;
  },
  h1: (p) => (p.h1 === 1 ? null : `${p.h1} h1`),
  titulo: (p) => problemaDeTamanho(p.titulo, 1, LIMITES.tituloMax),
  descricao: (p) => problemaDeTamanho(p.descricao, LIMITES.descricaoMin, LIMITES.descricaoMax),
  'json-ld': (p) => p.jsonLd.filter(Boolean).join(' | ') || null,
  'json-ld-tipos': (p) => {
    const faltam = (TIPOS_LD_ESPERADOS.get(p.tipo) ?? []).filter((t) => !p.tiposLd.includes(t));
    return faltam.length ? `falta ${faltam.join(', ')}` : null;
  },
  'og-imagem': (p) => {
    if (!TIPOS_COM_IMAGEM_PROPRIA.has(p.tipo)) return null;
    if (!p.ogImagem) return 'ausente';
    return /\/og\/padrao\.png(?:$|[?#])/.test(p.ogImagem) ? p.ogImagem : null;
  },
};

function repetidos(paginas, campo) {
  const grupos = agrupar(paginas.filter((p) => p[campo]), (p) => p[campo].toLowerCase().replace(/\s+/g, ' '));
  return [...grupos.values()].filter((g) => g.length > 1).flatMap((g) => g.map((p) => ({ pagina: p.caminho, valor: `${g.length} páginas: ${p[campo]}` })));
}

function linksRecebidos(paginas) {
  const origens = new Map(paginas.map((p) => [p.caminho, new Set()]));
  for (const p of paginas) for (const destino of p.links) if (destino !== p.caminho) origens.get(destino)?.add(p.caminho);
  return paginas.flatMap((p) => {
    const minimo = MINIMO_DE_LINKS[p.tipo];
    const n = origens.get(p.caminho).size;
    return minimo && n < minimo ? [{ pagina: p.caminho, valor: `${n} de ${minimo}` }] : [];
  });
}

function espacoDasImagens(paginas) {
  return paginas.flatMap((p) => [['nao', 'erro', 'sem espaço reservado'], ['talvez', 'aviso', 'sem width e height, espaço não confirmado']].flatMap(([reserva, severidade, texto]) => {
    const ruins = p.imagens.filter((i) => i.reserva === reserva);
    return ruins.length ? [{ pagina: p.caminho, severidade, valor: `${ruins.length} de ${p.imagens.length} ${texto}: ${ruins[0].src.slice(0, 160)}` }] : [];
  }));
}

function temposFora(paginas) {
  return Object.entries(temposPorTipo(paginas)).filter(([, t]) => t.mediana > LIMITES.medianaMs || (t.n >= LEITURAS_PARA_P95 && t.p95 > LIMITES.p95Ms))
    .map(([tipo, t]) => ({ pagina: tipo, severidade: TIPOS_COM_META_DE_TEMPO.has(tipo) ? 'erro' : 'aviso', valor: `mediana ${t.mediana} ms, p95 ${t.p95} ms, ${t.n} leituras` }));
}

/**
 * paginas: [{ caminho, url, tipo, lastmod, status, problema?, tempos, ...extrairPagina() }]; `completo` = o sitemap inteiro foi pedido.
 * Devolve { achados: [{ regra, severidade, pagina, valor }], naoAplicadas: { regra: motivo } }.
 */
export function aplicarRegras({ paginas, completo, soRegras = Object.keys(REGRAS) }) {
  const boas = paginas.filter((p) => p.status === 200);
  const semResposta = paginas.filter((p) => !p.status || p.status >= 500 || p.status === 429).length;
  const naoAplicadas = {};
  const executar = {
    status: () => paginas.filter((p) => p.status !== 200).map((p) => ({ pagina: p.caminho, valor: p.problema ?? `HTTP ${p.status}` })),
    'titulo-repetido': () => repetidos(boas, 'titulo'),
    'descricao-repetida': () => repetidos(boas, 'descricao'),
    'imagem-espaco': () => espacoDasImagens(boas),
    'links-recebidos': () => {
      if (completo && !semResposta) return linksRecebidos(boas);
      naoAplicadas['links-recebidos'] = completo ? `${semResposta} página(s) sem resposta: a contagem ficaria incompleta` : 'exige o site inteiro (sem --amostra)';
      return [];
    },
    tempo: () => temposFora(boas),
    lastmod: () => paginas.filter((p) => !p.lastmod).map((p) => ({ pagina: p.caminho, valor: 'ausente' })),
  };
  for (const [regra, problemaDe] of Object.entries(POR_PAGINA)) {
    executar[regra] = () => boas.flatMap((p) => { const valor = problemaDe(p); return valor ? [{ pagina: p.caminho, valor }] : []; });
  }
  const titulos = executar.titulo;
  const livres = new Set(boas.filter((p) => p.titulo && TITULO_LIVRE.has(p.tipo)).map((p) => p.caminho));
  executar.titulo = () => titulos().map((a) => (livres.has(a.pagina) ? { ...a, severidade: 'aviso' } : a));
  const achados = Object.keys(REGRAS).filter((r) => soRegras.includes(r))
    .flatMap((regra) => executar[regra]().map((a) => ({ regra, severidade: REGRAS[regra].severidade, ...a })));
  return { achados, naoAplicadas };
}

/** Contagem por regra: { regra: { erros, avisos } }. */
export function contarPorRegra(achados, regras) {
  return Object.fromEntries(regras.map((regra) => {
    const da = achados.filter((a) => a.regra === regra);
    const erros = da.filter((a) => a.severidade === 'erro').length;
    return [regra, { erros, avisos: da.length - erros }];
  }));
}

/** Compara só as regras aplicadas e as páginas lidas nas duas vezes: { regra: { novos: [pagina], resolvidos: [pagina] } }. */
export function compararComBase(atual, anterior) {
  const aplicadas = (r) => r.regras.filter((x) => !(x in r.naoAplicadas));
  const lidas = (r) => new Set(r.paginas.flatMap((p) => [p.caminho, p.tipo]));
  const [lidasAgora, lidasAntes] = [lidas(atual), lidas(anterior)];
  const comuns = (r, regra) => new Set(r.achados.filter((a) => a.regra === regra && a.severidade === REGRAS[regra].severidade && lidasAgora.has(a.pagina) && lidasAntes.has(a.pagina)).map((a) => a.pagina));
  return Object.fromEntries(aplicadas(atual).filter((r) => aplicadas(anterior).includes(r)).map((regra) => {
    const [agora, antes] = [comuns(atual, regra), comuns(anterior, regra)];
    return [regra, { novos: [...agora].filter((p) => !antes.has(p)), resolvidos: [...antes].filter((p) => !agora.has(p)) }];
  }));
}

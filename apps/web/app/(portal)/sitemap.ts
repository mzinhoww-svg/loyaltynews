import { lerExecutivos } from './_lib/executivos';
import { theLoyalInscricaoAberta } from '@/lib/portal-formularios';
import { comCache, TTL_MS, VELHO_MS } from '@/lib/cache-leitura';
import type { MetadataRoute } from 'next';
import { EDITORIAS } from './_lib/editorias';
import { flags } from './_lib/flags';
import { isProductionEnv } from './_lib/indexing';
import { INFO_SLUGS } from './_lib/institutional';
import { SITE_URL } from './_lib/site';
import { getSource } from './_lib/source';
import type { Article, ContentType } from './_lib/types';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { lerListaProgramas, programasLigados } from './_lib/programas';
import { campanhasDeExemplo, campanhasLigadas, lerListaCampanhas } from './_lib/campanhas-ln';
import { executivoNoSitemap } from '@/lib/executivos-indice';
import { diretorioIntelligenceAtivo } from '@/lib/intelligence-diretorio';
import { runtimeFlags } from '@/lib/runtime-flags';
import { lerFormato } from './_lib/lista-vazia-fonte';
import { maisRecente } from './_lib/data-lista';
import { diaSP } from './_lib/dia-sp';
import { contasNoAr } from '@/lib/contas/calendario';
import { atualizadoDe, estudosNoAr, guiasNoAr } from '@/conteudo';
import { regraPara } from './_lib/redirects';
import { lerRedirecionamentos } from './_lib/redirects-lidos';
import { listarArtigos } from '@/lib/blog/leitura';
import { campanhasNoIndice, paresNoIndice } from './_lib/seo-textos';
import { lerCampanhas, lerCartoes, lerMilheiro } from './_lib/campanhas';
import { temPublicado } from './_lib/lista-vazia';
import { totalWebinarsPublicos, webinarsLigados } from './webinars/_components/dados';
import { estudosLigados, lerEstudos } from './pro/estudos/_lib/dados';
import { fornecedoresLigados, lerFornecedores } from './pro/fornecedores/_dados';

// Decidido em tempo de execução (APP_ENV): fora de produção o sitemap é vazio.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const src = getSource();
  /**
   * Etapa A do go-live (auditoria de produção de 25/11): o sitemap lista as URLs reais MESMO com o noindex ainda ligado
   * (`PORTAL_INDEXAVEL` ausente). Assim dá para provar sitemap + canonical no domínio certo ANTES de abrir o índice — a
   * ordem obrigatória é essa, nunca o contrário. Continua vazio fora de produção, na vitrine, com fonte MOCK ou com
   * `noindex` publicado de propósito no Studio (aí o portal está sendo escondido de propósito).
   */
  if (!isProductionEnv() || src.kind === 'mock' || (await src.getSiteConfig())?.seo?.noindex) return [];

  const [fixas, pessoas, blog, regras] = await Promise.all([lerParteGuardada(), entradasDeExecutivos(), entradasDoBlog(), src.kind === 'api' ? lerRedirecionamentos() : []]);
  // endereço que o Studio redireciona não é página: o proxy responde 301/302
  return [...fixas, ...pessoas, ...blog].filter((e) => !regraPara({ pathname: new URL(e.url).pathname, search: '' }, regras));
}

async function lerParteGuardada(): Promise<MetadataRoute.Sitemap> {
  // mapa parcial de menos de 60 s: uma fonte fora do ar não faz cada pedido montar tudo de novo
  const parcial = await comCache<MetadataRoute.Sitemap>('sitemap-parcial', async () => null, { velhoMs: TTL_MS });
  if (parcial) return parcial;
  try {
    // Com o diretório de pessoas ligado não há dado velho: perfil removido sai em até 60 s.
    const velhoMs = diretorioIntelligenceAtivo() ? TTL_MS : VELHO_MS;
    return (await comCache('sitemap', montar, { velhoMs })) ?? [];
  } catch (e) {
    if (e instanceof SitemapIncompleto) return (await comCache('sitemap-parcial', async () => e.entradas, { velhoMs: TTL_MS })) ?? [];
    throw e;
  }
}

/**
 * Executivos do setor, fora da parte guardada: a lista pública vale no máximo 60 s e não tem dado velho, então quem pede remoção sai do
 * mapa nesse prazo sem encurtar a validade do resto. A lista só entra quando a página existe (null = desligada). Sem data: a base só
 * guarda o mês da coleta.
 */
async function entradasDeExecutivos(): Promise<MetadataRoute.Sitemap> {
  const lista = await lerExecutivos();
  if (lista === null || lista === 'erro') return [];
  return [
    { url: `${SITE_URL}/executivos`, changeFrequency: 'weekly', priority: 0.6 },
    ...lista.items.filter((x) => executivoNoSitemap(x)).map((x) => ({ url: `${SITE_URL}/executivos/${x.id}`, changeFrequency: 'monthly' as const, priority: 0.4 })),
  ];
}

/** Blog, fora da parte guardada: o artigo entra no mapa no instante em que é publicado, e a data acompanha cada atualização. */
async function entradasDoBlog(): Promise<MetadataRoute.Sitemap> {
  const artigos = (await listarArtigos()) ?? [];
  if (!artigos.length) return [];
  const datas = artigos.map((a) => a.updatedAt.toISOString());
  return [
    { url: `${SITE_URL}/blog`, lastModified: datas.reduce((x, y) => (x > y ? x : y)), changeFrequency: 'daily', priority: 0.7 },
    ...artigos.map((a, i) => ({ url: `${SITE_URL}/blog/${a.slug}`, lastModified: datas[i], changeFrequency: 'monthly' as const, priority: 0.7 })),
  ];
}

/** Alguma leitura falhou: o mapa parcial atende este pedido, fica guardado por 60 s e não substitui o último completo. */
class SitemapIncompleto extends Error {
  constructor(readonly entradas: MetadataRoute.Sitemap) {
    super('sitemap incompleto');
  }
}

const POR_PAGINA = 100;
const MAX_PAGINAS = 50;
const PAGINAS_POR_VEZ = 3;

/** Todas as matérias publicadas, na ordem da fonte. `completa` = nenhuma página falhou. */
async function lerMaterias(): Promise<{ itens: Article[]; completa: boolean }> {
  const src = getSource();
  const primeira = await src.getLatest({ page: 1, pageSize: POR_PAGINA });
  const paginas = [primeira];
  const total = Math.min(MAX_PAGINAS, Math.ceil(primeira.total / (primeira.pageSize || POR_PAGINA)));
  // poucas por vez: o banco tem 5 conexões para o site inteiro e cada página traz 100 matérias com o corpo
  for (let p = 2; p <= total; p += PAGINAS_POR_VEZ) {
    const lote = Array.from({ length: Math.min(PAGINAS_POR_VEZ, total - p + 1) }, (_, i) => src.getLatest({ page: p + i, pageSize: POR_PAGINA }));
    paginas.push(...(await Promise.all(lote)));
  }
  return { itens: paginas.flatMap((p) => p.items), completa: !paginas.some((p) => p.unavailable) };
}

async function lerDiretorio() {
  if (!diretorioIntelligenceAtivo()) return null;
  const src = getSource();
  const [empresas, pessoas, moves] = await Promise.all([src.getCompanyDirectory(), src.getPeopleDirectory(), src.getMovesFeed()]);
  return { empresas, pessoas, moves };
}

async function montar(): Promise<MetadataRoute.Sitemap> {
  const src = getSource();

  // A home sai sem barra final, igual ao canonical do layout (`SITE_URL`); barra a mais criaria duas URLs para a mesma página.
  const abs = (p: string) => (p === '/' ? SITE_URL : `${SITE_URL}${p}`);
  // formatos, ranking, milheiro e cartões só entram com item (mesma regra do noindex de cada página)
  const [formatos, emAlta, materias, eventos, mercado, milheiro, cartoes, diretorio, listaProgramas, campanhas, webinars, estudos, fornecedores] = await Promise.all([
    Promise.all(([['/flash', 'flash'], ['/analises', 'analise'], ['/entrevistas', 'entrevista'], ['/opiniao', 'opiniao']] as const).map(async ([path, tipo]) => ({ path, tipo, ...(await lerFormato(tipo)) }))),
    src.getTrending('24h', { exigir: true }).catch(() => null),
    lerMaterias(),
    src.listEvents(),
    marketDataAtivo() ? lerCampanhas() : undefined,
    marketDataAtivo() ? lerMilheiro() : undefined,
    marketDataAtivo() ? lerCartoes() : undefined,
    lerDiretorio(),
    programasLigados() ? lerListaProgramas() : undefined,
    // exemplos nunca entram
    campanhasLigadas() && !campanhasDeExemplo() ? lerListaCampanhas() : undefined,
    webinarsLigados() ? totalWebinarsPublicos() : undefined,
    estudosLigados() ? lerEstudos() : undefined,
    fornecedoresLigados() ? lerFornecedores(null) : undefined,
  ]);
  // undefined = desligado; null = leitura falhou. O milheiro fica fora da conta: sem a primeira foto do motor ele também responde null.
  const completo = materias.completa && !eventos.unavailable && !formatos.some((f) => f.falhou)
    && [emAlta, mercado, cartoes, listaProgramas, campanhas, webinars, estudos, fornecedores].every((x) => x !== null)
    && (!diretorio || [diretorio.empresas, diretorio.pessoas, diretorio.moves].every((x) => x.status === 'ok'));

  // `lastmod` só com data vinda do dado (data-lista). Página sem data própria (institucionais, metodologia, mídia kit, Pro) fica sem o campo.
  const dataDaMateria = (a: Article) => maisRecente([a.updatedAt]) ?? maisRecente([a.publishedAt]);
  const daMateriaMaisNova = (vale: (a: Article) => boolean = () => true) => maisRecente(materias.itens.filter(vale).map(dataDaMateria));
  const doTipo = (t: ContentType) => daMateriaMaisNova((a) => a.contentType === t);
  const dosPares = maisRecente((mercado?.pares ?? []).map((p) => p.ultima?.vistaEm));
  const datas: Record<string, string | undefined> = {
    '/': daMateriaMaisNova(),
    '/noticias': daMateriaMaisNova(),
    ...Object.fromEntries(formatos.map((f) => [f.path, doTipo(f.tipo)])),
    '/em-alta': maisRecente((emAlta ?? []).map(dataDaMateria)),
    '/agenda': maisRecente(eventos.items.map((ev) => ev.updatedAt)),
    '/indicadores': dosPares,
    '/indicadores/transferencias': dosPares,
    // a mediana corre com o tempo e não tem data de item: vale o dia da foto, porque o motor refaz a foto de hora em hora
    '/indicadores/milheiro': milheiro ? diaSP(milheiro.atualizadoEm) : undefined,
    '/indicadores/cartoes': maisRecente((cartoes?.cartoes ?? []).map((c) => c.conferidoEm)),
  };

  const staticPaths = [
    '/', '/noticias', ...formatos.filter((f) => f.tem).map((f) => f.path), ...(emAlta?.length ? ['/em-alta'] : []), '/agenda',
    '/midia-kit', '/imprensa',
    ...(contasNoAr().length ? ['/calculadoras'] : []),
    ...(estudos?.some((e) => e.slug === 'anuario-campanhas-fidelidade-2026') ? ['/anuario-2026'] : []),
    ...(diretorioIntelligenceAtivo() ? ['/moves', '/intelligence', '/intelligence/empresas', '/intelligence/pessoas'] : []),
    ...(theLoyalInscricaoAberta() ? ['/the-loyal'] : []),
    ...(flags.podcast ? ['/podcast'] : []),
    ...(marketDataAtivo() ? ['/indicadores', '/indicadores/transferencias', ...(temPublicado(milheiro?.programas.length) ? ['/indicadores/milheiro'] : []), ...(temPublicado(cartoes?.cartoes.length) ? ['/indicadores/cartoes'] : []), '/indicadores/metodologia'] : []),
  ];
  const entries: MetadataRoute.Sitemap = [
    ...staticPaths.map((p) => ({ url: abs(p), lastModified: datas[p], changeFrequency: 'daily' as const, priority: p === '/' ? 1 : 0.7 })),
    ...EDITORIAS.map((e) => ({ url: abs(`/editoria/${e.slug}`), lastModified: daMateriaMaisNova((a) => a.editoriaSlug === e.slug), changeFrequency: 'daily' as const, priority: 0.8 })),
    ...INFO_SLUGS.map((s) => ({ url: abs(`/${s}`), changeFrequency: 'yearly' as const, priority: 0.3 })),
  ];

  for (const a of materias.itens) {
    entries.push({ url: abs(`/noticia/${a.slug}`), lastModified: dataDaMateria(a), changeFrequency: 'weekly', priority: 0.6 });
  }
  for (const ev of eventos.items) {
    if (ev.status === 'validado') entries.push({ url: abs(`/agenda/${encodeURIComponent(ev.slug)}`), lastModified: maisRecente([ev.updatedAt]), changeFrequency: 'weekly', priority: 0.5 });
  }
  // Market Data: um endereço por par de transferência com histórico próprio e por programa que aparece nos pares.
  if (mercado) {
    for (const p of paresNoIndice(mercado.pares)) entries.push({ url: abs(`/indicadores/transferencias/${encodeURIComponent(p.slug)}`), lastModified: maisRecente([p.ultima?.vistaEm]), changeFrequency: 'daily', priority: 0.7 });
    const programas = new Set(mercado.pares.flatMap((p) => [p.origem?.id, p.destino?.id]).filter((x): x is string => Boolean(x)));
    for (const id of programas) entries.push({ url: abs(`/indicadores/programas/${id}`), lastModified: maisRecente(mercado.pares.filter((p) => p.origem?.id === id || p.destino?.id === id).map((p) => p.ultima?.vistaEm)), changeFrequency: 'daily', priority: 0.6 });
  }
  // Diretório do Intelligence (empresas, pessoas, moves) só entra com a flag intelligenceDiretorio ligada.
  if (diretorio) {
    const { empresas, pessoas, moves } = diretorio;
    // Perfis do Intelligence: empresas e pessoas verificadas. Vêm do DADO, não de lista escrita à mão; só entram os que a
    // fonte entrega como publicáveis (a pessoa sem diretório disponível não entra).
    if (empresas.status === 'ok') {
      for (const c of empresas.items) {
        entries.push({ url: abs(`/intelligence/empresas/${c.id}`), lastModified: maisRecente([c.validatedAt]), changeFrequency: 'weekly', priority: 0.6 });
      }
    }
    if (pessoas.status === 'ok' && pessoas.available) {
      for (const p of pessoas.items) {
        entries.push({ url: abs(`/intelligence/pessoas/${p.id}`), lastModified: maisRecente(p.roles.map((x) => x.validatedAt)), changeFrequency: 'weekly', priority: 0.5 });
      }
    }
    // Moves confirmados (cada um tem página própria, com a fonte do antes e do depois).
    if (moves.status === 'ok' && moves.available) {
      for (const m of moves.items) {
        entries.push({ url: abs(`/moves/${m.id}`), lastModified: maisRecente([m.observedOn]), changeFrequency: 'monthly', priority: 0.4 });
      }
    }
  }
  // LN 2027 (flag lnProgramas): lista e cada programa publicado, lido da base a cada geração (atualiza ao publicar). Comparação fica fora (noindex).
  if (listaProgramas) {
    entries.push({ url: abs('/programas'), lastModified: maisRecente(listaProgramas.programas.map((p) => p.verificadoEm)), changeFrequency: 'daily', priority: 0.8 });
    for (const p of listaProgramas.programas) entries.push({ url: abs(`/programas/${p.slug}`), lastModified: maisRecente([p.verificadoEm]), changeFrequency: 'weekly', priority: 0.7 });
  }
  // LN 2027 (flag lnCampanhas): calendário e cada campanha; encerradas continuam (o histórico tem valor de busca).
  if (campanhas) {
    const daCampanha = (c: { verificadaEm: string | null; vistaEm: string }) => maisRecente([c.verificadaEm]) ?? maisRecente([c.vistaEm]);
    const maisNova = maisRecente(campanhas.campanhas.map(daCampanha));
    entries.push({ url: abs('/campanhas'), lastModified: maisNova, changeFrequency: 'daily', priority: 0.8 }, { url: abs('/campanhas/pro'), lastModified: maisNova, changeFrequency: 'weekly', priority: 0.6 });
    for (const c of campanhasNoIndice(campanhas.campanhas)) entries.push({ url: abs(`/campanhas/${c.slug}`), lastModified: daCampanha(c), changeFrequency: c.status === 'encerrada' ? 'monthly' : 'daily', priority: c.status === 'encerrada' ? 0.4 : 0.7 });
  }
  // Guias e estudos: guardados no repositório; só os que já chegaram no dia de publicação.
  for (const [secao, itens] of [['guias', guiasNoAr()], ['estudos', estudosNoAr()]] as const) {
    if (!itens.length) continue;
    entries.push({ url: abs(`/${secao}`), lastModified: maisRecente(itens.map(atualizadoDe)), changeFrequency: 'weekly', priority: 0.8 });
    for (const c of itens) entries.push({ url: abs(`/${secao}/${c.slug}`), lastModified: atualizadoDe(c), changeFrequency: 'monthly', priority: 0.8 });
  }
  // LN Pro (flag lnPro, DP-142): vitrine dos produtos Pro.
  if (runtimeFlags().lnPro === true) entries.push({ url: abs('/pro'), changeFrequency: 'weekly', priority: 0.6 });
  // Listas que nascem vazias (webinars, estudos, fornecedores): só entram com 1 item publicado; vazias são noindex (_lib/lista-vazia).
  if (temPublicado(webinars)) entries.push({ url: abs('/webinars'), changeFrequency: 'weekly', priority: 0.6 });
  if (temPublicado(estudos?.length)) entries.push({ url: abs('/pro/estudos'), lastModified: maisRecente(estudos!.map((e) => e.publicadoEm)), changeFrequency: 'weekly', priority: 0.6 });
  if (temPublicado(fornecedores?.length)) entries.push({ url: abs('/pro/fornecedores'), changeFrequency: 'weekly', priority: 0.6 });
  // o mesmo endereço pode vir de duas listas (campanha lida por duas fontes): uma vez só
  const vistos = new Set<string>();
  const unicas = entries.filter((e) => !vistos.has(e.url) && vistos.add(e.url));
  if (!completo) throw new SitemapIncompleto(unicas);
  return unicas;
}

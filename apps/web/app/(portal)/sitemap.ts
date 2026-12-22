import { lerExecutivos } from './_lib/executivos';
import { theLoyalInscricaoAberta } from '@/lib/portal-formularios';
import type { MetadataRoute } from 'next';
import { EDITORIAS } from './_lib/editorias';
import { flags } from './_lib/flags';
import { isProductionEnv } from './_lib/indexing';
import { INFO_SLUGS } from './_lib/institutional';
import { SITE_URL } from './_lib/site';
import { getSource } from './_lib/source';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { lerListaProgramas, programasLigados } from './_lib/programas';
import { campanhasDeExemplo, campanhasLigadas, lerListaCampanhas } from './_lib/campanhas-ln';
import { diretorioIntelligenceAtivo } from '@/lib/intelligence-diretorio';
import { runtimeFlags } from '@/lib/runtime-flags';
import { formatoTemMateria } from './_lib/lista-vazia-fonte';
import { campanhasNoIndice, paresNoIndice } from './_lib/seo-textos';
import { lerCampanhas } from './_lib/campanhas';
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

  // A home sai sem barra final, igual ao canonical do layout (`SITE_URL`); barra a mais criaria duas URLs para a mesma página.
  const abs = (p: string) => (p === '/' ? SITE_URL : `${SITE_URL}${p}`);
  // formatos e ranking só entram com matéria (mesma regra do noindex de cada página)
  const [formatos, emAlta] = await Promise.all([
    Promise.all(([['/flash', 'flash'], ['/analises', 'analise'], ['/entrevistas', 'entrevista'], ['/opiniao', 'opiniao']] as const).map(async ([path, tipo]) => ({ path, tem: await formatoTemMateria(tipo) }))),
    src.getTrending('24h'),
  ]);
  const staticPaths = [
    '/', '/noticias', ...formatos.filter((f) => f.tem).map((f) => f.path), ...(emAlta.length ? ['/em-alta'] : []), '/agenda',
    '/midia-kit',
    ...(diretorioIntelligenceAtivo() ? ['/moves', '/intelligence', '/intelligence/empresas', '/intelligence/pessoas'] : []),
    ...(theLoyalInscricaoAberta() ? ['/the-loyal'] : []),
    ...(flags.podcast ? ['/podcast'] : []),
    ...(marketDataAtivo() ? ['/indicadores', '/indicadores/transferencias', '/indicadores/milheiro', '/indicadores/cartoes', '/indicadores/metodologia'] : []),
  ];
  const entries: MetadataRoute.Sitemap = [
    ...staticPaths.map((p) => ({ url: abs(p), changeFrequency: 'daily' as const, priority: p === '/' ? 1 : 0.7 })),
    ...EDITORIAS.map((e) => ({ url: abs(`/editoria/${e.slug}`), changeFrequency: 'daily' as const, priority: 0.8 })),
    ...INFO_SLUGS.map((s) => ({ url: abs(`/${s}`), changeFrequency: 'yearly' as const, priority: 0.3 })),
  ];

  for (let page = 1; page <= 50; page++) {
    const res = await src.getLatest({ page, pageSize: 100 });
    for (const a of res.items) {
      entries.push({ url: abs(`/noticia/${a.slug}`), lastModified: a.updatedAt ?? a.publishedAt, changeFrequency: 'weekly', priority: 0.6 });
    }
    if (page * res.pageSize >= res.total) break;
  }
  for (const ev of (await src.listEvents()).items) {
    if (ev.status === 'validado') entries.push({ url: abs(`/agenda/${encodeURIComponent(ev.slug)}`), changeFrequency: 'weekly', priority: 0.5 });
  }
  // Market Data: um endereço por par de transferência com histórico próprio e por programa que aparece nos pares.
  const mercado = marketDataAtivo() ? await lerCampanhas() : null;
  if (mercado) {
    for (const p of paresNoIndice(mercado.pares)) entries.push({ url: abs(`/indicadores/transferencias/${encodeURIComponent(p.slug)}`), lastModified: p.ultima?.vistaEm, changeFrequency: 'daily', priority: 0.7 });
    const programas = new Set(mercado.pares.flatMap((p) => [p.origem?.id, p.destino?.id]).filter((x): x is string => Boolean(x)));
    for (const id of programas) entries.push({ url: abs(`/indicadores/programas/${id}`), changeFrequency: 'daily', priority: 0.6 });
  }
  // Diretório do Intelligence (empresas, pessoas, moves) só entra com a flag intelligenceDiretorio ligada.
  if (diretorioIntelligenceAtivo()) {
    // Perfis do Intelligence: empresas e pessoas verificadas. Vêm do DADO, não de lista escrita à mão; só entram os que a
    // fonte entrega como publicáveis (a pessoa sem diretório disponível não entra).
    for (const c of await src.listCompanies()) {
      entries.push({ url: abs(`/intelligence/empresas/${c.slug}`), changeFrequency: 'weekly', priority: 0.6 });
    }
    const pessoas = await src.getPeopleDirectory();
    if (pessoas.status === 'ok' && pessoas.available) {
      for (const p of pessoas.items) {
        entries.push({ url: abs(`/intelligence/pessoas/${p.id}`), changeFrequency: 'weekly', priority: 0.5 });
      }
    }
    // Moves confirmados (cada um tem página própria, com a fonte do antes e do depois).
    const moves = await src.getMovesFeed();
    if (moves.status === 'ok' && moves.available) {
      for (const m of moves.items) {
        entries.push({ url: abs(`/moves/${m.id}`), changeFrequency: 'monthly', priority: 0.4 });
      }
    }
  }
  // LN 2027 (flag lnProgramas): lista e cada programa publicado, lido da base a cada geração (atualiza ao publicar). Comparação fica fora (noindex).
  if (programasLigados()) {
    const programas = await lerListaProgramas();
    if (programas) {
      entries.push({ url: abs('/programas'), changeFrequency: 'daily', priority: 0.8 });
      for (const p of programas.programas) entries.push({ url: abs(`/programas/${p.slug}`), lastModified: p.verificadoEm, changeFrequency: 'weekly', priority: 0.7 });
    }
  }
  // LN 2027 (flag lnCampanhas): calendário e cada campanha; encerradas continuam (o histórico tem valor de busca). Exemplos nunca.
  if (campanhasLigadas() && !campanhasDeExemplo()) {
    const campanhas = await lerListaCampanhas();
    if (campanhas) {
      entries.push({ url: abs('/campanhas'), changeFrequency: 'daily', priority: 0.8 }, { url: abs('/campanhas/pro'), changeFrequency: 'weekly', priority: 0.6 });
      for (const c of campanhasNoIndice(campanhas.campanhas)) entries.push({ url: abs(`/campanhas/${c.slug}`), lastModified: c.verificadaEm ?? c.vistaEm, changeFrequency: c.status === 'encerrada' ? 'monthly' : 'daily', priority: c.status === 'encerrada' ? 0.4 : 0.7 });
    }
  }
  // Executivos do setor: só entra quando a página existe (mesma leitura dela; null = desligada).
  const executivos = await lerExecutivos();
  if (executivos !== null && executivos !== 'erro') entries.push({ url: abs('/executivos'), changeFrequency: 'weekly', priority: 0.6 });
  // LN Pro (flag lnPro, DP-142): vitrine dos produtos Pro.
  if (runtimeFlags().lnPro === true) entries.push({ url: abs('/pro'), changeFrequency: 'weekly', priority: 0.6 });
  // Listas que nascem vazias (webinars, estudos, fornecedores): só entram com 1 item publicado; vazias são noindex (_lib/lista-vazia).
  if (webinarsLigados() && temPublicado(await totalWebinarsPublicos())) entries.push({ url: abs('/webinars'), changeFrequency: 'weekly', priority: 0.6 });
  if (estudosLigados() && temPublicado((await lerEstudos())?.length)) entries.push({ url: abs('/pro/estudos'), changeFrequency: 'weekly', priority: 0.6 });
  if (fornecedoresLigados() && temPublicado((await lerFornecedores(null))?.length)) entries.push({ url: abs('/pro/fornecedores'), changeFrequency: 'weekly', priority: 0.6 });
  // o mesmo endereço pode vir de duas listas (campanha lida por duas fontes): uma vez só
  const vistos = new Set<string>();
  return entries.filter((e) => !vistos.has(e.url) && vistos.add(e.url));
}

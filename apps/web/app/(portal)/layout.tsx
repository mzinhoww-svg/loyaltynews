import { theLoyalInscricaoAberta } from '@/lib/portal-formularios';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@ln/ui/styles.css';
import './portal.css';
// Estilo LN (LoyaltyNews 2027): formato Mongarde com as cores da LN, carregado DEPOIS do CSS do portal. Só vale dentro de data-estilo="ln".
import '@ln/ui/estilo-ln.css';
// Redesenho das telas restantes (PR 215): regras do portal no estilo LN, depois da camada LN.
import './telas-ln.css';
// Filtros num padrão único (contraste AAA, uma linha que rola no celular, estado na URL): classes lnf-*.
import './filtros-ln.css';
// Títulos em serifa, listas no lugar de cards e cantos discretos (23/12): por último, vence as anteriores.
import './edicao-ln.css';
// Padrão das cinco seções de dados: depois de edicao-ln.css, que cuida do resto do portal.
import './secoes-ln.css';
// Painel do mercado na home e abertura das seções: usa e ajusta as peças de cima, então vem por último.
import './destaque-ln.css';
// Redesenho completo (2.2.0), uma folha por área: vazias, leitura, dados, pessoas e Pro.
import './vazias-ln.css';
import './leitura-ln.css';
import './dados-ln.css';
import './pessoas-ln.css';
// Guias e estudos: usa as peças da matéria e das seções, por isso vem depois delas.
import './conteudo-ln.css';
import { SCRIPT_TEMA } from '@ln/ui';
import { DemoBanner } from '@ln/ui';
import { ConsentimentoCookies } from './_consentimento/Consentimento';
import { AhrefsAnalytics } from './_medicao/AhrefsAnalytics';
import { MedicaoPropria } from './_medicao/MedicaoPropria';
import { AfiliadoCliques } from './_components/AfiliadoCliques';
import { ImagemReserva } from './_components/ImagemReserva';
import { runtimeFlags } from '@/lib/runtime-flags';
import { contaNoCabecalho } from '@/lib/ln/conta-cabecalho';
import { SiteFooter } from './_components/SiteFooter';
import { SiteHeader } from './_components/SiteHeader';
import { EDITORIAS } from './_lib/editorias';
import { flags } from './_lib/flags';
import { diretorioIntelligenceAtivo, executivosPublicosAtivos } from '@/lib/intelligence-diretorio';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { indexingBlocked } from './_lib/indexing';
import { ROBOTS_INDEXAVEL, ogImagemPadrao } from './_lib/seo';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITULO, SITE_URL } from './_lib/site';
import { getSource, isMockSource } from './_lib/source';

/**
 * Metadados globais. Com a fonte api, título/descrição/imagem OG vêm do SEO publicado no Studio (seo_global); sem isso valem os padrões.
 * `indexacao: noindex` publicado SOMA-SE ao bloqueio de indexação do ambiente: nunca o relaxa.
 */
/**
 * Imagem de compartilhamento padrão (V-14, 1200×627, em public/). Não é arquivo de convenção do App Router (opengraph-image.*),
 * porque esse tipo de arquivo vence o metadata e ignoraria a imagem publicada no Studio (seo.ogImage, F-29): o publicado vale; o padrão só quando não há nada.
 */
const OG_PADRAO = [ogImagemPadrao()];

/**
 * Dinâmico: o `meta robots` das páginas depende do interruptor de indexação (PORTAL_INDEXAVEL, decidido em tempo de execução). Sem isto as páginas
 * estáticas (/sobre, /privacidade, /contato, /the-loyal…) saíam do build com noindex embutido e continuavam noindex depois do go-live.
 */
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const seo = (await getSource().getSiteConfig())?.seo ?? null;
  const title = seo?.title ?? SITE_TITULO;
  const description = seo?.description ?? SITE_DESCRIPTION;
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s | ${SITE_NAME}` },
    description,
    applicationName: SITE_NAME,
    openGraph: { type: 'website', siteName: SITE_NAME, locale: 'pt_BR', title: seo?.title ?? SITE_NAME, description, images: seo?.ogImage ? [{ url: seo.ogImage }] : OG_PADRAO },
    twitter: { card: 'summary_large_image', title: seo?.title ?? SITE_NAME, description, images: seo?.ogImage ? [seo.ogImage] : [OG_PADRAO[0]!.url] },
    alternates: { canonical: '/' },
    // Fora de produção, sem PORTAL_INDEXAVEL=1, com dados MOCK ou com noindex publicado: noindex/nofollow global, herdado por todas as páginas.
    // Produção indexável: liberado, com prévia grande de imagem (Google Discover e Notícias).
    robots: indexingBlocked() || seo?.noindex ? { index: false, follow: false, nocache: true } : ROBOTS_INDEXAVEL,
  };
}

export const viewport: Viewport = { themeColor: '#153c3c', width: 'device-width', initialScale: 1 };

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const site = await getSource().getSiteConfig();
  return (
    <div className="ln-root pt" data-estilo="ln">
      {/* Tema claro/escuro aplicado antes da pintura (escolha salva; sem ela, o sistema). Sem piscar a tela (LN-0.08). */}
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      {/* Faixa fina e fixa quando o conteúdo é de demonstração (fonte MOCK). Nunca em produção real. */}
      {(process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_PORTAL_DEMO === '1') && isMockSource() && <DemoBanner />}
      <SiteHeader flags={{ theLoyal: theLoyalInscricaoAberta(), marketData: marketDataAtivo(), podcast: flags.podcast, intelligence: diretorioIntelligenceAtivo(), programas: runtimeFlags().lnProgramas === true, campanhas: runtimeFlags().lnCampanhas === true, executivos: executivosPublicosAtivos(), pro: runtimeFlags().lnPro === true, contaCabecalho: contaNoCabecalho() }} editorias={EDITORIAS} mainMenu={site?.menus.main ?? null} />
      <main id="conteudo" className="pt-main">
        <div className="pt-wrap">{children}</div>
      </main>
      <SiteFooter />
      {/* GA4 só na produção indexável (mesma regra da indexação: nunca staging, vitrine ou MOCK) e só depois do aceite (LGPD). */}
      <ConsentimentoCookies producao={!indexingBlocked()} />
      {/* Contagem própria agregada, sem cookie (flag analytics): é o número que aparece no Studio > Analytics. */}
      <MedicaoPropria ativa={runtimeFlags().analytics === true} />
      {/* Ahrefs Web Analytics: sem cookie, só na produção indexável, nunca no Studio nem nas páginas do leitor. */}
      <AhrefsAnalytics producao={!indexingBlocked()} />
      <AfiliadoCliques />
      <ImagemReserva />
    </div>
  );
}

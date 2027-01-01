import { theLoyalInscricaoAberta } from '@/lib/portal-formularios';
import { Footer } from '@ln/ui';
import Link from 'next/link';
import { LINKEDIN_URL } from '../_lib/seo';
import { EDITORIAS } from '../_lib/editorias';
import { getSource } from '../_lib/source';
import { indexingBlocked } from '../_lib/indexing';
import { LinkPreferenciasCookies } from '../_consentimento/Consentimento';
import { CONTATO_EMAIL, EMPRESA } from '../_lib/contato';
import { Email } from './Email';
import type { SiteMenuItem } from '../_lib/types';
import { diretorioIntelligenceAtivo, executivosPublicosAtivos } from '@/lib/intelligence-diretorio';
import { ehLinkDoDiretorio } from '../_lib/intelligence-links';
import { FORA_DO_MENU } from '../_lib/menu';
import { contasNoAr } from '@/lib/contas/calendario';
import { blogTemArtigo } from '@/lib/blog/leitura';
import { runtimeFlags } from '@/lib/runtime-flags';

/**
 * Footer do design system (logo, frase institucional, editorias) + grupos de links.
 * Redes sociais: só o LinkedIn, por enquanto (decisão do proprietário, 27/11). Outra rede só entra com nova decisão e URL oficial
 * confirmada (nada inventado).
 */

/** Grupos do rodapé publicados no Studio: item com `filhos` = grupo (título + links); itens soltos viram o grupo "Links". */
function publishedGroups(items: readonly SiteMenuItem[], diretorio: boolean) {
  const ok = (href: string) => diretorio || !ehLinkDoDiretorio(href);
  const groups = items.filter((i) => i.children.length > 0).map((i) => ({ title: i.label, links: i.children.filter((c) => ok(c.href) && !FORA_DO_MENU.includes(c.href)).map((c) => ({ label: c.label, href: c.href })) }));
  const loose = items.filter((i) => i.children.length === 0 && ok(i.href) && !FORA_DO_MENU.includes(i.href)).map((i) => ({ label: i.label, href: i.href }));
  return loose.length ? [{ title: 'Links', links: loose }, ...groups] : groups;
}

export async function SiteFooter() {
  const [site, blog] = await Promise.all([getSource().getSiteConfig(), blogTemArtigo()]);
  const diretorio = diretorioIntelligenceAtivo();
  const published = site?.menus.footer ? publishedGroups(site.menus.footer, diretorio) : null;
  return (
    <Footer
      editorias={EDITORIAS.map((e) => ({ slug: e.slug, nome: e.name }))}
      hrefFor={(slug) => `/editoria/${slug}`}
      linkAs={Link}
      entrar={{ href: '/studio/entrar', label: 'Entrar' }}
      groups={published ?? [
        {
          title: 'Conteúdo',
          links: [
            { label: 'Últimas notícias', href: '/noticias' },
            { label: 'Em alta', href: '/em-alta' },
            { label: 'Guias', href: '/guias' },
            { label: 'Estudos', href: '/estudos' },
            ...(contasNoAr().length ? [{ label: 'Calculadoras', href: '/calculadoras' }] : []),
            ...(blog ? [{ label: 'Blog', href: '/blog' }] : []),
            { label: 'Agenda', href: '/agenda' },
            // LN 2027: programas e campanhas no rodapé quando as flags ligarem.
            ...(runtimeFlags().lnProgramas ? [{ label: 'Programas', href: '/programas' }] : []),
            ...(runtimeFlags().lnCampanhas ? [{ label: 'Campanhas', href: '/campanhas' }] : []),
            // LN Pro (DP-142): vitrine dos produtos Pro, aberta.
            ...(runtimeFlags().lnPro ? [{ label: 'LoyaltyNews Pro', href: '/pro' }] : []),
            ...(diretorio ? [{ label: 'Moves', href: '/moves' }, { label: 'Loyalty Intelligence', href: '/intelligence' }] : []),
            ...(executivosPublicosAtivos() ? [{ label: 'Executivos', href: '/executivos' }] : []),
            ...(theLoyalInscricaoAberta() ? [{ label: 'The Loyal', href: '/the-loyal' }] : []),
          ],
        },
        {
          title: 'Institucional',
          links: [
            { label: 'Sobre', href: '/sobre' },
            { label: 'Política editorial', href: '/politica-editorial' },
            { label: 'Direitos, créditos e correções', href: '/correcoes' },
            { label: 'Privacidade e LGPD', href: '/privacidade' },
            { label: 'Termos de uso', href: '/termos' },
            { label: 'Política de publicidade', href: '/publicidade' },
          ],
        },
        {
          title: 'Contato',
          links: [
            { label: 'Fale conosco', href: '/contato' },
            { label: 'Imprensa', href: '/imprensa' },
            { label: 'Anuncie · Mídia kit', href: '/midia-kit' },
          ],
        },
      ]}
      note={
        <>
          {EMPRESA.razaoSocial} · CNPJ {EMPRESA.cnpj}. Contato comercial e de dados: <Email endereco={CONTATO_EMAIL} />. Siga no{' '}
          <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', color: 'inherit' }} data-testid="footer-linkedin">
            LinkedIn<span className="pt-sr"> da Loyalty News (abre em nova aba)</span>
          </a>.
          {/* Só onde a medição existe (produção indexável com o ID do GA4): reabre o aviso para mudar ou revogar a escolha (LGPD). */}
          {!indexingBlocked() && process.env.NEXT_PUBLIC_GA_ID ? <> · <LinkPreferenciasCookies /></> : null}
        </>
      }
    />
  );
}

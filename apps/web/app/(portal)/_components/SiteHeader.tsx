'use client';

import { AlternarTema, Header, type HeaderLink, type HeaderMenu } from '@ln/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Editoria, SiteMenuItem } from '../_lib/types';
import { HeaderSearch } from './HeaderSearch';
import { ehLinkDoDiretorio } from '../_lib/intelligence-links';

export interface NavFlags {
  theLoyal: boolean;
  marketData: boolean;
  podcast: boolean;
  /** Diretório do Intelligence (Moves, Empresas, Pessoas): flag `intelligenceDiretorio`. */
  intelligence: boolean;
  /** LN 2027: base de programas (/programas), flag `lnProgramas`. */
  programas?: boolean;
  /** LN 2027: calendário de campanhas (/campanhas), flag `lnCampanhas`. */
  campanhas?: boolean;
  /** Executivos do setor (/executivos): flag `intelligencePessoas`. Opcional para não quebrar quem monta o cabeçalho sem ela. */
  executivos?: boolean;
}

/**
 * Cabeçalho do portal (decisão do proprietário DP-16: opção B). Barra única com poucas entradas fixas
 * (Agenda, Entrevistas, Moves, Intelligence) + menu "Notícias ▾" (mega-menu com a coluna Conteúdo e as 10
 * editorias) + busca em ícone + botão Anuncie. As editorias não ficam numa faixa própria no topo.
 * Itens de módulos desligados por flag não aparecem.
 */
export function SiteHeader({
  flags,
  editorias,
  mainMenu,
}: {
  flags: NavFlags;
  editorias: readonly Pick<Editoria, 'slug' | 'name'>[];
  /** Menu principal publicado no Studio; `null`/ausente = entradas padrão do portal. */
  mainMenu?: readonly SiteMenuItem[] | null;
}) {
  const pathname = usePathname() ?? '/';
  const current = pathname.startsWith('/editoria/') ? pathname.split('/')[2] : undefined;
  const on = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const L = (href: string, label: string): HeaderLink => ({ href, label, current: on(href) });

  const optional = [
    ...(flags.marketData ? [L('/indicadores', 'Market Data')] : []),
    ...(flags.executivos ? [L('/executivos', 'Executivos')] : []),
    ...(flags.podcast ? [L('/podcast', 'Podcast')] : []),
  ];

  // LN 2027: Programas e Campanhas entram na barra quando as flags ligarem, também por cima de um menu publicado no Studio.
  const novos = [...(flags.programas ? [L('/programas', 'Programas')] : []), ...(flags.campanhas ? [L('/campanhas', 'Campanhas')] : [])];

  // Menu publicado: cada item de topo vira um link da barra (os `filhos` não cabem na barra única; ficam no rodapé se este os publicar).
  const base: HeaderLink[] = mainMenu?.length
    ? mainMenu.filter((i) => flags.intelligence || !ehLinkDoDiretorio(i.href)).map((i) => L(i.href, i.label))
    : [L('/agenda', 'Agenda'), L('/entrevistas', 'Entrevistas'), ...optional, ...(flags.intelligence ? [L('/moves', 'Moves'), L('/intelligence', 'Intelligence')] : [])];
  const links: HeaderLink[] = [...novos.filter((n) => !base.some((b) => b.href === n.href)), ...base];
  const menu: HeaderMenu = {
    label: 'Notícias',
    position: 0,
    contentTitle: 'Conteúdo',
    contentLinks: [L('/noticias', 'Todas as notícias'), L('/em-alta', 'Em alta'), L('/flash', 'Loyalty Flash'), L('/analises', 'Análises'), ...(flags.theLoyal ? [L('/the-loyal', 'The Loyal')] : [])],
  };

  return (
    <Header
      editorias={editorias.map((e) => ({ slug: e.slug, nome: e.name }))}
      currentSlug={current}
      hrefFor={(slug) => `/editoria/${slug}`}
      linkAs={Link}
      mainId="conteudo"
      navLabel="Seções do portal"
      links={links}
      menu={menu}
      entrar={{ href: '/studio/entrar', label: 'Entrar' }}
      // LN 2027 (ajuste do dono, 16/12): o botão preenchido é "Assinar The Loyal"; "Anuncie" vira link de texto ao lado de Entrar.
      cta={flags.theLoyal ? { href: '/the-loyal', label: 'Assinar The Loyal', current: on('/the-loyal') } : { href: '/midia-kit', label: 'Anuncie', current: on('/midia-kit') }}
      textLinks={flags.theLoyal ? [{ href: '/midia-kit', label: 'Anuncie', current: on('/midia-kit') }] : []}
      actions={
        <>
          <HeaderSearch />
          <AlternarTema />
        </>
      }
    />
  );
}

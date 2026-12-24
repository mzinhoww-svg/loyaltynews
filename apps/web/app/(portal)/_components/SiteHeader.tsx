'use client';

import { AlternarTema, EscolhaTema, Header, type HeaderLink, type HeaderMenu } from '@ln/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Editoria, SiteMenuItem } from '../_lib/types';
import { HeaderSearch } from './HeaderSearch';
import { AcessoConta } from './AcessoConta';
import { ehLinkDoDiretorio } from '../_lib/intelligence-links';
import { FORA_DO_MENU, ROTAS_INTELLIGENCE } from '../_lib/menu';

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
  /** LoyaltyNews Pro (/pro, vitrine dos produtos Pro): flag `lnPro` (DP-142). */
  pro?: boolean;
  /**
   * Conta LN no cabeçalho ("Entrar" para /conta/entrar; "Minha conta" com sessão do leitor): flags `lnContaCabecalho` E `lnConta`.
   * Desligada (ou ausente), o cabeçalho fica exatamente como antes: "Entrar" só no rodapé, indo ao Studio (decisão do dono, 16/12).
   */
  contaCabecalho?: boolean;
}

/** Item "Pro" logo depois de Market Data/Intelligence (o último dos dois que estiver na barra); sem nenhum deles, no fim. */
function comPro(itens: HeaderLink[], pro: HeaderLink | null): HeaderLink[] {
  if (!pro || itens.some((i) => i.href === pro.href)) return itens;
  let depois = -1;
  itens.forEach((i, n) => { if (i.href === '/indicadores' || ROTAS_INTELLIGENCE.includes(i.href)) depois = n; });
  const onde = depois >= 0 ? depois + 1 : itens.length;
  return [...itens.slice(0, onde), pro, ...itens.slice(onde)];
}

/** Menu publicado no Studio: o item Intelligence entra onde estava Entrevistas (ou no fim), sem duplicar se já houver. */
function comIntelligence(itens: HeaderLink[], intel: HeaderLink[]): HeaderLink[] {
  const semIntel = itens.filter((i) => !ROTAS_INTELLIGENCE.includes(i.href));
  if (!intel.length) return semIntel;
  const pos = itens.findIndex((i) => ROTAS_INTELLIGENCE.includes(i.href));
  const marketData = semIntel.findIndex((i) => i.href === '/indicadores');
  const onde = pos >= 0 ? Math.min(pos, semIntel.length) : marketData >= 0 ? marketData + 1 : semIntel.length;
  return [...semIntel.slice(0, onde), ...intel, ...semIntel.slice(onde)];
}

/**
 * Cabeçalho do portal (decisão do proprietário DP-16: opção B). Barra única com poucas entradas fixas
 * (Agenda, Market Data, Intelligence) + menu "Notícias ▾" (mega-menu com a coluna Conteúdo e as 10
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

  // Decisão do dono (16/12): "Intelligence" entra no lugar de Entrevistas. Leva ao hub quando o diretório está ligado e, sem ele,
  // direto aos Executivos (a parte do Intelligence que fica pública). Moves e Executivos deixam de ter item próprio na barra.
  const intelHref = flags.intelligence ? '/intelligence' : flags.executivos ? '/executivos' : null;
  const intel: HeaderLink[] = intelHref
    ? [{ href: intelHref, label: 'Intelligence', current: ROTAS_INTELLIGENCE.some(on) }]
    : [];
  const optional = [
    ...(flags.marketData ? [L('/indicadores', 'Market Data')] : []),
    ...intel,
    ...(flags.podcast ? [L('/podcast', 'Podcast')] : []),
  ];

  // LN 2027: Programas e Campanhas entram na barra quando as flags ligarem, também por cima de um menu publicado no Studio.
  const novos = [...(flags.programas ? [L('/programas', 'Programas')] : []), ...(flags.campanhas ? [L('/campanhas', 'Campanhas')] : [])];

  // Menu publicado: cada item de topo vira um link da barra (os `filhos` não cabem na barra única; ficam no rodapé se este os publicar).
  const base: HeaderLink[] = mainMenu?.length
    ? comIntelligence(
        mainMenu.filter((i) => (flags.intelligence || !ehLinkDoDiretorio(i.href)) && !FORA_DO_MENU.includes(i.href)).map((i) => L(i.href, i.label)),
        intel,
      )
    : [L('/agenda', 'Agenda'), ...optional];
  // LN Pro (DP-142): a vitrine /pro entra depois de Market Data/Intelligence, também por cima de um menu publicado no Studio.
  const links: HeaderLink[] = comPro([...novos.filter((n) => !base.some((b) => b.href === n.href)), ...base], flags.pro ? L('/pro', 'Pro') : null);
  const menu: HeaderMenu = {
    label: 'Notícias',
    position: 0,
    contentTitle: 'Conteúdo',
    // Guias e Estudos ficam aqui: a barra já ocupa a largura toda em 1.200 px.
    contentLinks: [L('/noticias', 'Todas as notícias'), L('/guias', 'Guias'), L('/estudos', 'Estudos'), L('/em-alta', 'Em alta'), ...(flags.theLoyal ? [L('/the-loyal', 'The Loyal')] : [])],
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
      // Decisão do dono (16/12): "Entrar" (login do Studio) fica só no rodapé; o leitor não tem conta ainda (Conta LN é da Fase 3).
      // Alternativa (17/12, flag lnContaCabecalho): o acesso à Conta LN do leitor entra em `actions` e no painel; o rodapé segue com o Studio.
      // LN 2027 (ajuste do dono, 16/12): o botão preenchido é "Assinar The Loyal"; "Anuncie" vira link de texto ao lado de Entrar.
      cta={flags.theLoyal ? { href: '/the-loyal', label: 'Assinar The Loyal', current: on('/the-loyal') } : { href: '/midia-kit', label: 'Anuncie', current: on('/midia-kit') }}
      textLinks={flags.theLoyal ? [{ href: '/midia-kit', label: 'Anuncie', current: on('/midia-kit') }] : []}
      // Pedido do dono (17/12): trocar entre claro e escuro pelo menu. No celular o botão da barra some (sem espaço), então
      // a escolha fica no painel do Menu, com "Automático" para voltar a seguir o aparelho.
      panelExtra={
        flags.contaCabecalho ? (
          <>
            <div className="pt-conta-painel"><AcessoConta noPainel /></div>
            <EscolhaTema />
          </>
        ) : (
          <EscolhaTema />
        )
      }
      actions={
        <>
          <HeaderSearch />
          <AlternarTema />
          {flags.contaCabecalho ? <AcessoConta /> : null}
        </>
      }
    />
  );
}

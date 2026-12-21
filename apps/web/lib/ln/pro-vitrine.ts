// Vitrine LoyaltyNews Pro (/pro, flag lnPro): o que cada produto Pro resolve, para quem é e o que entrega.
// Decisão do dono (17/12/2026, DP-142): tudo aberto por enquanto, sem cobrança. Sem preço, plano ou valor neste arquivo (repositório público).
import type { NomeIconeLn } from '@ln/ui';
import { CONTATO_EMAIL } from '@/app/(portal)/_lib/contato';
import { RECURSOS_PREMIUM, recursosDoProduto, type ProdutoPro, type RecursoPremium } from './acesso-premium';

/** Produtos da vitrine: os do registro premium mais a leitura competitiva para empresas (contato comercial). */
export type IdProdutoVitrine = ProdutoPro | 'empresas';

/** 'aberto': no ar e liberado; 'em_breve': ainda não está no portal; 'contato': atendido pela equipe, por e-mail. */
export type EstadoProduto = 'aberto' | 'em_breve' | 'contato';

export const ROTULO_ESTADO: Record<EstadoProduto, string> = { aberto: 'Aberto agora', em_breve: 'Em breve', contato: 'Fale com a equipe' };

export interface ItemEntrega {
  texto: string;
  /** Parte do produto que ainda não está no ar. */
  emBreve?: boolean;
  recurso?: RecursoPremium;
}

export interface LinkProduto {
  href: string;
  rotulo: string;
}

export interface ProdutoVitrine {
  id: IdProdutoVitrine;
  nome: string;
  icone: NomeIconeLn;
  /** Uma frase: o que o produto resolve. */
  resolve: string;
  paraQuem: string;
  entrega: ItemEntrega[];
  estado: EstadoProduto;
  /** Link principal; null quando o produto ainda não tem página. */
  link: LinkProduto | null;
  /** Caminho alternativo enquanto o produto não chega (ex.: a The Loyal aberta). */
  linkSecundario?: LinkProduto;
}

/** O que está ligado no portal agora (cada página só vira link se estiver no ar). */
export interface ContextoVitrine {
  marketData: boolean;
  campanhas: boolean;
  theLoyal: boolean;
  /** Páginas /pro/estudos e /pro/fornecedores no ar (Fase 5, flag lnPro). */
  estudos?: boolean;
  fornecedores?: boolean;
}

export const ASSUNTO_EMPRESAS = 'LoyaltyNews Pro para empresas';
export const MAILTO_EMPRESAS = `mailto:${CONTATO_EMAIL}?subject=${encodeURIComponent(ASSUNTO_EMPRESAS)}`;

const doRegistro = (r: RecursoPremium): ItemEntrega => ({ texto: RECURSOS_PREMIUM[r].rotulo, recurso: r });

export function produtosDaVitrine(ctx: ContextoVitrine): ProdutoVitrine[] {
  return [
    {
      id: 'market_data',
      nome: 'Market Data Pro',
      icone: 'trending-up',
      resolve: 'Mostra se vale transferir agora e o que esperar do próximo bônus, com o histórico de cada par.',
      paraQuem: 'Quem acumula pontos e quer transferir na hora certa, e quem acompanha o mercado de perto.',
      entrega: recursosDoProduto('market_data').map(doRegistro),
      estado: ctx.marketData ? 'aberto' : 'em_breve',
      link: ctx.marketData ? { href: '/indicadores', rotulo: 'Abrir o Market Data' } : null,
    },
    {
      id: 'campanhas',
      nome: 'Campanhas Pro',
      icone: 'calendar-days',
      resolve: 'Reúne as campanhas de pontos e milhas num calendário, para você não perder a janela certa.',
      paraQuem: 'Quem planeja compras e transferências, e quem acompanha a concorrência entre programas.',
      entrega: [
        { texto: 'Calendário do mês com as campanhas na cor de cada marca', recurso: 'campanhas' },
        { texto: 'Histórico mês a mês desde 2022 (Campanhas Pro)', recurso: 'campanhas_pro' },
        { texto: 'Contra-ataques entre programas marcados no calendário', recurso: 'campanhas_pro' },
      ],
      estado: ctx.campanhas ? 'aberto' : 'em_breve',
      link: ctx.campanhas ? { href: '/campanhas/pro', rotulo: 'Abrir o Campanhas Pro' } : null,
    },
    {
      id: 'newsletter',
      nome: 'The Loyal Pro',
      icone: 'mail',
      resolve: 'Uma leitura semanal do mercado de fidelidade, por e-mail, quando a edição Pro começar.',
      paraQuem: 'Profissionais de programas de fidelidade, bancos, varejo, viagens e agências.',
      entrega: [
        { texto: 'O que mudou na semana nos programas e nas campanhas' },
        { texto: 'Números do Market Data com fonte e data' },
        { texto: 'O que observar na semana seguinte' },
      ],
      estado: 'em_breve',
      link: null,
      ...(ctx.theLoyal ? { linkSecundario: { href: '/the-loyal', rotulo: 'Enquanto isso, assine a The Loyal' } } : {}),
    },
    {
      id: 'estudos',
      nome: 'Estudos',
      icone: 'file-text',
      resolve: 'Análises longas sobre temas do mercado de fidelidade, com dados e fontes.',
      paraQuem: 'Quem decide a estratégia de um programa e precisa de base para argumentar.',
      entrega: [
        { texto: 'Recortes por setor: bancos, varejo e viagens' },
        { texto: 'Gráficos e tabelas prontos para apresentações' },
        { texto: 'Fonte e método explicados em cada estudo' },
      ],
      estado: ctx.estudos ? 'aberto' : 'em_breve',
      link: ctx.estudos ? { href: '/pro/estudos', rotulo: 'Ver os estudos' } : null,
    },
    {
      id: 'fornecedores',
      nome: 'Fornecedores',
      icone: 'handshake',
      resolve: 'Um diretório de soluções de fidelidade para achar quem faz o quê no Brasil.',
      paraQuem: 'Empresas que vão criar, rever ou trocar a plataforma do programa.',
      entrega: [
        { texto: 'Plataformas, agências e soluções por categoria' },
        { texto: 'O que cada fornecedor oferece, em linguagem simples' },
        { texto: 'Clientes e casos públicos, com fonte' },
      ],
      estado: ctx.fornecedores ? 'aberto' : 'em_breve',
      link: ctx.fornecedores ? { href: '/pro/fornecedores', rotulo: 'Abrir o diretório' } : null,
    },
    {
      id: 'empresas',
      nome: 'Para empresas: leitura competitiva',
      icone: 'presentation',
      resolve: 'Acompanhe o que os concorrentes fazem em campanhas e programas, sem montar a pesquisa do zero.',
      paraQuem: 'Times de fidelidade, marketing e parcerias de programas, bancos e varejistas.',
      entrega: [
        { texto: 'Campanhas por concorrente, mês a mês' },
        { texto: 'Briefing semanal do mercado' },
        { texto: 'Relatório trimestral com os movimentos do período' },
      ],
      estado: 'contato',
      link: { href: MAILTO_EMPRESAS, rotulo: 'Falar com a equipe' },
    },
  ];
}

/** Camada aberta x Pro, em linguagem simples (a tabela da vitrine). */
export const SEMPRE_ABERTO: readonly string[] = [
  'Notícias do mercado de fidelidade',
  'O que está no ar agora em cada par',
  'Veredito: vale transferir agora?',
  'Resumo dos últimos 12 meses do par',
  'Calendário de campanhas do mês',
];

export const SO_NO_PRO: readonly string[] = [
  RECURSOS_PREMIUM.md_historico.rotulo,
  RECURSOS_PREMIUM.md_previsao.rotulo,
  'Série do termômetro do milheiro',
  'Planilha de cada par',
  'Campanhas Pro',
  'The Loyal Pro',
];

// Guias e estudos do portal: textos longos assinados pela redação, guardados no repositório.
// `publicarEm` é o calendário: antes desse dia (São Paulo) a página, o mapa do site e as listas não mostram o texto.

export interface FonteConteudo { label: string; url: string; accessedAt?: string }
export interface PerguntaConteudo { p: string; r: string }
export interface LinkConteudo { rotulo: string; href: string; nota?: string }

export interface Conteudo {
  slug: string;
  titulo: string;
  /** `<title>` da busca, até 65 letras. Sem ele vale o título. */
  tituloBusca?: string;
  /** Meta description, de 70 a 160 letras. */
  descricao: string;
  /** A resposta da pergunta do título, no alto da página. */
  resposta: string;
  /** Dia de publicação, AAAA-MM-DD. */
  publicarEm: string;
  /** Só quando o texto mudou de verdade depois de publicado. */
  atualizadoEm?: string;
  /** Marcação de corpo.ts: "## ", "### ", "- ", "1. ", tabela com "|", **negrito**, [link](/caminho) e blocos [[tipo:id]]. */
  corpo: string;
  perguntas: readonly PerguntaConteudo[];
  fontes: readonly FonteConteudo[];
  /** Endereços dos programas da base (/programas/<slug>) que o texto trata: puxam as matérias do acervo para o fim da página. */
  programas?: readonly string[];
  relacionados: readonly LinkConteudo[];
}

export const CATEGORIAS_GUIA = ['Transferir e ganhar bônus', 'Comprar e assinar', 'Usar sem perder', 'Regras, impostos e direitos', 'Para empresas'] as const;
export interface Guia extends Conteudo {
  categoria: (typeof CATEGORIAS_GUIA)[number];
  /** O número do guia na lista. Tem de estar no texto do guia. */
  destaque: { numero: string; texto: string };
}

export interface Estudo extends Conteudo {
  /** O número do estudo na lista e no alto da página. */
  destaque: { numero: string; texto: string };
  /** Tabelas de dados-estudos.json que a página mostra e a planilha leva. */
  tabelas: readonly string[];
  /** Datas dos dados, quando não são as do histórico de campanhas. */
  periodo?: { de: string; ate: string };
}

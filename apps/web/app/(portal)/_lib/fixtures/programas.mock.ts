/**
 * EXEMPLO — programas FICTÍCIOS só para desenvolvimento, vitrine do staging e capturas de tela (LN 2027, Fase 1).
 * Nenhum nome, regra ou link aqui é de programa real. Toda página que os mostra exibe o selo "Exemplo, não publicar"
 * e a faixa MOCK do portal. Nunca entram no banco nem na API pública.
 */
import type { DetalhePublico, ListaPublica } from '@/app/api/_lib/ln-programas';
import type { ProgramaPublico } from '@/lib/ln/programas';

const F = (bloco: string, dias = 12) => [{ url: `https://exemplo.example/${bloco}`, titulo: `Regulamento de exemplo (${bloco})`, verificadoEm: new Date(Date.UTC(2026, 11, 16 - dias)).toISOString() }];
const base = (p: Partial<ProgramaPublico> & Pick<ProgramaPublico, 'slug' | 'nome' | 'tipo'>): ProgramaPublico => ({
  empresa: null, site: 'https://exemplo.example', resumo: null, temClube: null, nomeClube: null, niveis: [], parceiros: [], acumulo: null, resgate: null,
  validade: null, observacoes: null, marca: null, fontes: {}, verificadoEm: '2026-12-10T12:00:00Z', publicadoEm: '2026-12-01T12:00:00Z', ...p,
});

export const PROGRAMAS_EXEMPLO: ProgramaPublico[] = [
  base({ slug: 'voar-mais-exemplo', nome: 'Voar Mais (exemplo)', tipo: 'aerea', empresa: 'Companhia Aérea Exemplo', resumo: 'Programa fictício de uma companhia aérea, usado só para mostrar o layout.', temClube: true, nomeClube: 'Clube Voar Mais', niveis: ['Básico', 'Prata', 'Ouro'], acumulo: 'Milhas por trecho voado e por compras em parceiros (exemplo).', resgate: 'Passagens com tabela por trecho (exemplo).', validade: '24 meses (exemplo).', parceiros: [{ slug: 'pontos-banco-exemplo', nome: 'Pontos Banco (exemplo)' }], fontes: { geral: F('geral'), clube: F('clube'), acumulo: F('acumulo'), resgate: F('resgate'), validade: F('validade'), parceiros: F('parceiros') } }),
  base({ slug: 'pontos-banco-exemplo', nome: 'Pontos Banco (exemplo)', tipo: 'banco', empresa: 'Banco Exemplo S.A.', resumo: 'Programa fictício de banco, com transferência para companhias aéreas.', temClube: false, acumulo: 'Pontos por dólar gasto no cartão (exemplo).', parceiros: [{ slug: 'voar-mais-exemplo', nome: 'Voar Mais (exemplo)' }, { slug: null, nome: 'Hotel Exemplo' }], fontes: { geral: F('geral', 40), clube: F('clube', 40), acumulo: F('acumulo', 40), parceiros: F('parceiros', 40) }, verificadoEm: '2026-11-06T12:00:00Z' }),
  base({ slug: 'rede-coalizao-exemplo', nome: 'Rede Coalizão (exemplo)', tipo: 'coalizao', empresa: 'Coalizão Exemplo Ltda.', temClube: true, nomeClube: 'Clube Rede', acumulo: 'Pontos em lojas e bancos parceiros (exemplo).', fontes: { clube: F('clube'), acumulo: F('acumulo'), geral: F('geral') } }),
  base({ slug: 'compra-certa-exemplo', nome: 'Compra Certa (exemplo)', tipo: 'varejo', empresa: 'Varejo Exemplo', acumulo: 'Pontos por real em compras na loja (exemplo).', fontes: { acumulo: F('acumulo'), geral: F('geral') } }),
  base({ slug: 'volta-facil-exemplo', nome: 'Volta Fácil (exemplo)', tipo: 'cashback', resumo: 'Cashback fictício para demonstrar o card.', fontes: { geral: F('geral') } }),
  base({ slug: 'estadia-exemplo', nome: 'Estadia Pontos (exemplo)', tipo: 'hotelaria', temClube: false, validade: 'Sem validade enquanto a conta tiver movimento (exemplo).', fontes: { clube: F('clube'), validade: F('validade') } }),
];

export function listaExemplo(): ListaPublica {
  return { programas: PROGRAMAS_EXEMPLO, atualizadoEm: '2026-12-10T12:00:00Z', mudaram30d: 2 };
}

export function detalheExemplo(slug: string): DetalhePublico | null {
  const programa = PROGRAMAS_EXEMPLO.find((p) => p.slug === slug);
  if (!programa) return null;
  return {
    programa,
    mudancas: programa.slug === 'voar-mais-exemplo'
      ? [
          { data: '2026-12-02', categoria: 'validade', resumo: 'Validade das milhas passou de 18 para 24 meses (exemplo).', fonte: { url: 'https://exemplo.example/comunicado', titulo: 'Comunicado de exemplo' }, noticiaId: null },
          { data: '2026-10-15', categoria: 'parceiros', resumo: 'Novo parceiro de transferência: Pontos Banco (exemplo).', fonte: { url: 'https://exemplo.example/parceiros', titulo: 'Página de parceiros de exemplo' }, noticiaId: null },
        ]
      : [],
    noticias: [],
  };
}

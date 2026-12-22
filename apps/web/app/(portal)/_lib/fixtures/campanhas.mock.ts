/**
 * EXEMPLO — campanhas FICTÍCIAS só para desenvolvimento, vitrine do staging e capturas de tela (LN 2027, Fase 2).
 * Os programas são os de exemplo da Fase 1 (nenhum real); bônus, datas e links são inventados. Toda página que os mostra exibe o
 * selo "Exemplo, não publicar" e a faixa MOCK do portal. Nunca entram no banco nem na API pública.
 */
import type { DetalheCampanha, ListaCampanhas, ResumoDoPrograma } from '@/app/api/_lib/ln-campanhas';
import { ABAS_PUBLICAS, ROTULO_TIPO, abaDe, ordenar, statusDe, type CampanhaPublica, type PrevisaoPublica, type TipoCampanha } from '@/lib/ln/campanhas';
import { diaSP } from '@ln/intelligence';

const PROG = {
  voar: { id: 'voarexemplo', nome: 'Voar Mais (exemplo)', slug: 'voar-mais-exemplo' },
  banco: { id: 'bancoexemplo', nome: 'Pontos Banco (exemplo)', slug: 'pontos-banco-exemplo' },
  rede: { id: 'redeexemplo', nome: 'Rede Coalizão (exemplo)', slug: 'rede-coalizao-exemplo' },
} as const;
type Prog = (typeof PROG)[keyof typeof PROG];

const DIA = 86_400_000;
/** Datas relativas a hoje, para a vitrine sempre ter ativas, próximas e histórico. */
const em = (agora: Date, dias: number, fim = false) => new Date(Date.parse(`${diaSP(new Date(agora.getTime() + dias * DIA))}T${fim ? '23:59:00' : '00:00:00'}-03:00`)).toISOString();

function camp(agora: Date, o: { n: string; tipo: TipoCampanha; origem: Prog | null; destino: Prog; bonus: number | null; ini: number; fim: number | null; segmentos?: string[]; patrocinio?: boolean; condicoes?: string }): CampanhaPublica {
  const inicio = em(agora, o.ini); const fim = o.fim === null ? null : em(agora, o.fim, true);
  const status = statusDe({ inicio, fim, encerradaNaFonte: false }, agora);
  const hoje = diaSP(agora);
  const dias = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA);
  const bonus = o.bonus !== null ? ` com até ${o.bonus}% de bônus` : '';
  return {
    slug: `exemplo-${o.n}`, chave: `${o.tipo}|${o.origem?.id ?? '?'}|${o.destino.id}`, tipo: o.tipo, tipoRotulo: ROTULO_TIPO[o.tipo],
    titulo: o.tipo === 'transfer_bonus' ? `${o.origem?.nome ?? 'Parceiros'} para ${o.destino.nome}${bonus}` : `${ROTULO_TIPO[o.tipo]} ${o.destino.nome}${bonus}`,
    origem: o.origem, destino: o.destino, bonus: o.bonus, todosOsParceiros: false, relampago: false, inicio, fim, status,
    prazoDias: status === 'ativa' && fim ? dias(hoje, diaSP(fim)) : status === 'proxima' ? dias(hoje, diaSP(inicio)) : null,
    fonte: { url: 'https://exemplo.example/regulamento', confirmadaPeloPrograma: true }, verificadaEm: em(agora, Math.min(0, o.ini)), vistaEm: inicio,
    condicoes: o.condicoes ?? null, comoParticipar: 'https://exemplo.example/participar', segmentos: o.segmentos ?? [],
    patrocinador: o.patrocinio ? { nome: 'Anunciante Exemplo', slug: 'anunciante-exemplo' } : null,
  };
}

function todas(agora: Date): CampanhaPublica[] {
  const { voar, banco, rede } = PROG;
  return [
    camp(agora, { n: 'banco-voar-1', tipo: 'transfer_bonus', origem: banco, destino: voar, bonus: 80, ini: -3, fim: 4, segmentos: ['Clube'], condicoes: 'Bônus maior para quem assina o clube (exemplo).' }),
    camp(agora, { n: 'rede-voar-1', tipo: 'transfer_bonus', origem: rede, destino: voar, bonus: 60, ini: -1, fim: 12 }),
    camp(agora, { n: 'compra-rede-1', tipo: 'points_purchase', origem: null, destino: rede, bonus: 50, ini: -2, fim: 1, patrocinio: true }),
    camp(agora, { n: 'clube-voar-1', tipo: 'club', origem: null, destino: voar, bonus: null, ini: 5, fim: 9, segmentos: ['Clube'] }),
    camp(agora, { n: 'compra-banco-1', tipo: 'points_purchase', origem: null, destino: banco, bonus: 30, ini: 9, fim: 15 }),
    ...[-62, -123, -181, -244].map((d, i) => camp(agora, { n: `banco-voar-h${i}`, tipo: 'transfer_bonus', origem: banco, destino: voar, bonus: [70, 90, 60, 80][i]!, ini: d, fim: d + 4 })),
    camp(agora, { n: 'rede-voar-h0', tipo: 'transfer_bonus', origem: rede, destino: voar, bonus: 50, ini: -40, fim: -36 }),
    camp(agora, { n: 'banco-rede-h0', tipo: 'transfer_bonus', origem: banco, destino: rede, bonus: 25, ini: -70, fim: -66 }),
    camp(agora, { n: 'banco-rede-h1', tipo: 'transfer_bonus', origem: banco, destino: rede, bonus: 20, ini: -130, fim: -126 }),
    camp(agora, { n: 'banco-rede-h2', tipo: 'transfer_bonus', origem: banco, destino: rede, bonus: 30, ini: -190, fim: -186 }),
  ];
}

const previsaoExemplo = (agora: Date): PrevisaoPublica => ({
  existe: true, atrasada: false, janela: { inicio: diaSP(new Date(agora.getTime() + 52 * DIA)), fim: diaSP(new Date(agora.getTime() + 61 * DIA)) },
  n: 5, desde: diaSP(new Date(agora.getTime() - 244 * DIA)).slice(0, 7), ultima: diaSP(new Date(agora.getTime() - 3 * DIA)), diasDesdeUltima: 3, mediana: 61,
  medidor: 3 / 61, faixa: 'baixa', versao: 'previsao-v2',
});

export function listaExemplo(agora = new Date()): ListaCampanhas {
  const campanhas = todas(agora);
  return {
    atualizadoEm: agora.toISOString(), campanhas,
    contagens: Object.fromEntries(ABAS_PUBLICAS.map((a) => [a, campanhas.filter((c) => abaDe(c.status) === a).length])) as ListaCampanhas['contagens'],
    opcoes: { programas: Object.values(PROG).map((p) => ({ id: p.id, nome: p.nome })), tipos: ['transfer_bonus', 'points_purchase', 'club'], segmentos: ['Clube'] },
  };
}

export function detalheExemplo(slug: string, agora = new Date()): DetalheCampanha | null {
  const lista = todas(agora);
  const campanha = lista.find((c) => c.slug === slug);
  if (!campanha) return null;
  const historico = ordenar('historico', lista.filter((c) => c.chave === campanha.chave && c.slug !== slug));
  const real = lista.some((c) => c.chave === campanha.chave && c.status !== 'encerrada');
  const p = previsaoExemplo(agora);
  return { campanha, historico, previsao: real ? { ...p, existe: false } : p };
}

/** Bloco do programa de exemplo: ativas e uma previsão (chave sem campanha ativa). */
export function doProgramaExemplo(slugPrograma: string, agora = new Date()): ResumoDoPrograma | null {
  const prog = Object.values(PROG).find((p) => p.slug === slugPrograma);
  if (!prog) return null;
  const lista = todas(agora).filter((c) => c.origem?.id === prog.id || c.destino?.id === prog.id);
  return {
    ativas: ordenar('ativas', lista.filter((c) => c.status === 'ativa')),
    previsoes: prog === PROG.rede ? [{ chave: 'transfer_bonus|bancoexemplo|redeexemplo', titulo: 'Pontos Banco (exemplo) para Rede Coalizão (exemplo)', previsao: previsaoExemplo(agora) }] : [],
  };
}

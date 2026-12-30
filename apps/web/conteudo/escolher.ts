// Que guias e estudos combinam com uma matéria ou com um programa. Puro: recebe o texto e devolve endereços.
import { distribuido } from './distribuir';
import type { Conteudo } from './tipos';
import { estudosNoAr, guiasNoAr, type Secao } from './index';

export interface Escolha { secao: Secao; c: Conteudo }
export const MAX_NA_MATERIA = 3;

/** Assunto da matéria (título e resumo) → textos que o explicam. A primeira regra é a mais específica. */
export const ASSUNTOS: readonly { re: RegExp; href: readonly string[] }[] = [
  { re: /black friday/i, href: ['guias/black-friday-milhas', 'estudos/black-friday-pontos-milhas'] },
  { re: /\bCaixa\b/, href: ['guias/bonus-caixa-12-de-janeiro', 'estudos/caixa-aniversario-bonus-transferencia'] },
  { re: /imposto|receita federal|tribut/i, href: ['guias/milhas-imposto-de-renda'] },
  { re: /projeto de lei|\bPL \d|senado|c[âa]mara dos deputados|\bSTJ\b|justi[çc]a|procon|senacon|venda de milhas|vender milhas/i, href: ['guias/vender-milhas-e-permitido', 'guias/regulacao-lgpd-programas-de-fidelidade', 'guias/milhas-imposto-de-renda', 'estudos/ofertas-relampago-justica-e-sac-na-fidelidade'] },
  { re: /\bLGPD\b|\bANPD\b|prote[çc][ãa]o de dados|dados pessoais|biometria|c[óo]digo de defesa do consumidor/i, href: ['guias/regulacao-lgpd-programas-de-fidelidade'] },
  { re: /intelig[êe]ncia artificial|\bIA\b/, href: ['guias/inteligencia-artificial-na-fidelizacao'] },
  { re: /breakage|pontos (?:vencidos|expirados)|\bABEMF\b/i, href: ['guias/breakage-economia-da-fidelizacao', 'estudos/panorama-da-fidelizacao', 'guias/indicadores-do-mercado-de-fidelidade'] },
  { re: /\bSAC\b|atendimento ao (?:cliente|consumidor)/i, href: ['estudos/ofertas-relampago-justica-e-sac-na-fidelidade', 'estudos/atendimento-na-fidelidade-em-2027', 'estudos/reclamacoes-programas-de-pontos-quem-resolve'] },
  { re: /retrospectiva|balan[çc]o do ano|o que muda em 2027/i, href: ['estudos/programas-de-fidelidade-2026-mes-a-mes', 'estudos/atendimento-na-fidelidade-em-2027'] },
  { re: /n[ãa]o (?:ca[íi]ram|creditad)|reclama[çc]|reclame aqui|consumidor\.gov/i, href: ['guias/pontos-nao-creditados', 'guias/produto-comprado-com-pontos-defeito-atraso', 'guias/conta-bloqueada-programa-de-pontos', 'estudos/reclamacoes-programas-de-pontos-quem-resolve', 'estudos/livelo-reclamacoes-2026', 'estudos/smiles-reclamacoes-2026', 'estudos/latam-pass-reclamacoes-2026', 'estudos/azul-fidelidade-reclamacoes-2026', 'estudos/esfera-reclamacoes-2026', 'estudos/meliuz-reclamacoes-2026', 'estudos/programas-de-pontos-regras-comparadas', 'estudos/dotz-reclamacoes-2026'] },
  { re: /golpe|fraude|vazamento|conta bloqueada|acesso indevido|senha/i, href: ['guias/conta-bloqueada-programa-de-pontos'] },
  { re: /\bCEO\b|\bCFO\b|\bCMO\b|executiv[oa]s?\b|diretora?\b|nomeia|contrata[çc]|carreira|\bvagas?\b/i, href: ['estudos/danca-das-cadeiras-da-fidelidade'] },
  { re: /validade|expira|vencimento|prazo dos pontos/i, href: ['guias/validade-de-pontos-e-milhas'] },
  { re: /clube (?:livelo|esfera|smiles|azul|latam)|assinatura|assinante/i, href: ['guias/clube-livelo-vale-a-pena', 'guias/clube-smiles-latam-pass-azul', 'guias/como-cancelar-clube-de-pontos', 'estudos/clube-smiles-ou-clube-azul-custo-da-meta', 'estudos/clubes-de-pontos-campanhas-adesao'] },
  { re: /salas? vip|lounge/i, href: ['guias/salas-vip-congonhas-guarulhos', 'guias/cartao-de-credito-com-milhas'] },
  { re: /transfer[êe]nci|transferir|transferem|transfira/i, href: ['guias/transferencia-bonificada', 'guias/quando-tem-bonus-livelo', 'estudos/indice-bonus-transferencia-2026', 'estudos/melhor-banco-para-transferir-pontos', 'estudos/quanto-dura-campanha-transferencia', 'estudos/livelo-bonus-transferencia-historico', 'estudos/esfera-bonus-transferencia-historico', 'estudos/smiles-bonus-transferencia-historico', 'estudos/melhor-mes-para-transferir-pontos'] },
  { re: /compra de (?:pontos|milhas)|comprar (?:pontos|milhas)|milheiro|desconto na compra/i, href: ['guias/quando-comprar-pontos', 'estudos/desconto-compra-de-pontos-livelo-esfera', 'guias/quanto-valem-as-milhas'] },
  { re: /pontos por real|loja|varejo|acumular pontos/i, href: ['estudos/acumulo-de-pontos-em-lojas', 'guias/programa-de-fidelidade-no-varejo', 'guias/exemplos-de-programa-de-fidelidade', 'guias/como-criar-programa-de-fidelidade'] },
  { re: /(?:juntar|acumular|ganhar|acúmulo de) (?:pontos|milhas)/i, href: ['guias/como-juntar-milhas', 'estudos/acumulo-de-pontos-em-lojas', 'guias/cartao-de-credito-com-milhas'] },
  { re: /cart[ãa]o|cart[õo]es|anuidade|fatura/i, href: ['guias/cartao-de-credito-com-milhas', 'estudos/melhor-banco-para-transferir-pontos'] },
  { re: /resgat|passagens?|trecho|voos?|tarifa/i, href: ['estudos/resgate-com-desconto-em-pontos', 'guias/quanto-valem-as-milhas', 'guias/smiles-latam-pass-ou-azul', 'estudos/concorrencia-smiles-azul-latam-pass'] },
  { re: /programa de (?:fidelidade|recompensas|pontos)|cashback|coaliz[ãa]o|loyalty|lealdade|reten[çc][ãa]o|CRM|clientes/i, href: ['guias/exemplos-de-programa-de-fidelidade', 'guias/como-criar-programa-de-fidelidade', 'guias/como-funciona-programa-de-fidelidade', 'guias/indicadores-de-programa-de-fidelidade', 'estudos/panorama-da-fidelizacao', 'guias/indicadores-do-mercado-de-fidelidade', 'guias/glossario-de-fidelidade'] },
];

const noAr = (agora: Date): Map<string, Escolha> => new Map([
  ...guiasNoAr(agora).map((c) => [`guias/${c.slug}`, { secao: 'guias', c }] as [string, Escolha]),
  ...estudosNoAr(agora).map((c) => [`estudos/${c.slug}`, { secao: 'estudos', c }] as [string, Escolha]),
]);

/** Até três textos: um de cada assunto da chamada, na ordem das regras; sobrando lugar, os outros do assunto principal, variando por matéria. */
export function conteudoDaMateria(m: { slug: string; titulo: string; resumo: string }, agora = new Date()): Escolha[] {
  const textos = noAr(agora);
  const chamada = `${m.titulo}\n${m.resumo}`;
  const grupos = ASSUNTOS.filter((a) => a.re.test(chamada)).map((a) => distribuido(a.href.filter((h) => textos.has(h)), m.slug, MAX_NA_MATERIA)).filter((g) => g.length);
  const ordem = [...grupos.map((g) => g[0]!), ...(grupos[0] ?? [])];
  return [...new Set(ordem)].slice(0, MAX_NA_MATERIA).map((h) => textos.get(h)!);
}

/** Guias e estudos que tratam do programa, espalhados quando são muitos. */
export function conteudoDoPrograma(slug: string, limite = 5, agora = new Date()): Escolha[] {
  return distribuido([...noAr(agora).values()].filter(({ c }) => c.programas?.includes(slug)), slug, limite);
}

/** Capa: três guias e três estudos; a seleção muda a cada dia para todos passarem por ela. */
export function conteudoDaCapa(dia: string, agora = new Date()): { guias: Conteudo[]; estudos: Conteudo[] } {
  return { guias: distribuido(guiasNoAr(agora), `g${dia}`, 3), estudos: distribuido(estudosNoAr(agora), `e${dia}`, 3) };
}

/** Busca do portal: o termo no título, na resposta ou nas perguntas. Todas as palavras precisam aparecer. */
export function conteudoDaBusca(q: string, limite = 5, agora = new Date()): Escolha[] {
  const normal = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const palavras = normal(q).split(/[^a-z0-9]+/).filter((p) => p.length >= 3);
  if (!palavras.length) return [];
  const nota = ({ c }: Escolha) => {
    const titulo = normal(c.titulo), resto = normal([c.descricao, c.resposta, ...c.perguntas.map((x) => x.p)].join(' '));
    if (!palavras.every((p) => titulo.includes(p) || resto.includes(p))) return 0;
    return 1 + palavras.filter((p) => titulo.includes(p)).length;
  };
  return [...noAr(agora).values()].map((x) => ({ x, n: nota(x) })).filter((y) => y.n).sort((a, b) => b.n - a.n).slice(0, limite).map((y) => y.x);
}

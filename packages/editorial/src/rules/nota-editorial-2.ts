import type { Editoria } from '../types';
import { notaEditorial, semAcento, type CriterioNota, type FaixaNota, type FonteParaNota, type ItemParaNota, type PropostaNota } from './nota-editorial';

/**
 * Régua editorial 2.0 (PROMPT MASTER do proprietário, 17/12/2026: "revisão editorial dos 7.538 registros e recalibragem do classificador").
 * Determinística (sem modelo, custo zero), auditável e a MESMA para o acervo e para as barradas novas de cada rodada.
 *  - Pesos: aderência a loyalty 30, estratégia e negócios 20, inovação e tecnologia 15, impacto de mercado 15, atualidade 10, fonte 10.
 *  - Contexto antes de palavra-chave: sem ligação concreta com loyalty, estratégia, tecnologia e impacto valem no máximo a metade, e o
 *    gate 1 reprova (nota alta não salva matéria de bolsa, dólar ou executivo sem relação com fidelidade).
 *  - Publicar já: nota 85+ ou nota 75+ com ligação direta forte com loyalty (24+ de 30); a tecnologia (15) raramente pontua numa mudança
 *    de programa, então a faixa 85+ sozinha deixaria de fora a pauta central do portal. As faixas orientam; os gates decidem.
 *  - Antiguidade deixa de bloquear: só pesa na atualidade (10 pontos) e decide entre publicar já ou publicar após atualização.
 *  - Sete gates obrigatórios: conexão com loyalty, informação verificável, fonte identificável, produção original possível, sem
 *    duplicidade, informação válida (oferta vencida não volta) e valor informativo.
 *  - A decisão recomendada nunca publica sozinha: a publicação passa pela Fábrica (triagem, checagem, revisão, anti-cópia, recibo).
 */
export const NOTA_VERSAO_2 = 'reavaliacao-2.0';

export type DecisaoRecomendada =
  | 'PUBLICAR_IMEDIATAMENTE' | 'PUBLICAR_APOS_ATUALIZACAO' | 'CONTEUDO_DE_REFERENCIA' | 'MANTER_NO_RADAR' | 'REJEITAR' | 'REVISAO_HUMANA';
export type TipoConteudo =
  | 'Notícia' | 'Análise' | 'Estudo' | 'Pesquisa' | 'Benchmark' | 'Tendência' | 'Comunicado' | 'Oferta' | 'Regulatório' | 'Opinião' | 'Conteúdo de referência';
export type Prioridade = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';
export type Atualidade = 'recente (até 7 dias)' | 'atual (8 a 30 dias)' | 'histórica (31 a 365 dias)' | 'arquivo (mais de 1 ano)' | 'sem data';
export type Nivel = 'alta' | 'média' | 'baixa';
export type NivelRisco = 'baixo' | 'médio' | 'alto';

export interface GatesEditoriais {
  conexaoLoyalty: boolean; verificavel: boolean; fonteIdentificavel: boolean; originalPossivel: boolean;
  semDuplicidade: boolean; valida: boolean; valorInformativo: boolean;
}

export interface NotaEditorial2 {
  versao: string;
  nota: number;
  /** Compatível com as colunas da tabela: 85+ alta, 70–84 relevante, 40–69 monitoramento, 0–39 descarte. */
  faixa: FaixaNota;
  /** Compatível com a fila do Studio: publicar já = reentrada; atualização/revisão humana = revisao; referência/radar = monitorar. */
  proposta: PropostaNota;
  decisao: DecisaoRecomendada;
  prioridade: Prioridade;
  tipo: TipoConteudo;
  editoria: Editoria;
  secundarias: Editoria[];
  tags: string[];
  empresas: string[];
  gates: GatesEditoriais;
  deveSerRecuperada: boolean;
  validacaoOficial: boolean;
  potencial: string;
  /** Compatível com a régua 1.0 (coluna "Tipo" do Studio). */
  oportunidade: string;
  atualidade: Atualidade;
  confianca: Nivel;
  risco: NivelRisco;
  provisoria: boolean;
  antiga: boolean;
  /** Nota da régua 1.0, para a coluna "Score anterior". */
  notaAnterior: number;
  criterios: { loyalty: CriterioNota; estrategia: CriterioNota; inovacao: CriterioNota; impacto: CriterioNota; atualidade: CriterioNota; fonte: CriterioNota };
  justificativa: string;
}

type Termos = ReadonlyArray<readonly [string, RegExp]>;
const achados = (termos: Termos, t: string): string[] => termos.filter(([, re]) => re.test(t)).map(([n]) => n);

const ESTRATEGIA: Termos = [
  ['modelo de receita', /\b(?:receitas? (?:recorrentes?|com (?:pontos|milhas|o programa))|monetiza(?:cao|r)|modelo de negocios?|venda de pontos|rentabilidade)\b/],
  ['parceria comercial', /\b(?:parcerias?|acordo comercial|alianca|co-?branded|cobrand)\b/],
  ['mudanca no programa', /\b(?:muda|mudanca|altera|alteracao|novas? regras?|reformula|desvaloriza|reajuste|encerra)\b/],
  ['m&a', /\b(?:aquisicao|aquisicoes|fusao|joint venture|compra (?:da|do) (?:empresa|programa|startup)|ipo|spin.?off)\b/],
  ['novo produto', /\b(?:lanca(?:mento)?|lancam|novo (?:produto|cartao|programa|servico|clube|plano)|nova (?:categoria|plataforma|funcionalidade))\b/],
  ['expansao', /\b(?:expansao|expande|amplia|chega (?:a|ao|aos)|novos? mercados?|internacionaliza)\b/],
  ['novo canal', /\b(?:novo canal|whatsapp|marketplace proprio|app proprio|superapp|omnicanal)\b/],
  ['coalizao e ecossistema', /\b(?:coaliz(?:ao|oes)|ecossistemas?|hub de (?:beneficios|parceiros))\b/],
];
const INOVACAO: Termos = [
  ['ia', /\b(?:inteligencia artificial|ia generativa|machine learning|agentes? de ia|agentic|ia)\b/],
  ['personalizacao', /\b(?:personaliza(?:cao|do|da)|hiperpersonaliza|recomendac(?:ao|oes))\b/],
  ['crm e cdp', /\b(?:crm|cdp|customer data platform)\b/],
  ['dados e analytics', /\b(?:analytics|dados (?:de|dos) clientes|first.party|big data|ciencia de dados)\b/],
  ['automacao', /\b(?:automacao|automatiza)\b/],
  ['pagamentos', /\b(?:pagamentos?|pix|carteiras? digita(?:l|is)|wallet|open finance|maquininhas?)\b/],
  ['tokenizacao', /\b(?:tokeniza(?:cao|do)|blockchain|nft|cripto)\b/],
  ['infraestrutura de loyalty', /\b(?:plataforma de (?:fidelidade|loyalty|pontos)|loyaltytech|martech|api)\b/],
];
const BASE_IMPACTADA = /\b\d+(?:[.,]\d+)?\s?(?:mil|milhao|milhoes|bilhao|bilhoes)\s+(?:de\s+)?(?:clientes|membros|participantes|usuarios|associados|cadastrados|consumidores|passageiros)\b/;
const NUMEROS = /\b(?:r\$\s?\d|us\$\s?\d|\d+(?:[.,]\d+)?\s?%|\d+(?:[.,]\d+)?\s?(?:mil|milhao|milhoes|bilhao|bilhoes))/;
const ACAO = /\b(?:lanca|muda|mudanca|altera|novas? regras?|encerra|fim do|reduz|aumenta|amplia|parceria|aquisicao|fusao|multa|proibe|desvaloriza|reajuste)\b/;

/** Mercado financeiro genérico: cotação, bolsa, juros. Sem sinal direto de fidelidade, reprova o gate 1. */
const FINANCAS_GENERICAS = /\b(?:dolar|ibovespa|bolsa de valores|b3|acoes? (?:da|do|de)|cambio|cotacao|selic|juros futuros|wall street|nasdaq|criptomoedas?|bitcoin)\b/;
/** Sinais indiretos que, juntos (2+), sustentam a ligação com loyalty mesmo sem a palavra "fidelidade". */
const INDIRETOS_FORTES = ['cartao de credito', 'anuidade', 'sala vip', 'beneficios', 'engajamento', 'experiencia do cliente', 'personalizacao', 'assinatura'];

const TIPO: ReadonlyArray<readonly [TipoConteudo, RegExp]> = [
  ['Oferta', /\b(?:promocao|promocoes|bonus de (?:ate )?\d+|ate \d+% de bonus|\d+% de bonus|transferencias? bonificadas?|compre pontos|compra de (?:pontos|milhas) com|desconto de|cupo(?:m|ns)|black friday|liquidacao|passagens? a partir de|tarifas? a partir de|milhas? a partir de|so hoje|ultimo dia|ultimas horas)\b/],
  ['Regulatório', /\b(?:projeto de lei|resolucao|regulamentacao|portaria|decreto|procon|senacon|anpd|lgpd|anac (?:aprova|multa|determina|publica)|banco central (?:aprova|regula|determina|publica)|multa(?:da|do)?|stf|stj|cade (?:aprova|investiga))\b/],
  ['Pesquisa', /\b(?:pesquisa (?:da|do|de|com|mostra|revela|aponta)|levantamento|survey|sondagem)\b/],
  ['Estudo', /\b(?:estudo|relatorio|report|white ?paper|anuario)\b/],
  ['Benchmark', /\b(?:ranking|benchmark|comparativo|os melhores|melhores programas|top \d+)\b/],
  ['Tendência', /\b(?:tendencias?|trends?|o futuro d[oa]s?|proxima geracao|em 20\d\d,)\b/],
  ['Opinião', /\b(?:opiniao|artigo de opiniao|coluna|colunista|editorial)\b/],
  ['Análise', /\b(?:analise|entenda|por que|vale a pena|o que muda|guia|como funciona)\b/],
  ['Comunicado', /\b(?:comunicado|anuncia|nomeia|nomeacao|assume (?:a|o) (?:cargo|presidencia|diretoria)|fato relevante)\b/],
];
/** Tipos de leitura permanente: não perdem valor com o tempo. */
const PERMANENTES: ReadonlySet<TipoConteudo> = new Set(['Estudo', 'Pesquisa', 'Benchmark', 'Tendência', 'Análise']);
/** Tipos cuja informação muda com o tempo (vigência, regra, condição): antigos pedem atualização antes de publicar. */
const VIGENCIA = /\b(?:regras?|regulamentos?|vigencia|validade|condic(?:ao|oes)|tarifas?|anuidade|taxas?|paridade|categorias?|beneficios?)\b/;
const RISCO = /\b(?:processo|condena|investigacao|denuncia|fraude|golpe|vazamento|acusa|irregular|ilegal|multa)\b/;

function diasDesde(publishedAt: string | null, now: Date): number | null {
  if (!publishedAt) return null;
  const t = Date.parse(publishedAt);
  return Number.isFinite(t) ? Math.max(0, (now.getTime() - t) / 86_400_000) : null;
}
function atualidadeDe(d: number | null): Atualidade {
  return d === null ? 'sem data' : d <= 7 ? 'recente (até 7 dias)' : d <= 30 ? 'atual (8 a 30 dias)' : d <= 365 ? 'histórica (31 a 365 dias)' : 'arquivo (mais de 1 ano)';
}

export function notaEditorial2(item: ItemParaNota, fonte: FonteParaNota | undefined, now: Date): NotaEditorial2 {
  const v1 = notaEditorial(item, fonte, now);
  const titulo = semAcento(item.title ?? '');
  const corpo = semAcento((item.text ?? '').slice(0, 6000));
  const tudo = `${titulo}\n${corpo}`;
  const findings = item.findings ?? [];

  // A. Aderência a loyalty (30): mesma leitura de sinais da régua 1.0 (direto no título vale mais; indireto soma).
  const indiretos = v1.criterios.fidelidade.sinais.filter((s) => s.startsWith('indireto: ')).map((s) => s.slice(10));
  const diretos = v1.criterios.fidelidade.sinais.filter((s) => !s.startsWith('indireto: '));
  const fortes = indiretos.filter((s) => INDIRETOS_FORTES.includes(s));
  const financaGenerica = FINANCAS_GENERICAS.test(titulo) && diretos.length === 0;
  const conexaoLoyalty = !financaGenerica && (diretos.length > 0 || fortes.length >= 2);
  const loyaltyPts = financaGenerica ? Math.min(6, v1.criterios.fidelidade.pontos) : v1.criterios.fidelidade.pontos;
  const loyalty: CriterioNota = { pontos: loyaltyPts, max: 30, sinais: [...v1.criterios.fidelidade.sinais.slice(0, 6), ...(financaGenerica ? ['mercado financeiro genérico'] : [])] };
  const meia = (pts: number) => (conexaoLoyalty ? pts : Math.floor(pts / 2));

  // B. Estratégia e negócios (20).
  const est = achados(ESTRATEGIA, tudo);
  const estrategia: CriterioNota = { pontos: meia(est.length ? Math.min(20, 10 + (est.length - 1) * 5 + (achados(ESTRATEGIA, titulo).length ? 3 : 0)) : 0), max: 20, sinais: est };
  // C. Inovação e tecnologia (15).
  const ino = achados(INOVACAO, tudo);
  const inovacao: CriterioNota = { pontos: meia(Math.min(15, ino.length * 5)), max: 15, sinais: ino };
  // D. Impacto de mercado (15): empresas relevantes, base impactada, ação concreta, efeito no Brasil.
  const baseImp = BASE_IMPACTADA.test(tudo);
  const impBruto = Math.min(6, v1.empresas.length * 3) + (baseImp ? 4 : NUMEROS.test(tudo) ? 2 : 0) + (ACAO.test(tudo) ? 3 : 0) + (v1.pais === 'BR' || /\bbrasil/.test(tudo) ? 2 : 0);
  const impacto: CriterioNota = { pontos: meia(Math.min(15, impBruto)), max: 15, sinais: [...v1.empresas.slice(0, 4).map((e) => `empresa: ${e}`), ...(baseImp ? ['base de clientes impactada'] : []), ...(v1.pais === 'BR' ? ['Brasil'] : [])] };

  // Tipo de conteúdo (primeiro padrão que casa no título; depois no corpo, menos a oferta, que só vale pelo título ou 2+ sinais).
  let tipo: TipoConteudo = 'Notícia';
  const noTitulo = TIPO.find(([, re]) => re.test(titulo));
  if (noTitulo) tipo = noTitulo[0];
  else { const noCorpo = TIPO.find(([t, re]) => t !== 'Oferta' && t !== 'Opinião' && re.test(corpo)); if (noCorpo && ['Pesquisa', 'Estudo', 'Regulatório'].includes(noCorpo[0])) tipo = noCorpo[0]; }

  // E. Atualidade (10): a idade pesa aqui e só aqui; leitura permanente não cai abaixo de 7; duplicata zera.
  const dias = diasDesde(item.publishedAt, now);
  const duplicada = findings.includes('duplicate');
  let atu = dias === null ? 4 : dias <= 7 ? 10 : dias <= 30 ? 8 : dias <= 180 ? 6 : dias <= 365 ? 4 : 2;
  if (PERMANENTES.has(tipo)) atu = Math.max(atu, 7);
  if (duplicada) atu = 0;
  const atualidadeC: CriterioNota = { pontos: atu, max: 10, sinais: [duplicada ? 'duplicata' : dias === null ? 'sem data na fonte' : `${Math.floor(dias)} dia(s)`, ...(PERMANENTES.has(tipo) ? ['leitura permanente'] : [])] };

  // F. Fonte (10): oficial 10, regulador 9, blog de milhas 7, imprensa e blogs 6, governo 5, fora do cadastro 3; estudo/pesquisa +1.
  const p = fonte?.prioridade;
  let fon = p === undefined ? 3 : p <= 1 ? 10 : p <= 2 ? 9 : p <= 2.5 ? 7 : p <= 3 ? 6 : p <= 4 ? 5 : 3;
  if (tipo === 'Estudo' || tipo === 'Pesquisa') fon = Math.min(10, fon + 1);
  const fonteC: CriterioNota = { pontos: fon, max: 10, sinais: [p === undefined ? 'fonte fora do cadastro' : `prioridade ${p}`] };

  const nota = Math.max(0, Math.min(100, loyalty.pontos + estrategia.pontos + inovacao.pontos + impacto.pontos + atu + fon));

  // Gates.
  const texto = (item.text ?? '').trim();
  const provisoria = item.acesso === 'via-provedor' || texto.length < 300;
  const antiga = dias !== null && dias > 7;
  const tipoOferta = tipo === 'Oferta';
  const gates: GatesEditoriais = {
    conexaoLoyalty,
    verificavel: Boolean(item.url) && (texto.length >= 300 || (item.acesso === 'via-provedor' && texto.length >= 120)),
    fonteIdentificavel: Boolean(item.sourceId) && Boolean(item.url),
    originalPossivel: texto.length >= 300,
    semDuplicidade: !duplicada,
    valida: !(tipoOferta && (dias === null || dias > 7)),
    valorInformativo: nota >= 55 || (PERMANENTES.has(tipo) && nota >= 50),
  };

  const validacaoOficial = p === undefined || p > 2 || findings.includes('needs_primary_anchor') || findings.includes('blog_unconfirmed');
  let decisao: DecisaoRecomendada; let motivo: string;
  if (!gates.conexaoLoyalty) { decisao = 'REJEITAR'; motivo = financaGenerica ? 'mercado financeiro sem ligação com fidelidade' : 'sem conexão concreta com loyalty'; }
  else if (!gates.semDuplicidade) { decisao = 'REJEITAR'; motivo = 'duplicata de outra matéria'; }
  else if (tipoOferta) {
    if (!gates.valida) { decisao = 'REJEITAR'; motivo = dias === null ? 'oferta sem data: não dá para saber se vale' : 'oferta vencida (mais de 7 dias)'; }
    else { decisao = 'MANTER_NO_RADAR'; motivo = 'oferta ativa: rota de ofertas, fora da home'; }
  } else if (nota < 40) { decisao = 'REJEITAR'; motivo = 'nota abaixo de 40'; }
  else if (!gates.fonteIdentificavel) { decisao = 'REVISAO_HUMANA'; motivo = 'fonte não identificada'; }
  else if (!gates.verificavel || !gates.originalPossivel) { decisao = nota >= 70 ? 'REVISAO_HUMANA' : 'MANTER_NO_RADAR'; motivo = 'só título e trecho: pouca evidência para matéria original'; }
  else if (dias === null) { decisao = nota >= 70 ? 'REVISAO_HUMANA' : 'MANTER_NO_RADAR'; motivo = 'data da fonte não verificada'; }
  else if (PERMANENTES.has(tipo) && tipo !== 'Análise') {
    if (nota >= 85) { decisao = 'PUBLICAR_IMEDIATAMENTE'; motivo = `${tipo.toLowerCase()} de alta relevância`; }
    else if (nota >= 55) { decisao = 'CONTEUDO_DE_REFERENCIA'; motivo = `${tipo.toLowerCase()} útil como referência`; }
    else { decisao = 'MANTER_NO_RADAR'; motivo = 'estudo de baixa relevância'; }
  } else if (nota >= 85 || (nota >= 75 && loyalty.pontos >= 24)) {
    if (dias > 30 && (tipo === 'Regulatório' || VIGENCIA.test(titulo))) { decisao = 'PUBLICAR_APOS_ATUALIZACAO'; motivo = 'relevante, mas regra/condição pode ter mudado desde a fonte'; }
    else { decisao = 'PUBLICAR_IMEDIATAMENTE'; motivo = antiga ? 'antiga e ainda válida: publicar com a data original' : 'relevante e recente'; }
  } else if (nota >= 70) { decisao = 'PUBLICAR_APOS_ATUALIZACAO'; motivo = 'candidata: validar vigência e números antes'; }
  else { decisao = 'MANTER_NO_RADAR'; motivo = nota >= 55 ? 'monitorar desdobramentos' : 'baixa prioridade'; }

  const prioridade: Prioridade = decisao === 'PUBLICAR_IMEDIATAMENTE' ? 'P0'
    : decisao === 'PUBLICAR_APOS_ATUALIZACAO' || decisao === 'REVISAO_HUMANA' ? 'P1'
    : decisao === 'CONTEUDO_DE_REFERENCIA' || (decisao === 'MANTER_NO_RADAR' && nota >= 55) ? 'P2'
    : decisao === 'MANTER_NO_RADAR' ? 'P3' : 'P4';
  const faixa: FaixaNota = nota >= 85 ? 'alta' : nota >= 70 ? 'relevante' : nota >= 40 ? 'monitoramento' : 'descarte';
  const proposta: PropostaNota = decisao === 'PUBLICAR_IMEDIATAMENTE' ? 'reentrada'
    : decisao === 'PUBLICAR_APOS_ATUALIZACAO' || decisao === 'REVISAO_HUMANA' ? 'revisao'
    : decisao === 'REJEITAR' ? 'descartar' : 'monitorar';
  const confianca: Nivel = provisoria || dias === null ? 'baixa' : texto.length >= 800 && Object.values(gates).every(Boolean) ? 'alta' : 'média';
  const risco: NivelRisco = tipo === 'Regulatório' || RISCO.test(titulo) ? 'alto' : validacaoOficial || provisoria ? 'médio' : 'baixo';
  const potencial = decisao === 'REJEITAR' ? '—'
    : `${tipo === 'Notícia' ? 'pauta' : tipo.toLowerCase()} sobre ${v1.oportunidade.replace(/_/g, ' ')}${v1.empresas.length ? ` (${v1.empresas.slice(0, 3).join(', ')})` : ''}`;
  const criterios = { loyalty, estrategia, inovacao, impacto, atualidade: atualidadeC, fonte: fonteC };
  const reprovados = (Object.entries(gates) as Array<[keyof GatesEditoriais, boolean]>).filter(([, ok]) => !ok).map(([g]) => g);
  const justificativa = `${motivo}. ` + (Object.entries(criterios) as Array<[string, CriterioNota]>)
    .map(([k, c]) => `${k} ${c.pontos}/${c.max}${c.sinais.length ? ` (${c.sinais.slice(0, 3).join('; ')})` : ''}`).join(' · ')
    + (reprovados.length ? ` · gates reprovados: ${reprovados.join(', ')}` : '');

  return {
    versao: NOTA_VERSAO_2, nota, faixa, proposta, decisao, prioridade, tipo, editoria: v1.editoria, secundarias: v1.secundarias, tags: v1.tags, empresas: v1.empresas,
    gates, deveSerRecuperada: decisao === 'PUBLICAR_IMEDIATAMENTE' || decisao === 'PUBLICAR_APOS_ATUALIZACAO', validacaoOficial, potencial, oportunidade: v1.oportunidade,
    atualidade: atualidadeDe(dias), confianca, risco, provisoria, antiga, notaAnterior: v1.nota, criterios, justificativa,
  };
}

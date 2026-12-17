import type { Editoria } from '../types';

/**
 * Nota editorial de 0 a 100 (pedido do proprietário, 17/12/2026, "reprocessamento editorial e recuperação de notícias rejeitadas").
 * Determinística (sem modelo, custo zero) e auditável: cada critério devolve os pontos e os sinais que os justificam.
 * Pesos dados pelo proprietário: fidelidade 30, editorias 20, impacto 20, novidade 15, Brasil 10, qualidade da fonte 5.
 * Faixas: 80+ alta, 60–79 relevante, 40–59 monitoramento (nunca publica sozinha), 0–39 descarte.
 * Regras de não-descarte: falta de palavra de fidelidade, ser do exterior ou vir de fonte não especializada SÓ tiram pontos do critério
 * respectivo; nenhum deles zera a nota sozinho. A nota não publica nada: decide a fila (reentrada na Fábrica, revisão, monitorar, descartar).
 * Item só com título e trecho (lido por provedor ou texto curto) fica com classificação PROVISÓRIA e nunca vai direto para a reentrada.
 */
export const NOTA_VERSAO = 'reavaliacao-1.0';

export type FaixaNota = 'alta' | 'relevante' | 'monitoramento' | 'descarte';
export type PropostaNota = 'reentrada' | 'revisao' | 'monitorar' | 'descartar';
export type PaisNota = 'BR' | 'exterior' | 'indefinido';

export interface ItemParaNota {
  title: string;
  text: string;
  url: string;
  sourceId: string;
  publishedAt: string | null;
  acesso?: string;
  /** Códigos de achado da decisão original (ex.: duplicate) que pesam na novidade. */
  findings?: readonly string[];
}
export interface FonteParaNota {
  id: string;
  host?: string;
  editorias?: readonly Editoria[];
  /** Prioridade da fila (sourcePriority): 1 oficial … 4 governo; ausente = desconhecida. */
  prioridade?: number;
}
export interface CriterioNota { pontos: number; max: number; sinais: string[] }
export interface NotaEditorial {
  versao: string;
  nota: number;
  faixa: FaixaNota;
  proposta: PropostaNota;
  provisoria: boolean;
  /** Mais de 7 dias da publicação na fonte: nunca volta sozinha (decisão humana). */
  antiga: boolean;
  editoria: Editoria;
  secundarias: Editoria[];
  tags: string[];
  empresas: string[];
  pais: PaisNota;
  segmento: string;
  oportunidade: string;
  criterios: { fidelidade: CriterioNota; editorias: CriterioNota; impacto: CriterioNota; novidade: CriterioNota; brasil: CriterioNota; fonte: CriterioNota };
  justificativa: string;
}

type Termos = ReadonlyArray<readonly [string, RegExp]>;

/** Texto sem acento e em minúsculas: os padrões abaixo são escritos sem acento. */
export function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
const achados = (termos: Termos, t: string): string[] => termos.filter(([, re]) => re.test(t)).map(([n]) => n);

const MARCAS_FIDELIDADE = /\b(?:livelo|smiles|latam pass|tudoazul|azul fidelidade|esfera|dotz|km de vantagens|premmia|iupp|meliuz|atomos|multiplus|abemf|stix|mooba|all accor|aadvantage|mileageplus|skymiles|flying blue|avios|lifemiles|connectmiles|bonvoy|hilton honors|world of hyatt|ihg one rewards)\b/;

/** Sinal direto de fidelidade (inclui o vocabulário em inglês do Global Loyalty). */
const FIDELIDADE: Termos = [
  ['milhas', /\bmilhas?\b/],
  ['pontos', /\bpontos\b(?!\s+(?:percentuais|base|de\s+(?:venda|atendimento|onibus|ataque|vista|partida)))/],
  ['fidelidade', /\bfideli(?:dade|zacao|zar)\b/],
  ['cashback', /\bcash\s?back\b/],
  ['recompensas', /\brecompensas?\b/],
  ['programa de fidelidade', /\bprogramas? de (?:pontos|milhas|fidelidade|relacionamento|vantagens|recompensas|beneficios|cashback)\b/],
  ['transferencia bonificada', /\b(?:transferencias? bonificadas?|bonus de transferencia)\b/],
  ['resgate', /\bresgates? (?:de|com) (?:pontos|milhas|passagens)\b/],
  ['clube de assinatura', /\bclubes? (?:smiles|livelo|latam pass|azul|esfera|de assinatura)\b/],
  ['status e categoria', /\b(?:categoria elite|categorias? do programa|regras de categoria|status credits?|status (?:elite|diamante|black|ouro|prata|gold|platinum)|elite status|status match)\b/],
  ['marca de fidelidade', MARCAS_FIDELIDADE],
  ['loyalty', /\b(?:loyalty|frequent flyer|rewards? program|award (?:seat|ticket|chart|space)|miles)\b/],
];

/** Sinal indireto: economia de pontos, serviços financeiros, CRM, varejo, viagem, tecnologia e regulação ligados ao relacionamento. */
const INDIRETOS: Termos = [
  ['cartao de credito', /\bcart(?:ao|oes) (?:de credito|black|platinum|infinite|signature|gold|premium)\b/],
  ['anuidade', /\banuidade\b/],
  ['sala vip', /\b(?:salas? vip|lounge)\b/],
  ['beneficios', /\bbeneficios?\b/],
  ['assinatura', /\b(?:assinaturas?|assinantes?)\b/],
  ['engajamento', /\b(?:engajamento|retencao|churn|relacionamento com (?:o )?cliente)\b/],
  ['experiencia do cliente', /\b(?:experiencia do cliente|jornada do cliente|cx|nps|crm)\b/],
  ['personalizacao', /\b(?:personalizacao|dados (?:de|dos) clientes|first.party)\b/],
  ['pagamentos', /\b(?:meios? de pagamento|pix|carteiras? digita(?:l|is)|open finance)\b/],
  ['promocao', /\b(?:promocao|promocoes|campanha promocional|cupons?|desconto)\b/],
  ['cliente', /\b(?:clientes?|consumidor(?:es)?|passageiros?|hospedes)\b/],
  ['fraude e dados', /\b(?:fraudes?|golpes?|dados pessoais|lgpd|vazamentos?)\b/],
  ['varejo', /\b(?:varejo|e-commerce|marketplaces?)\b/],
  ['banco e cartao', /\b(?:bancos?|fintechs?|cart(?:ao|oes))\b/],
];

/** Vocabulário por editoria (pontuação: título vale 3, corpo vale 1 por termo distinto). */
const POR_EDITORIA: Record<Editoria, Termos> = {
  pontos: [
    ['milhas', /\bmilhas?\b/], ['pontos', /\bpontos\b(?!\s+(?:percentuais|base))/], ['transferencia', /\btransferencias?\b(?=.{0,40}\b(?:pontos|milhas|bonus|bonificad))/],
    ['bonus', /\bbonus\b/], ['resgate', /\bresgates?\b/], ['emissao', /\bemiss(?:ao|oes)\b/], ['milheiro', /\b(?:milheiro|cpm)\b/], ['award', /\baward\b/],
  ],
  programas: [
    ['programa de fidelidade', /\bprogramas? de (?:fidelidade|relacionamento|pontos|vantagens|recompensas)\b/], ['marca de fidelidade', MARCAS_FIDELIDADE],
    ['clube', /\bclubes?\b/], ['categoria', /\b(?:categorias?(?: elite| do programa)?|status credits?|status (?:elite|diamante|black|ouro|prata|gold|platinum)|nivel (?:elite|diamante))\b/], ['regulamento', /\bregulamentos?\b/],
    ['loyalty program', /\b(?:loyalty program|frequent flyer program|rewards program)\b/],
  ],
  bancos: [
    ['cartao', /\bcart(?:ao|oes)\b/], ['anuidade', /\banuidade\b/], ['banco', /\bbancos?\b/], ['fintech', /\b(?:fintechs?|neobancos?)\b/], ['emissor', /\bemissor(?:es)?\b/],
    ['bandeira', /\b(?:visa|mastercard|american express|amex|elo)\b/],
    ['instituicao', /\b(?:nubank|itau|bradesco|santander|banco do brasil|caixa|inter|c6 bank|c6|btg|xp|sicredi|sicoob|picpay|mercado pago|pagbank|neon|will bank)\b/],
    ['open finance', /\bopen finance\b/], ['pix', /\bpix\b/], ['credito', /\b(?:limite de credito|fatura|credito)\b/],
  ],
  varejo: [
    ['cashback', /\bcash\s?back\b/], ['varejo', /\b(?:varejo|varejistas?)\b/], ['e-commerce', /\b(?:e-commerce|ecommerce|marketplaces?|loja online)\b/],
    ['supermercado', /\b(?:supermercados?|atacarejo|farmacias?|postos? de combustivel)\b/], ['cupom', /\bcupo(?:m|ns)\b/],
    ['varejista', /\b(?:meliuz|mercado livre|magalu|magazine luiza|amazon|ifood|shopee|americanas|casas bahia|renner|carrefour|pao de acucar|gpa|raia|drogasil|natura|boticario)\b/],
  ],
  travel: [
    ['aerea', /\b(?:companhias? aereas?|aereas?|voos?|passagens?|aeroportos?|tarifas?)\b/], ['hotel', /\b(?:hoteis|hotel(?:aria)?|hospedage(?:m|ns)|resorts?|cruzeiros?)\b/],
    ['turismo', /\b(?:turismo|viage(?:m|ns)|destinos?|agencias? de viagem|operadoras? de turismo)\b/],
    ['empresa aerea', /\b(?:latam|gol|azul|tap|american airlines|united|delta|emirates|qatar|air france|klm|iberia|copa airlines)\b/],
  ],
  tech: [
    ['ia', /\b(?:inteligencia artificial|ia generativa|machine learning|ia|agentes? de ia)\b/], ['plataforma', /\bplataformas?\b/], ['app', /\b(?:aplicativos?|apps?|superapps?)\b/],
    ['tecnologia', /\b(?:tecnologias?|startups?|martech|loyaltytech|software|api|nuvem|cloud)\b/], ['digital', /\b(?:digita(?:l|is)|transformacao digital)\b/],
  ],
  crm: [
    ['crm', /\b(?:crm|cx|nps)\b/], ['experiencia', /\b(?:experiencia do cliente|jornada do cliente|atendimento|sac|ouvidoria)\b/],
    ['retencao', /\b(?:retencao|churn|engajamento|relacionamento com (?:o )?cliente)\b/], ['personalizacao', /\b(?:personalizacao|segmentacao|dados (?:de|dos) clientes)\b/],
    ['reclamacao', /\b(?:reclamac(?:ao|oes)|reclame aqui|falhas?|instabilidade)\b/], ['marketing', /\b(?:marketing|campanhas?|branding)\b/],
  ],
  regulacao: [
    ['dados', /\b(?:lgpd|anpd|protecao de dados|vazamentos?|privacidade|acesso indevido|dados (?:pessoais|de clientes|de cpf)|ataque hacker|ciberataque)\b/], ['consumidor', /\b(?:procon|senacon|defesa do consumidor|codigo de defesa|direitos? do (?:consumidor|passageiro))\b/],
    ['regulador', /\b(?:anac|banco central|bacen|cade|cvm|susep|conselho monetario)\b/], ['norma', /\b(?:resolucao|regulamentacao|projeto de lei|lei|portaria|decreto|norma|multas?)\b/],
  ],
  mercado: [
    ['m&a', /\b(?:aquisicao|aquisicoes|fusao|compra da|joint venture|ipo|oferta de acoes)\b/], ['resultado', /\b(?:resultados?|lucro|receita|faturamento|balanco|trimestre|ebitda)\b/],
    ['executivo', /\b(?:ceo|executivos?|presidente|diretor(?:a)?|nomead[oa]|assume)\b/], ['investimento', /\b(?:investimentos?|aporte|rodada|valuation)\b/], ['parceria', /\b(?:parcerias?|acordo)\b/],
    ['mercado', /\b(?:mercado|setor|market share|participacao de mercado)\b/],
  ],
  global: [
    ['ingles', /\b(?:loyalty|rewards?|frequent flyer|airlines?|hotels?|members?|elite)\b/], ['exterior', /\b(?:internacional|exterior|estados unidos|eua|europa|reino unido|asia|mundial|global)\b/],
    ['marca global', /\b(?:marriott|bonvoy|hilton|hyatt|ihg|accor|aadvantage|mileageplus|skymiles|flying blue|avios|emirates skywards|starbucks rewards)\b/],
  ],
};

/** Ordem de desempate: o protagonista da história (como a triagem) e Travel só por último. */
const ORDEM_DESEMPATE: readonly Editoria[] = ['bancos', 'pontos', 'programas', 'varejo', 'mercado', 'regulacao', 'tech', 'crm', 'global', 'travel'];

const EMPRESAS: Termos = [
  ['Smiles', /\bsmiles\b/], ['Livelo', /\blivelo\b/], ['LATAM Pass', /\blatam pass\b/], ['LATAM', /\blatam\b(?! pass)/], ['Azul', /\bazul\b/], ['GOL', /\bgol\b/],
  ['Esfera', /\besfera\b/], ['Dotz', /\bdotz\b/], ['Méliuz', /\bmeliuz\b/], ['Itaú', /\bitau\b/], ['Bradesco', /\bbradesco\b/], ['Santander', /\bsantander\b/],
  ['Nubank', /\bnubank\b/], ['Banco do Brasil', /\bbanco do brasil\b/], ['Caixa', /\bcaixa\b/], ['Inter', /\bbanco inter\b/], ['C6 Bank', /\bc6\b/], ['BTG', /\bbtg\b/],
  ['XP', /\bxp\b/], ['Visa', /\bvisa\b/], ['Mastercard', /\bmastercard\b/], ['Elo', /\belo\b/], ['American Express', /\b(?:american express|amex)\b/],
  ['Mercado Livre', /\bmercado livre\b/], ['Magalu', /\b(?:magalu|magazine luiza)\b/], ['Amazon', /\bamazon\b/], ['iFood', /\bifood\b/], ['Shopee', /\bshopee\b/],
  ['Carrefour', /\bcarrefour\b/], ['GPA', /\b(?:gpa|pao de acucar)\b/], ['Renner', /\brenner\b/], ['Ipiranga', /\bipiranga\b/], ['Shell', /\bshell\b/],
  ['Accor', /\baccor\b/], ['Marriott', /\bmarriott\b/], ['Hilton', /\bhilton\b/], ['TAP', /\btap\b/], ['Copa Airlines', /\bcopa airlines\b/],
  ['Decolar', /\bdecolar\b/], ['CVC', /\bcvc\b/], ['Banco Central', /\b(?:banco central|bacen)\b/], ['Anac', /\banac\b/], ['Procon', /\bprocon\b/],
];

const ACAO_IMPACTO: Termos = [
  ['lancamento', /\b(?:lanca|lancam|lancamento|estreia|novo programa|nova parceria)\b/],
  ['mudanca de regra', /\b(?:muda|mudanca|altera|alteracao|novas? regras?|reajuste|desvaloriza|encerra|fim do|acaba|suspende)\b/],
  ['aumento ou corte', /\b(?:aumenta|aumento|reduz|reducao|corta|corte|amplia)\b/],
  ['parceria', /\b(?:parceria|acordo|alianca)\b/], ['m&a', /\b(?:aquisicao|fusao|compra|ipo)\b/],
  ['resultado', /\b(?:resultado|lucro|receita|faturamento)\b/], ['sancao', /\b(?:multa|condena|proibe|investigacao|processo)\b/],
];
const NUMEROS = /\b(?:r\$\s?\d|us\$\s?\d|\d+(?:[.,]\d+)?\s?%|\d+(?:[.,]\d+)?\s?(?:mil|milhao|milhoes|bilhao|bilhoes))/;

const OPORTUNIDADE: Termos = [
  ['regulacao', /\b(?:lei|resolucao|procon|multa|anac|anpd|banco central|projeto de lei|regulamentacao)\b/],
  ['fusao_aquisicao', /\b(?:aquisicao|fusao|joint venture|ipo)\b/],
  ['resultado', /\b(?:resultado|lucro|receita|balanco|trimestre)\b/],
  ['mudanca_regra', /\b(?:muda|mudanca|novas? regras?|desvaloriza|reajuste|encerra|fim do)\b/],
  ['campanha', /\b(?:promocao|bonus|desconto|campanha|ate \d+%)\b/],
  ['lancamento', /\b(?:lanca|lancamento|novo|nova|estreia)\b/],
  ['parceria', /\b(?:parceria|acordo)\b/],
  ['executivo', /\b(?:ceo|presidente|diretor|nomead[oa])\b/],
  ['estudo', /\b(?:pesquisa|estudo|levantamento|relatorio|ranking)\b/],
  ['crise', /\b(?:falha|instabilidade|vazamento|reclamac(?:ao|oes)|golpe|fraude)\b/],
];
const SEGMENTO: Termos = [
  ['aviacao', /\b(?:companhias? aereas?|voos?|aeroportos?|latam|gol|azul|airlines?)\b/],
  ['hotelaria e turismo', /\b(?:hoteis|hotel|hospedagem|resort|cruzeiro|turismo)\b/],
  ['bancos e cartoes', /\b(?:cart(?:ao|oes)|bancos?|fintechs?|anuidade|emissor)\b/],
  ['pagamentos', /\b(?:pix|pagamentos?|carteira digital|maquininha)\b/],
  ['varejo', /\b(?:varejo|e-commerce|marketplace|supermercado|cashback)\b/],
  ['combustivel', /\b(?:postos?|combustivel|premmia|km de vantagens)\b/],
  ['tecnologia', /\b(?:plataforma|tecnologia|aplicativo|startup|inteligencia artificial)\b/],
];

const PORTUGUES = /\b(?:que|nao|para|com|uma|dos|das|mais|tambem|pelo|pela|sao|esta)\b/g;
const MENCAO_BRASIL = /\b(?:brasil|brasileir[oa]s?|no pais|reais|r\$)\b/;

function diasDesde(publishedAt: string | null, now: Date): number | null {
  if (!publishedAt) return null;
  const t = Date.parse(publishedAt);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (now.getTime() - t) / 86_400_000);
}

function faixaDe(n: number): FaixaNota { return n >= 80 ? 'alta' : n >= 60 ? 'relevante' : n >= 40 ? 'monitoramento' : 'descarte'; }

export function notaEditorial(item: ItemParaNota, fonte: FonteParaNota | undefined, now: Date): NotaEditorial {
  const titulo = semAcento(item.title ?? '');
  const corpo = semAcento((item.text ?? '').slice(0, 6000));
  const tudo = `${titulo}\n${corpo}`;

  // 1. Fidelidade (30): direto no título vale mais; indireto soma até 12 quando não há sinal direto forte.
  const fidTitulo = achados(FIDELIDADE, titulo);
  const fidTudo = [...new Set([...fidTitulo, ...achados(FIDELIDADE, corpo)])];
  const ind = achados(INDIRETOS, tudo);
  let fid = 0;
  if (fidTitulo.length) fid = fidTudo.length >= 2 ? 30 : 24;
  else if (fidTudo.length >= 2) fid = 20;
  else if (fidTudo.length === 1) fid = 12;
  fid = fid === 0 ? Math.min(15, ind.length * 5) : Math.min(30, fid + Math.min(fid >= 20 ? 6 : 12, ind.length * 4));
  const fidelidade: CriterioNota = { pontos: fid, max: 30, sinais: [...fidTitulo.map((s) => `${s} (título)`), ...fidTudo.filter((s) => !fidTitulo.includes(s)), ...ind.map((s) => `indireto: ${s}`)] };

  // 2. Editorias (20): força da editoria principal; até 2 secundárias.
  const forca = (Object.keys(POR_EDITORIA) as Editoria[]).map((ed) => {
    const t = achados(POR_EDITORIA[ed], titulo); const c = achados(POR_EDITORIA[ed], corpo).filter((x) => !t.includes(x));
    return { ed, pts: t.length * 3 + c.length, termos: [...t, ...c] };
  });
  const prefFonte = fonte?.editorias ?? [];
  const ordem = (ed: Editoria) => (prefFonte.includes(ed) ? -10 + prefFonte.indexOf(ed) : 0) + ORDEM_DESEMPATE.indexOf(ed);
  forca.sort((a, b) => b.pts - a.pts || ordem(a.ed) - ordem(b.ed));
  const top = forca[0]!;
  const editoria: Editoria = top.pts > 0 ? top.ed : (prefFonte[0] ?? 'mercado');
  const secundarias = forca.filter((f) => f.ed !== editoria && f.pts >= 2).slice(0, 2).map((f) => f.ed);
  const edPts = top.pts >= 6 ? 20 : top.pts >= 4 ? 16 : top.pts === 3 ? 12 : top.pts === 2 ? 8 : top.pts === 1 ? 4 : 0;
  const editorias: CriterioNota = { pontos: edPts, max: 20, sinais: top.pts > 0 ? [`${editoria}: ${top.termos.join(', ')}`, ...secundarias.map((s) => `secundária ${s}`)] : ['nenhum termo de editoria; editoria da fonte'] };

  // 3. Impacto (20): empresa relevante, ação de impacto, números.
  const empresas = [...new Set(achados(EMPRESAS, tudo))];
  const acoes = achados(ACAO_IMPACTO, tudo);
  const temNumero = NUMEROS.test(tudo);
  const imp = Math.min(20, (empresas.length ? Math.min(10, 6 + (empresas.length - 1) * 2) : 0) + Math.min(8, acoes.length * 4) + (temNumero ? 4 : 0));
  const impacto: CriterioNota = { pontos: imp, max: 20, sinais: [...empresas.map((e) => `empresa: ${e}`), ...acoes.map((a) => `ação: ${a}`), ...(temNumero ? ['números (R$, %, milhões)'] : [])] };

  // 4. Novidade (15): idade na fonte; duplicata zera.
  const dias = diasDesde(item.publishedAt, now);
  const duplicada = (item.findings ?? []).includes('duplicate');
  const nov = duplicada ? 0 : dias === null ? 8 : dias <= 2 ? 15 : dias <= 7 ? 11 : dias <= 30 ? 6 : 2;
  const novidade: CriterioNota = { pontos: nov, max: 15, sinais: [duplicada ? 'duplicata de outra matéria' : dias === null ? 'sem data na fonte' : `${Math.floor(dias)} dia(s) desde a publicação`] };

  // 5. Brasil (10): exterior não zera.
  let host = fonte?.host ?? '';
  try { host = host || new URL(item.url).host; } catch { /* url inválida: sem host */ }
  const pt = (tudo.match(PORTUGUES) ?? []).length >= 3;
  const br = host.endsWith('.br') || pt;
  const pais: PaisNota = br ? 'BR' : host ? 'exterior' : 'indefinido';
  const bra = br ? 10 : MENCAO_BRASIL.test(tudo) ? 7 : 3;
  const brasil: CriterioNota = { pontos: bra, max: 10, sinais: [br ? (host.endsWith('.br') ? 'domínio .br' : 'texto em português') : bra === 7 ? 'exterior com efeito no Brasil' : 'exterior'] };

  // 6. Fonte (5): prioridade da fila; especializada não é requisito.
  const p = fonte?.prioridade;
  const fon = p === undefined ? 2 : p <= 1 ? 5 : p <= 2.5 ? 4 : p <= 3 ? 3 : 1;
  const fonteC: CriterioNota = { pontos: fon, max: 5, sinais: [p === undefined ? 'fonte fora do cadastro' : `prioridade ${p}`] };

  const nota = Math.max(0, Math.min(100, fid + edPts + imp + nov + bra + fon));
  const faixa = faixaDe(nota);
  const provisoria = item.acesso === 'via-provedor' || (item.text ?? '').trim().length < 300;
  const antiga = dias !== null && dias > 7;
  const proposta: PropostaNota = faixa === 'alta' ? (provisoria || antiga || duplicada ? 'revisao' : 'reentrada') : faixa === 'relevante' ? 'revisao' : faixa === 'monitoramento' ? 'monitorar' : 'descartar';
  const oportunidade = achados(OPORTUNIDADE, tudo)[0] ?? 'noticia';
  const segmento = achados(SEGMENTO, tudo)[0] ?? (fid >= 20 ? 'fidelidade' : 'geral');
  const tags = [...new Set([...fidTudo, ...ind, ...top.termos])].slice(0, 10);
  const criterios = { fidelidade, editorias, impacto, novidade, brasil, fonte: fonteC };
  const justificativa = (Object.entries(criterios) as Array<[string, CriterioNota]>)
    .map(([k, c]) => `${k} ${c.pontos}/${c.max}${c.sinais.length ? ` (${c.sinais.slice(0, 4).join('; ')})` : ''}`)
    .join(' · ') + `${provisoria ? ' · provisória: só título e trecho' : ''}${antiga ? ' · antiga: mais de 7 dias' : ''}`;
  return { versao: NOTA_VERSAO, nota, faixa, proposta, provisoria, antiga, editoria, secundarias, tags, empresas, pais, segmento, oportunidade, criterios, justificativa };
}

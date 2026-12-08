import type { Evidence } from '../types';

/**
 * DP-117 (proprietário, 06/12/2026). Dois filtros determinísticos (sem modelo), por vocabulário das 10 editorias do portal:
 *  - `isPortalTopic`: o assunto cabe em ALGUMA das 10 editorias. Vale para TODA fonte secundária antes de gastar com busca de âncora ou
 *    modelo (política, bolsa e economia geral não entram). Fonte primária não passa por aqui.
 *  - `isLoyaltyTopic`: fidelidade e finanças ligadas à fidelidade (programas, pontos e milhas, cartões com benefício, cashback). É o escopo
 *    das fontes de imprensa autorizadas a ancorar com `escopo: 'fidelidade'` (InfoMoney, Seu Dinheiro).
 * Regra dos dois: um termo no TÍTULO, ou pelo menos dois termos DIFERENTES no início do texto. Na dúvida, fica de fora.
 * A triagem por modelo continua decidindo a relevância de quem passa; aqui só sai o que claramente não é do portal.
 */
type Termos = ReadonlyArray<readonly [string, RegExp]>;

/** Fidelidade e finanças ligadas à fidelidade (editorias programas, pontos, bancos [cartões com benefício] e varejo [cashback]). */
const FIDELIDADE: Termos = [
  ['milhas', /\bmilhas?\b/],
  ['pontos', /\bpontos\b(?!\s+(?:percentuais|base|de\s+(?:venda|atendimento|ônibus|onibus|ataque|vista|partida)))/],
  ['fidelidade', /\bfideli(?:dade|za(?:ção|cao|r))\b/],
  ['cashback', /\bcash\s?back\b/],
  ['recompensas', /\brecompensas?\b/],
  ['programa', /\bprogramas? de (?:pontos|milhas|fidelidade|relacionamento|vantagens|recompensas|benef[ií]cios|cashback)\b/],
  ['cartao de credito', /\bcart(?:ão|ao|ões|oes) de cr[ée]dito\b/],
  ['cartao premium', /\bcart(?:ão|ao|ões|oes) (?:black|platinum|infinite|signature|gold)\b/],
  ['anuidade', /\banuidade\b/],
  ['sala vip', /\bsalas? vip\b/],
  ['transferencia bonificada', /\btransfer[êe]ncia bonificada\b/],
  ['resgate', /\bresgates? (?:de|com) (?:pontos|milhas|passagens)\b/],
  ['marcas', /\b(?:livelo|smiles|latam pass|tudoazul|azul fidelidade|esfera|dotz|km de vantagens|premmia|iupp|m[ée]liuz|átomos|clube smiles|multiplus|abemf|ame digital|stix|mooba)\b/],
];

/** Demais editorias: mercado (do setor), travel, LoyaltyTech, CRM & CX, global, regulação & dados, bancos e varejo em geral. */
const OUTRAS: Termos = [
  ['aereas', /\b(?:companhias? a[ée]reas?|a[ée]reas? (?:latam|gol|azul)|voos?|passagens? a[ée]reas?|aeroportos?|tarifas? a[ée]reas?)\b/],
  ['hotelaria', /\b(?:hot[ée]is|hotel(?:aria)?|hospedagens?|resorts?|cruzeiros?|turismo|ag[êe]ncias? de viage(?:m|ns)|operadoras? de turismo|viage(?:m|ns))\b/],
  ['crm', /\b(?:crm|cx|nps|experi[êe]ncia do cliente|jornada do cliente|atendimento ao cliente|sac|reten[çc][ãa]o de clientes|churn|relacionamento com (?:o )?cliente)\b/],
  ['loyaltytech', /\b(?:loyaltytech|martech|plataformas? de (?:fidelidade|engajamento|cashback|crm)|personaliza[çc][ãa]o|dados (?:de|dos) clientes)\b/],
  ['regulacao', /\b(?:lgpd|anpd|prote[çc][ãa]o de dados|procon|senacon|defesa do consumidor|anac|direitos? do (?:consumidor|passageiro))\b/],
  ['pagamentos', /\b(?:meios? de pagamento|pix|carteiras? digita(?:l|is)|bandeiras? (?:de cart[ãa]o|visa|mastercard|elo)|visa|mastercard|american express|amex|elo)\b/],
  ['varejo', /\b(?:varejo|varejistas?|e-commerce|marketplaces?|supermercados?|atacarejo|cupons?|clubes? de assinatura)\b/],
  // DP-124: finanças, marketing e tecnologia também alimentam as editorias (bancos, crm, tech, mercado)
  ['bancos', /\b(?:bancos? digita(?:l|is)|fintechs?|open finance|neobancos?|emissores? de cart[õo]es|cart(?:ão|ao|ões|oes)(?: de d[ée]bito| pr[ée]-pago| corporativo)?|maquininhas?|adquir[êe]ncia|credenciadoras?)\b/],
  ['marketing', /\b(?:marketing de relacionamento|marketing|engajamento|campanhas? promociona(?:l|is)|promo[çc][õo]es|branding|comportamento do consumidor|consumidores?|clientes? fi[ée]is)\b/],
  ['tecnologia', /\b(?:intelig[êe]ncia artificial|ia generativa|machine learning|plataformas? digita(?:l|is)|superapps?|aplicativos?|apps?)\b/],
  ['mercado', /\b(?:aquisi[çc][ãa]o|fus[ãa]o|parcerias?|joint venture|ipo|resultados? trimestra(?:l|is)|balan[çc]o|faturamento|executivos?|nomea(?:do|da|[çc][ãa]o)|ceo)\b/],
  ['global', /\b(?:frequent flyer|loyalty|rewards?(?: program)?|award (?:seat|ticket|chart|space)|miles|elite status|airline lounge|lounge|aadvantage|mileageplus|skymiles|flying blue|avios|lifemiles|connectmiles|tap miles|marriott bonvoy|hilton honors|world of hyatt|ihg one rewards|accor (?:live limitless|all)|airlines?|hotels?)\b/],
];

const norm = (s: string): string => s.toLowerCase().normalize('NFC');
const achados = (termos: Termos, text: string): string[] => { const t = norm(text); return termos.filter(([, re]) => re.test(t)).map(([n]) => n); };
const decide = (termos: Termos, e: Pick<Evidence, 'title' | 'text'>): boolean =>
  achados(termos, e.title ?? '').length > 0 || achados(termos, (e.text ?? '').slice(0, 4000)).length >= 2;

/** Termos de fidelidade achados (nomes, sem repetir). */
export function loyaltyTerms(text: string): string[] { return achados(FIDELIDADE, text); }
/** Termos de qualquer editoria do portal achados (nomes, sem repetir). */
export function portalTerms(text: string): string[] { return achados([...FIDELIDADE, ...OUTRAS], text); }

/** Fidelidade ou finanças ligadas à fidelidade (escopo das fontes de imprensa autorizadas a ancorar). */
export function isLoyaltyTopic(e: Pick<Evidence, 'title' | 'text'>): boolean { return decide(FIDELIDADE, e); }
/** Cabe em alguma das 10 editorias do portal (filtro de toda fonte secundária). */
export function isPortalTopic(e: Pick<Evidence, 'title' | 'text'>): boolean { return decide([...FIDELIDADE, ...OUTRAS], e); }

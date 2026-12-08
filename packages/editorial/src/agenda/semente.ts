// Semente da agenda (07/12/2026). Dois blocos, ambos só com fatos (nome, período, local e links) e a fonte como proveniência:
//  1. CURADORIA: eventos de fidelização, pagamentos e varejo (Brasil e os internacionais de referência), com data conferida na página
//     citada em `fonteUrl` (de preferência a do organizador). Evento sem data confirmada fica de fora até ter data.
//  2. PANROTAS: retrato da agenda de turismo da Panrotas lido em 07/12/2026 (página aberta pelo proprietário no navegador). Serve
//     para o portal não esperar a varredura do coletor; o coletor depois confere cada evento na página dele e corrige o que mudou.
import { parsePeriodoPt } from './datas';
import { foraDoEscopo, normalizaLocal, PANROTAS_HOST, type EventoColetado } from './panrotas';

export const SEMENTE_VERIFICADA_EM = '2026-12-07';

type Curado = Omit<EventoColetado, 'chave'> & { slug: string };

const PD = 'https://paymentsdive.com/news/payments-conferences-for-2027/832239';

export const CURADORIA: readonly Curado[] = [
  { slug: 'nrf-2027', titulo: "NRF 2027: Retail's Big Show", inicio: '2027-01-10', fim: '2027-01-12', local: 'Nova York, Estados Unidos', url: null, fonteUrl: 'https://centraldovarejo.com.br/calendario-de-eventos/', editorias: ['varejo', 'global'] },
  { slug: 'payments-magnified-2027', titulo: 'Payments MAGnified 27 (Merchant Advisory Group)', inicio: '2027-02-22', fim: '2027-02-25', local: 'Dallas, Estados Unidos', url: 'https://www.merchantadvisorygroup.org/mag-calendar/2027/02/22/default-calendar/payments-magnified-2027', fonteUrl: PD, editorias: ['bancos', 'varejo', 'global'] },
  { slug: 'fintech-meetup-2027', titulo: 'Fintech Meetup 2027', inicio: '2027-02-22', fim: '2027-02-24', local: 'Las Vegas, Estados Unidos', url: 'https://fintechmeetup.com/', fonteUrl: PD, editorias: ['bancos', 'tech', 'global'] },
  { slug: 'mrc-vegas-2027', titulo: 'MRC Vegas 2027 (Merchant Risk Council)', inicio: '2027-03-15', fim: '2027-03-18', local: 'Las Vegas, Estados Unidos', url: 'https://merchantriskcouncil.org/events/2027/mrc-vegas-2027', fonteUrl: PD, editorias: ['bancos', 'tech', 'global'] },
  { slug: 'fintech-americas-miami-2027', titulo: 'Fintech Americas Miami 2027', inicio: '2027-03-16', fim: '2027-03-18', local: 'Miami Beach, Estados Unidos', url: 'https://www.fintechamericas.co/en/attend', fonteUrl: PD, editorias: ['bancos', 'tech', 'global'] },
  { slug: 'loyalty-unconference-2027', titulo: 'Loyalty UNconference 2027', inicio: '2027-04-07', fim: '2027-04-08', local: 'Phoenix, Estados Unidos', url: 'https://www.thanx.com/loyalty-unconference-2027', fonteUrl: 'https://www.thanx.com/loyalty-unconference-2027', editorias: ['programas', 'crm', 'global'] },
  { slug: 'nacha-smarter-faster-payments-2027', titulo: 'Smarter Faster Payments 2027 (Nacha)', inicio: '2027-04-11', fim: '2027-04-14', local: 'National Harbor, Estados Unidos', url: 'https://www.nacha.org/events/smarter-faster-payments-2027-call-presentations', fonteUrl: PD, editorias: ['bancos', 'global'] },
  { slug: 'loyalty-summit-usa-2027', titulo: 'Loyalty Summit USA 2027 (FT Events)', inicio: '2027-04-13', fim: '2027-04-14', local: 'Chicago, Estados Unidos', url: 'https://ft.events/loyalty-summit/', fonteUrl: 'https://www.luminik.io/events/loyalty-summit-chicago-8e42755c6a1a/', editorias: ['programas', 'global'] },
  { slug: 'eta-transact-2027', titulo: 'Transact 2027 (Electronic Transactions Association)', inicio: '2027-04-19', fim: '2027-04-21', local: 'Las Vegas, Estados Unidos', url: 'https://etatransact.com/', fonteUrl: PD, editorias: ['bancos', 'tech', 'global'] },
  { slug: 'expomilhas-2027', titulo: 'ExpoMilhas 2027', inicio: '2027-05-22', fim: '2027-05-22', local: 'Pro Magno Centro de Eventos, São Paulo, SP', url: 'https://expomilhas.com/', fonteUrl: 'https://passageirodeprimeira.com/ultimos-dias-garanta-seu-ingresso-para-a-expomilhas-2027-por-apenas-r-157/', editorias: ['pontos', 'programas', 'travel'] },
  { slug: 'money2020-europe-2027', titulo: 'Money20/20 Europe 2027', inicio: '2027-06-08', fim: '2027-06-10', local: 'RAI, Amsterdã, Holanda', url: 'https://europe.money2020.com/', fonteUrl: 'https://europe.money2020.com/attend', editorias: ['bancos', 'tech', 'global'] },
  { slug: 'febraban-tech-2027', titulo: 'Febraban Tech 2027', inicio: '2027-08-24', fim: '2027-08-26', local: 'Distrito Anhembi, São Paulo, SP', url: 'https://febrabantech.febraban.org.br/', fonteUrl: 'https://www.letsmoney.com.br/noticias/febraban-tech-2027-lancamento-estandes-reservados/', editorias: ['bancos', 'tech'] },
  { slug: 'mag-payments-conference-2027', titulo: 'MAG Payments Conference 2027', inicio: '2027-09-19', fim: '2027-09-22', local: 'Orlando, Estados Unidos', url: 'https://www.merchantadvisorygroup.org/mag-calendar/2027/09/19/default-calendar/mag-payments-conference-2027', fonteUrl: PD, editorias: ['bancos', 'varejo', 'global'] },
  { slug: 'money2020-usa-2027', titulo: 'Money20/20 USA 2027', inicio: '2027-10-19', fim: '2027-10-21', local: 'Las Vegas, Estados Unidos', url: 'https://us.money2020.com/', fonteUrl: PD, editorias: ['bancos', 'tech', 'global'] },
];

// [id, caminho (AAAA/M/slug), título, data como a Panrotas escreve, local]
type LinhaPanrotas = readonly [number, string, string, string, string];
const PANROTAS_07_12: readonly LinhaPanrotas[] = [
  [2196, '2027/1/vakantiebeurs', 'Vakantiebeurs', '7 a 10 de janeiro de 2027', 'Utrecht - Holanda'],
  [2197, '2027/1/fitur-2027', 'Fitur 2027', '20 a 24 de janeiro de 2027', 'Madri - Espanha'],
  [2199, '2027/1/florida-huddle', 'Florida Huddle', '24 a 27 de janeiro de 2027', 'Kissimmee - Estados Unidos'],
  [2198, '2027/1/destination-show', 'Destination Show', '28 a 31 de janeiro de 2027', 'Londres - Inglaterra'],
  [2200, '2027/2/bit-milao', 'BIT Milão', '9 a 11 de fevereiro de 2027', 'Milão - Itália'],
  [2201, '2027/2/aime-expo', 'AIME Expo', '15 a 17 de fevereiro de 2027', 'Melbourne - Austrália'],
  [2249, '2027/2/lacte-2027', 'Lacte 2027', '22 a 23 de fevereiro de 2027', 'São Paulo - SP - Brasil'],
  [2225, '2027/2/vitrina-turistica-anato', 'Vitrina Turística ANATO', '24 a 26 de fevereiro de 2027', 'Bogotá - Colômbia'],
  [2202, '2027/3/btl-2027', 'BTL 2027', '3 a 7 de março de 2027', 'Lisboa - Portugal'],
  [2205, '2027/3/expotel-2027', 'Expotel 2027', '9 a 10 de março de 2027', 'São Paulo - SP - Brasil'],
  [2261, '2027/3/tianguis-turistico', 'Tianguis Turístico', '9 a 12 de março de 2027', 'Puebla - México'],
  [2285, '2027/3/estour-salao-capixaba-de-turismo', 'Estour: Salão Capixaba de Turismo', '13 a 16 de março de 2027', 'Vitória - ES - Brasil'],
  [2203, '2027/3/itb-berlin', 'ITB Berlin', '16 a 18 de março de 2027', 'Berlim - Alemanha'],
  [2189, '2027/3/forum-panrotas-2027', 'Fórum Panrotas 2027', '30 a 31 de março de 2027', 'São Paulo - SP - Brasil'],
  [2260, '2027/4/feira-ugart', 'Feira Ugart', '1 a 2 de abril de 2027', 'Porto Alegre - RS - Brasil'],
  [2207, '2027/4/iltm-africa', 'ILTM Africa', '4 a 6 de abril de 2027', 'Cidade do Cabo - África do Sul'],
  [2213, '2027/4/49a-abav-travelsp-2027', '49ª ABAV TravelSP 2027', '7 a 8 de abril de 2027', 'São Paulo - SP - Brasil'],
  [2208, '2027/4/wtm-africa', 'WTM Africa', '7 a 9 de abril de 2027', 'Cidade do Cabo - África do Sul'],
  [2212, '2027/4/wtm-latin-america', 'WTM Latin America', '13 a 15 de abril de 2027', 'São Paulo - SP - Brasil'],
  [2276, '2027/4/panrotas-next-2027-sao-luis', 'Panrotas Next 2027: São Luís', '27 de abril de 2027', 'São Luís - MA - Brasil'],
  [2263, '2027/4/rendez-vous-canada', 'Rendez-vous Canada', '28 de abril a 1 de maio de 2027', 'Calgary - Canadá'],
  [2230, '2027/5/ipw-international', 'IPW International', '2 a 6 de maio de 2027', 'Nova Orleans - Estados Unidos'],
  [2270, '2027/5/arabian-travel-market', 'Arabian Travel Market', '3 a 6 de maio de 2027', 'Dubai - Emirados Árabes'],
  [2216, '2027/5/iltm-latin-america-2027', 'ILTM Latin America 2027', '3 a 6 de maio de 2027', 'São Paulo - SP - Brasil'],
  [2229, '2027/5/gramado-summit-2027', 'Gramado Summit 2027', '5 a 7 de maio de 2027', 'Gramado - RS - Brasil'],
  [2286, '2027/5/expo-turismo-parana', 'Expo Turismo Paraná', '6 a 7 de maio de 2027', 'Curitiba - PR - Brasil'],
  [2277, '2027/5/panrotas-next-2027-porto-alegre', 'Panrotas Next 2027: Porto Alegre', '11 de maio de 2027', 'Porto Alegre - RS - Brasil'],
  [2238, '2027/5/trenz', 'TRENZ', '11 a 13 de maio de 2027', 'Christchurch - Nova Zelândia'],
  [2262, '2027/5/bnt-mercosul', 'BNT Mercosul', '20 a 22 de maio de 2027', 'Balneário Camboriú - SC - Brasil'],
  [2274, '2027/5/pan-open-2027', 'Pan Open 2027', '22 de maio de 2027', 'São Paulo - SP - Brasil'],
  [2232, '2027/5/itb-china', 'ITB China', '25 a 27 de maio de 2027', 'Xangai - China'],
  [2278, '2027/6/panrotas-next-2027-chapeco', 'Panrotas Next 2027: Chapecó', '1 de junho de 2027', 'Chapecó - SC - Brasil'],
  [2239, '2027/6/festival-das-cataratas', 'Festival das Cataratas', '2 a 4 de junho de 2027', 'Foz do Iguaçu - PR - Brasil'],
  [2234, '2027/6/le-miami', 'L.E. Miami', '7 a 10 de junho de 2027', 'Miami Beach - Estados Unidos'],
  [2279, '2027/6/panrotas-next-2027-goiania', 'Panrotas Next 2027: Goiânia', '15 de junho de 2027', 'Goiânia - GO - Brasil'],
  [2265, '2027/6/expo-turismo-goias-2027', 'Expo Turismo Goiás 2027', '24 a 25 de junho de 2027', 'Goiânia - GO - Brasil'],
  [2240, '2027/6/iltm-asia-pacifico', 'ILTM Asia Pacific', '28 de junho a 1 de julho de 2027', 'Marina Bay Sands - Cingapura'],
  [2266, '2027/8/entur-summit', 'Entur Summit', '1 a 3 de agosto de 2027', 'Bento Gonçalves - RS - Brasil'],
  [2246, '2027/8/gbta-convention-2027', 'GBTA Convention 2027', '2 a 4 de agosto de 2027', 'San Diego - Estados Unidos'],
  [2268, '2027/8/virtuoso-travel-week', 'Virtuoso Travel Week', '7 a 13 de agosto de 2027', 'Las Vegas - Estados Unidos'],
  [2269, '2027/8/travel-next-minas-2027', 'Travel Next Minas 2027', '10 a 11 de agosto de 2027', 'Belo Horizonte - MG - Brasil'],
  [2280, '2027/8/panrotas-next-2027-belem', 'Panrotas Next 2027: Belém', '17 de agosto de 2027', 'Belém - PA - Brasil'],
  [2272, '2027/8/29a-avirrp', '29ª AVIRRP', '26 a 27 de agosto de 2027', 'Ribeirão Preto - SP - Brasil'],
  [2252, '2027/8/travel-tech-hub-day-2027', 'Travel Tech Hub Day 2027', '30 de agosto de 2027', 'São Paulo - SP - Brasil'],
  [2281, '2027/9/panrotas-next-2027-sorocaba', 'Panrotas Next 2027: Sorocaba', '14 de setembro de 2027', 'Sorocaba - SP - Brasil'],
  [2251, '2027/9/abav-expo-2027', 'ABAV Expo 2027', '22 a 24 de setembro de 2027', 'Rio de Janeiro - RJ - Brasil'],
  [2258, '2027/10/china-outbound-travel-tourism-market', 'China Outbound Travel & Tourism Market', '13 a 15 de outubro de 2027', 'Pequim - China'],
  [2282, '2027/10/panrotas-next-2027-natal', 'Panrotas Next 2027: Natal', '19 de outubro de 2027', 'Natal - RN - Brasil'],
  [2273, '2027/10/btm-2027', 'BTM 2027', '21 a 22 de outubro de 2027', 'Fortaleza - CE - Brasil'],
  [2284, '2027/11/festuris', 'Festuris', '11 a 14 de novembro de 2027', 'Gramado - RS - Brasil'],
  // fora do escopo (filtrados abaixo, ficam aqui para a regra ter teste com dado real)
  [2204, '2027/3/pesca-trade-show-2027', 'Pesca Trade Show 2027', '18 a 20 de março de 2027', 'São Paulo - SP - Brasil'],
  [2233, '2027/5/fispal-food-service', 'Fispal Food Service', '18 a 21 de maio de 2027', 'São Paulo - SP - Brasil'],
];

/** Maior id da Panrotas visto na semente: a varredura de ids novos começa depois dele. */
export const PANROTAS_MAIOR_ID_SEMENTE = Math.max(...PANROTAS_07_12.map((l) => l[0]));

export function sementePanrotas(): EventoColetado[] {
  const out: EventoColetado[] = [];
  for (const [id, caminho, titulo, data, local] of PANROTAS_07_12) {
    const p = parsePeriodoPt(data);
    if (!p) throw new Error(`semente Panrotas: data ilegível no id ${id}`);
    if (foraDoEscopo(titulo)) continue;
    out.push({ chave: `panrotas:${id}`, titulo, ...p, local: normalizaLocal(local), url: null, fonteUrl: `https://${PANROTAS_HOST}/agenda-eventos/${caminho}_${id}.html`, editorias: ['travel'] });
  }
  return out;
}

export function sementeCuradoria(): EventoColetado[] {
  return CURADORIA.map(({ slug, ...e }) => ({ chave: `curadoria:${slug}`, ...e }));
}

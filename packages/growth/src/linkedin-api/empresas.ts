import type { CompanyPage } from './mentions';

// Páginas de empresa no LinkedIn que os posts da Loyalty News podem marcar. Id e nome conferidos na própria API do LinkedIn
// (`organizations?q=vanityName`, pela ferramenta de menção do Postiz) a partir do endereço oficial da página
// (linkedin.com/company/<endereço>), que foi conferido na busca (nome, descrição, seguidores). O `name` é o nome EXATO da página:
// o LinkedIn só liga a menção quando bate. Nunca chutar um id: id errado marca outra empresa. Veículos de imprensa NUNCA entram
// (DP-128: o post não cita o veículo-fonte). Nome igual NÃO prova que é a empresa: em 22/12/2026 nove páginas homônimas estavam aqui
// (a ANAC era uma associação espanhola; a GPA, uma empresa de Roma). Antes de incluir, abrir a página e olhar setor, cidade e seguidores. `exato` = diferencia maiúsculas (nome que também é palavra comum).

export const EMPRESAS: CompanyPage[] = [
  // linkedin.com/company/latam_airlines (≈3,5 mi seguidores), conferido 16/12/2026
  { name: 'LATAM Airlines', orgId: '10116844', aliases: ['Latam', 'LATAM Airlines Brasil', 'Latam Airlines'], naoAntesDe: ['Pass'] },
  // linkedin.com/company/smiles, conferido 16/12/2026
  { name: 'Smiles', orgId: '3477383', aliases: ['Smiles'] },
  // linkedin.com/company/gol (≈2,2 mi seguidores), conferido 17/12/2026
  { name: 'GOL Linhas Aéreas', orgId: '52022', aliases: ['GOL', 'Gol', 'Gol Linhas Aéreas'], exato: true },
  // linkedin.com/company/azulinhasaereas, conferido 17/12/2026. "Azul Fidelidade"/"Azul Viagens" são produtos: não marca.
  { name: 'Azul Linhas Aéreas Brasileiras', orgId: '391974', aliases: ['Azul', 'Azul Linhas Aéreas'], naoAntesDe: ['Fidelidade', 'Viagens', 'Cargo'], exato: true },
  // linkedin.com/company/livelo-brasil, conferido 17/12/2026
  { name: 'Livelo Brasil', orgId: '9195579', aliases: ['Livelo'] },
  // linkedin.com/company/esferacomvc (programa de pontos do Santander), conferido 17/12/2026
  { name: 'Esfera', orgId: '12607259', aliases: ['Esfera'], exato: true },
  // linkedin.com/company/dotz, conferido 17/12/2026
  { name: 'Dotz', orgId: '81599', aliases: ['Dotz'] },
  // linkedin.com/company/meliuz, conferido 17/12/2026
  { name: 'Méliuz', orgId: '2381381', aliases: ['Meliuz', 'Méliuz'] },
  // linkedin.com/showcase/kmdevantagens (programa da Ipiranga), conferido 17/12/2026
  { name: 'Km de Vantagens', orgId: '66966608', aliases: ['Km de Vantagens', 'KMV'], exato: true },
  // linkedin.com/company/petroleo-ipiranga, conferido 17/12/2026
  { name: 'Ipiranga', orgId: '13998', aliases: ['Ipiranga'], exato: true },
  // linkedin.com/company/grupo-santander-brasil, conferido 17/12/2026
  { name: 'Santander Brasil', orgId: '434631', aliases: ['Santander'], exato: true },
  // linkedin.com/company/nubank (endereço do próprio site do Nubank), conferido 17/12/2026
  { name: 'Nubank', orgId: '3767529', aliases: ['Nubank'] },
  // linkedin.com/company/picpay (endereço do próprio site do PicPay), conferido 17/12/2026
  { name: 'PicPay', orgId: '2716944', aliases: ['PicPay'] },
  // linkedin.com/company/accor (endereço do próprio site da Accor), conferido 17/12/2026
  { name: 'Accor', orgId: '3055', aliases: ['Accor'] },
  // 17/12/2026: ampliação (pedido do dono: marcar toda empresa citada). Mesmo método de conferência: endereço oficial da página
  // consultado pela ferramenta de menção do Postiz; só entram páginas cujo nome devolvido é a própria empresa. Inclui as empresas
  // onde trabalham os executivos do Intelligence (packages/intelligence/data/executivos-fidelidade.v1.json).
  // Aéreas estrangeiras e da região
  { name: 'Air France', orgId: '4242', aliases: ['Air France'] },
  { name: 'KLM Royal Dutch Airlines', orgId: '2441', aliases: ['KLM'], exato: true },
  { name: 'TAP Air Portugal', orgId: '166253', aliases: ['TAP'], exato: true },
  { name: 'American Airlines', orgId: '2640', aliases: ['American Airlines'] },
  { name: 'United Airlines', orgId: '2380', aliases: ['United Airlines', 'United'], naoAntesDe: ['States', 'Kingdom', 'Nations'], exato: true },
  { name: 'Delta Air Lines', orgId: '2272', aliases: ['Delta Air Lines', 'Delta Airlines', 'Delta'], exato: true },
  { name: 'Emirates', orgId: '5042', aliases: ['Emirates'], exato: true },
  { name: 'Qatar Airways', orgId: '10834', aliases: ['Qatar Airways'] },
  { name: 'Iberia', orgId: '11266', aliases: ['Iberia'], exato: true },
  { name: 'Copa Airlines', orgId: '22695', aliases: ['Copa Airlines'] },
  { name: 'avianca', orgId: '22473', aliases: ['Avianca'] },
  { name: 'Aerolíneas Argentinas', orgId: '20328', aliases: ['Aerolineas Argentinas', 'Aerolíneas Argentinas'] },
  { name: 'Lufthansa', orgId: '4231', aliases: ['Lufthansa'] },
  { name: 'British Airways', orgId: '2962', aliases: ['British Airways'] },
  { name: 'Turkish Airlines', orgId: '12458', aliases: ['Turkish Airlines'] },
  { name: 'Ethiopian Airlines', orgId: '48846', aliases: ['Ethiopian Airlines'] },
  { name: 'Swiss International Air Lines', orgId: '166213', aliases: ['Swiss International Air Lines'] },
  { name: 'Air Europa', orgId: '45858', aliases: ['Air Europa'] },
  { name: 'JetSMART Airlines', orgId: '13258134', aliases: ['JetSMART', 'JetSmart'], exato: true },
  { name: 'ITA Airways', orgId: '76265050', aliases: ['ITA Airways'] },
  { name: 'Aeromexico', orgId: '18870', aliases: ['Aeromexico', 'Aeroméxico'] },
  { name: 'Air Canada', orgId: '4737', aliases: ['Air Canada'] },
  { name: 'Singapore Airlines', orgId: '1887052', aliases: ['Singapore Airlines'] },
  { name: 'SKY Airline', orgId: '2295594', aliases: ['SKY Airline', 'Sky Airline'] },
  { name: 'JetBlue', orgId: '164535', aliases: ['JetBlue'] },
  { name: 'Abra Group', orgId: '92893769', aliases: ['Abra Group', 'Grupo Abra'] },
  { name: 'Lifemiles', orgId: '24992210', aliases: ['LifeMiles', 'Lifemiles'] },
  // Bancos, cartões e pagamentos
  { name: 'Itaú Unibanco', orgId: '333329', aliases: ['Itaú Unibanco', 'Itaú', 'Itau'], exato: true },
  { name: 'Bradesco', orgId: '162778', aliases: ['Bradesco'] },
  { name: 'Banco do Brasil', orgId: '162626', aliases: ['Banco do Brasil'] },
  { name: 'CAIXA', orgId: '162858', aliases: ['Caixa Econômica Federal', 'Caixa'], exato: true },
  { name: 'C6 Bank', orgId: '10185987', aliases: ['C6 Bank', 'C6'], exato: true },
  { name: 'Inter', orgId: '2331841', aliases: ['Banco Inter', 'Inter&Co', 'Inter'], exato: true },
  { name: 'BTG Pactual', orgId: '654090', aliases: ['BTG Pactual', 'BTG'], exato: true },
  { name: 'XP Inc.', orgId: '11794476', aliases: ['XP Inc', 'XP Investimentos', 'XP'], exato: true },
  { name: 'Sicredi', orgId: '57048', aliases: ['Sicredi'] },
  { name: 'Sicoob', orgId: '1211321', aliases: ['Sicoob'] },
  { name: 'banco BV', orgId: '13758', aliases: ['Banco BV'] },
  { name: 'Banco PAN', orgId: '32318', aliases: ['Banco Pan'] },
  { name: 'Banco Daycoval', orgId: '6780800', aliases: ['Daycoval'] },
  { name: 'Mercado Pago', orgId: '10664354', aliases: ['Mercado Pago'] },
  { name: 'PagBank', orgId: '1425692', aliases: ['PagBank', 'PagSeguro'] },
  { name: 'Stone', orgId: '5231945', aliases: ['Stone'], exato: true },
  { name: 'Cielo', orgId: '692697', aliases: ['Cielo'], exato: true },
  // Getnet fica de fora: no LinkedIn só há páginas sem dono (22/12/2026), nenhuma oficial.
  { name: 'Visa', orgId: '2190', aliases: ['Visa'], exato: true },
  { name: 'Mastercard', orgId: '3015', aliases: ['Mastercard', 'MasterCard'] },
  { name: 'American Express', orgId: '1277', aliases: ['American Express', 'Amex'] },
  { name: 'Diners Club International', orgId: '343311', aliases: ['Diners Club', 'Diners'] },
  { name: 'Elo', orgId: '10299641', aliases: ['Elo'], exato: true },
  { name: 'Alelo Brasil', orgId: '2401233', aliases: ['Alelo'] },
  { name: 'Pluxee', orgId: '86862175', aliases: ['Pluxee'] },
  { name: 'Edenred', orgId: '3057', aliases: ['Edenred'] },
  { name: 'Ame Digital', orgId: '16161956', aliases: ['Ame Digital'] },
  // Varejo, consumo, viagens e fidelidade
  { name: 'Mercado Libre', orgId: '14226', aliases: ['Mercado Livre', 'Mercado Libre'] },
  { name: 'Amazon', orgId: '1586', aliases: ['Amazon'], exato: true },
  { name: 'Magalu', orgId: '35128', aliases: ['Magalu', 'Magazine Luiza'] },
  { name: 'americanas s.a.', orgId: '2553734', aliases: ['Americanas'], exato: true },
  { name: 'iFood', orgId: '247645', aliases: ['iFood', 'Ifood'] },
  { name: 'Grupo Carrefour Brasil', orgId: '9318886', aliases: ['Carrefour'] },
  { name: 'GPA', orgId: '164068', aliases: ['GPA', 'Grupo Pão de Açúcar'], exato: true },
  { name: 'Casas Bahia', orgId: '67525', aliases: ['Casas Bahia'] },
  { name: 'Natura', orgId: '6309', aliases: ['Natura'], exato: true },
  { name: 'Grupo Boticário', orgId: '1035270', aliases: ['Grupo Boticário', 'O Boticário', 'Boticário'] },
  { name: 'Lojas Renner S.A.', orgId: '52662', aliases: ['Lojas Renner', 'Renner'], exato: true },
  { name: 'Riachuelo', orgId: '37793', aliases: ['Riachuelo'], exato: true },
  { name: 'Petz', orgId: '991139', aliases: ['Petz'], exato: true },
  { name: 'Ambev', orgId: '162402', aliases: ['Ambev'] },
  { name: 'Marriott International', orgId: '2311', aliases: ['Marriott'] },
  { name: 'Hilton', orgId: '2449', aliases: ['Hilton'], exato: true },
  { name: 'Hyatt', orgId: '220336', aliases: ['Hyatt'] },
  { name: 'Booking.com', orgId: '11348', aliases: ['Booking.com', 'Booking'], exato: true },
  { name: 'Airbnb', orgId: '309694', aliases: ['Airbnb'] },
  { name: 'Expedia', orgId: '109067447', aliases: ['Expedia'] },
  { name: 'Decolar', orgId: '135071', aliases: ['Decolar'], exato: true },
  { name: '123milhas', orgId: '15260045', aliases: ['123milhas', '123 Milhas'] },
  { name: 'Maxmilhas', orgId: '3478625', aliases: ['MaxMilhas', 'Maxmilhas'] },
  { name: 'Hurb', orgId: '2309649', aliases: ['Hurb'] },
  { name: 'Stix', orgId: '37858853', aliases: ['Stix'], exato: true },
  { name: 'Cuponomia', orgId: '2703023', aliases: ['Cuponomia'] },
  { name: 'Proponto', orgId: '66010631', aliases: ['Próponto', 'Proponto'] },
  { name: 'Fidelity Marketing', orgId: '456200', aliases: ['Fidelity Marketing'] },
  { name: 'CSU Digital', orgId: '1109325', aliases: ['CSU Digital'] },
  { name: 'Comarch', orgId: '3529', aliases: ['Comarch'] },
  { name: 'Capillary Technologies', orgId: '478140', aliases: ['Capillary Technologies', 'Capillary'] },
  // Energia, telecom e entidades do setor
  { name: 'Petrobras', orgId: '4120', aliases: ['Petrobras'] },
  { name: 'Vibra', orgId: '79871120', aliases: ['Vibra Energia', 'Vibra'], exato: true },
  { name: 'Raízen', orgId: '2163762', aliases: ['Raízen', 'Raizen'] },
  { name: 'Shell', orgId: '1271', aliases: ['Shell'], naoAntesDe: ['Box'], exato: true },
  { name: 'TIM Brasil', orgId: '372589', aliases: ['TIM'], exato: true },
  { name: 'ABEMF – Associação Brasileira das Empresas do Mercado de Fidelização', orgId: '10823708', aliases: ['ABEMF', 'Abemf'], exato: true },
  { name: 'International Air Transport Association (IATA)', orgId: '164256', aliases: ['IATA', 'Iata'], exato: true },
  { name: 'ABEAR Associação Brasileira das Empresas Aéreas', orgId: '10112180', aliases: ['ABEAR', 'Abear'], exato: true },
  { name: 'ANAC - Agência Nacional de Aviação Civil', orgId: '35689706', aliases: ['ANAC', 'Anac'], exato: true },
  { name: 'Embratur', orgId: '101210', aliases: ['Embratur'] },
  // 17/12/2026 (dono: "crie a base de todas as empresas do setor e de setores constantemente mencionados ... e marque SEMPRE"):
  // empresas mais citadas nas matérias e campanhas publicadas (ranking das páginas do portal), conferidas como acima.
  { name: 'Aravel Group', orgId: '10181422', aliases: ['Aravel Group', 'Aravel', 'Air France-KLM'] },
  { name: 'Shopee', orgId: '6451760', aliases: ['Shopee'] },
  { name: 'Anatel - Agência Nacional de Telecomunicações', orgId: '18155', aliases: ['Anatel', 'ANATEL'], exato: true },
  { name: 'Ministério do Turismo', orgId: '448707', aliases: ['Ministério do Turismo', 'MTur'] },
  { name: 'Kuoni Tumlare', orgId: '18396335', aliases: ['Kuoni Tumlare'] },
  { name: 'Salesforce', orgId: '3185', aliases: ['Salesforce'] },
  { name: 'Google', orgId: '1441', aliases: ['Google'], exato: true },
  { name: 'YouTube', orgId: '16140', aliases: ['YouTube'] },
  { name: 'Sebrae', orgId: '17017', aliases: ['Sebrae', 'SEBRAE'], exato: true },
  { name: 'SIXT', orgId: '17120', aliases: ['Sixt', 'SIXT'], exato: true },
  { name: 'Wooba', orgId: '1146415', aliases: ['Wooba'] },
  { name: 'Cirium', orgId: '13052046', aliases: ['Cirium'] },
  { name: 'CVC CORP', orgId: '17880', aliases: ['CVC Corp', 'CVC'], exato: true },
  { name: 'BNDES', orgId: '19425', aliases: ['BNDES'], exato: true },
  { name: 'DECEA - Departamento de Controle do Espaço Aéreo', orgId: '579759', aliases: ['Decea', 'DECEA'], exato: true },
  { name: 'Embraer', orgId: '4211', aliases: ['Embraer'] },
  { name: 'Boeing', orgId: '1384', aliases: ['Boeing'], exato: true },
  { name: 'Airbus Aircraft', orgId: '3211', aliases: ['Airbus'], exato: true },
  { name: 'Grupo Luck Receptivo', orgId: '28270223', aliases: ['Luck Receptivo', 'Grupo Luck'] },
  // Programas e produtos sem página própria: a citação fica e a empresa dona entra entre parênteses (`manterTexto`).
  { name: 'Azul Linhas Aéreas Brasileiras', orgId: '391974', aliases: ['Azul Fidelidade', 'TudoAzul', 'Clube Azul', 'Azul Viagens'], exato: true, manterTexto: true },
  { name: 'LATAM Airlines', orgId: '10116844', aliases: ['LATAM Pass', 'Latam Pass', 'Clube Latam Pass', 'Clube LATAM Pass'], manterTexto: true },
  { name: 'Accor', orgId: '3055', aliases: ['ALL Accor', 'ALL - Accor Live Limitless', 'Accor Live Limitless'], manterTexto: true },
  { name: 'Itaú Unibanco', orgId: '333329', aliases: ['Iupp', 'iupp', 'Pontos Itaú'], exato: true, manterTexto: true },
  { name: 'C6 Bank', orgId: '10185987', aliases: ['C6 Átomos'], exato: true, manterTexto: true },
  { name: 'Inter', orgId: '2331841', aliases: ['Inter Loop'], exato: true, manterTexto: true },
  { name: 'American Airlines', orgId: '2640', aliases: ['AAdvantage'], manterTexto: true },
  { name: 'Raízen', orgId: '2163762', aliases: ['Shell Box'], manterTexto: true },
  { name: 'Vibra', orgId: '79871120', aliases: ['Premmia'], manterTexto: true },
  { name: 'Marriott International', orgId: '2311', aliases: ['Marriott Bonvoy', 'Bonvoy'], manterTexto: true },
  { name: 'Hilton', orgId: '2449', aliases: ['Hilton Honors'], manterTexto: true },
  { name: 'Mercado Libre', orgId: '14226', aliases: ['Meli+', 'Meli Dólar', 'Mercado Pontos'], manterTexto: true },
  // 21/12/2026: citadas em matérias e sem marcação até aqui; id e nome conferidos pela ferramenta de menção do Postiz (aena-brasil, fecomercio, tbo-com)
  { name: 'Aena Brasil', orgId: '20369886', aliases: ['Aena Brasil', 'Aena'], exato: true },
  { name: 'FecomercioSP', orgId: '272606', aliases: ['FecomercioSP', 'Fecomercio-SP'], exato: true },
  { name: 'TBO.COM', orgId: '6753933', aliases: ['TBO.COM', 'TBO'], exato: true },
];

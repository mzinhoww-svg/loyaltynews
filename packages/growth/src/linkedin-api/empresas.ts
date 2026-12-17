import type { CompanyPage } from './mentions';

// Páginas de empresa no LinkedIn que os posts da Loyalty News podem marcar. Id e nome conferidos na própria API do LinkedIn
// (`organizations?q=vanityName`, pela ferramenta de menção do Postiz) a partir do endereço oficial da página
// (linkedin.com/company/<endereço>), que foi conferido na busca (nome, descrição, seguidores). O `name` é o nome EXATO da página:
// o LinkedIn só liga a menção quando bate. Nunca chutar um id: id errado marca outra empresa. Veículos de imprensa NUNCA entram
// (DP-128: o post não cita o veículo-fonte). `exato` = diferencia maiúsculas (nome que também é palavra comum).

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
];

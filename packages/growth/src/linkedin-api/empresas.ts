import type { CompanyPage } from './mentions';

// Páginas de empresa no LinkedIn que os posts da Loyalty News podem marcar. `orgId` lido da própria página (entityUrn
// `urn:li:fsd_company:<id>`, que é o mesmo id de `urn:li:organization:<id>`), conferindo o endereço (`universalName`) e o nome.
// Nunca chutar um id: id errado marca outra empresa. Para incluir: abrir linkedin.com/company/<endereço>/, confirmar nome e
// seguidores, copiar o id. Veículos de imprensa NUNCA entram (DP-128: o post não cita o veículo-fonte).

export const EMPRESAS: CompanyPage[] = [
  // conferido 16/12/2026: linkedin.com/company/latam_airlines (≈3,5 mi seguidores)
  { name: 'LATAM Airlines', orgId: '10116844', aliases: ['Latam', 'LATAM Airlines Brasil', 'Latam Airlines'], naoAntesDe: ['Pass'] },
  // conferido 16/12/2026: linkedin.com/company/smiles (≈3,5 mi seguidores)
  { name: 'Smiles', orgId: '3477383', aliases: ['Smiles'] },
];

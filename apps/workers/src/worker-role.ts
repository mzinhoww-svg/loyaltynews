// Papel do processo de workers. Incidente de 08/12/2026: o motor do Intelligence (9 agendadores) e a Fábrica de notícias rodavam no MESMO
// processo; as travas do motor tomaram o banco e a Fábrica parou. Com LN_WORKER_ROLE os dois podem rodar em apps separados na Vertra:
//   completo (padrão, comportamento de antes) | fabrica (notícias, filas, retenções, anúncios, batimento) | motor (Intelligence apenas).
export type WorkerRole = 'completo' | 'fabrica' | 'motor';

export function workerRole(env: Record<string, string | undefined>): WorkerRole {
  const v = (env.LN_WORKER_ROLE ?? '').trim().toLowerCase();
  if (v === '' || v === 'completo') return 'completo';
  if (v === 'fabrica' || v === 'motor') return v;
  throw new Error(`LN_WORKER_ROLE inválido: use completo, fabrica ou motor`);
}

/** Fábrica, filas, retenções, anúncios e batimento. */
export const runsFactory = (r: WorkerRole) => r !== 'motor';
/** Motor do Intelligence e jobs de pessoas/empresas. */
export const runsIntelligence = (r: WorkerRole) => r !== 'fabrica';

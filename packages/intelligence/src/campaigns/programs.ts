// Radar de campanhas: catálogo de programas de fidelidade e a que grupo (companhia aérea) cada um pertence.
// O grupo é o que importa para a leitura competitiva: uma transferência bonificada Livelo → LATAM Pass "favorece" o grupo LATAM;
// uma resposta da Smiles favorece o grupo GOL. Hubs (Livelo, Esfera...) e bancos não são grupo aéreo: são a origem dos pontos.

export type AirlineGroup = 'latam' | 'gol' | 'azul';
export type ProgramRole = 'airline' | 'hub' | 'bank' | 'other';

export interface LoyaltyProgram {
  id: string;
  name: string;
  role: ProgramRole;
  /** Grupo aéreo dono do programa (só para role = airline). */
  group?: AirlineGroup;
  /** Padrões de menção no texto (minúsculo, sem acento). */
  aliases: RegExp[];
}

export const PROGRAMS: readonly LoyaltyProgram[] = [
  { id: 'latampass', name: 'LATAM Pass', role: 'airline', group: 'latam', aliases: [/\blatam ?pass\b/, /\blatam\b/] },
  { id: 'smiles', name: 'Smiles', role: 'airline', group: 'gol', aliases: [/\bsmiles\b/, /\bgol\b/] },
  { id: 'azul', name: 'Azul Fidelidade', role: 'airline', group: 'azul', aliases: [/\bazul fidelidade\b/, /\btudoazul\b/, /\bazul\b/] },
  { id: 'livelo', name: 'Livelo', role: 'hub', aliases: [/\blivelo\b/] },
  { id: 'esfera', name: 'Esfera', role: 'hub', aliases: [/\besfera\b/] },
  { id: 'itau', name: 'Itaú (Pontos Itaú / Iupp)', role: 'bank', aliases: [/\bitau\b/, /\biupp\b/, /\bpontos itau\b/] },
  { id: 'c6', name: 'C6 Átomos', role: 'bank', aliases: [/\bc6 ?(bank)?\b/, /\batomos\b/] },
  { id: 'inter', name: 'Inter Loop', role: 'bank', aliases: [/\binter loop\b/, /\bloop\b/] },
  { id: 'nubank', name: 'Nubank / NuPay', role: 'bank', aliases: [/\bnubank\b/, /\bnupay\b/, /\bnu ?ultravioleta\b/] },
  { id: 'xp', name: 'XP', role: 'bank', aliases: [/\bxp (visa|investimentos|cartao)\b/] },
  { id: 'btg', name: 'BTG Pactual', role: 'bank', aliases: [/\bbtg\b/] },
  { id: 'santander', name: 'Santander', role: 'bank', aliases: [/\bsantander\b/] },
  { id: 'bradesco', name: 'Bradesco', role: 'bank', aliases: [/\bbradesco\b/] },
  { id: 'bb', name: 'Banco do Brasil', role: 'bank', aliases: [/\bbanco do brasil\b/] },
  { id: 'caixa', name: 'UAU (Caixa)', role: 'bank', aliases: [/\buau\b/, /\bcaixa\b/] },
  { id: 'brb', name: 'BRB', role: 'bank', aliases: [/\bbrb\b/] },
  { id: 'pagbank', name: 'PagBank', role: 'bank', aliases: [/\bpagbank\b/, /\bpagseguro\b/] },
  { id: 'sicredi', name: 'Sicredi', role: 'bank', aliases: [/\bsicredi\b/] },
  { id: 'sicoob', name: 'Sicoob', role: 'bank', aliases: [/\bsicoob\b/] },
  { id: 'all', name: 'ALL Accor', role: 'other', aliases: [/\ball accor\b/, /\baccor\b/] },
];

export const AIRLINE_GROUPS: readonly AirlineGroup[] = ['latam', 'gol', 'azul'];

export const GROUP_LABEL: Record<AirlineGroup, string> = { latam: 'LATAM', gol: 'GOL / Smiles', azul: 'Azul' };

export const programById = (id: string): LoyaltyProgram | undefined => PROGRAMS.find((p) => p.id === id);

/** Minúsculo e sem acento, para casar padrões em português. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Programas citados no texto, na ordem da primeira menção (cada programa uma vez). */
export function programsMentioned(text: string): LoyaltyProgram[] {
  const t = fold(text);
  const hits: Array<{ p: LoyaltyProgram; at: number }> = [];
  for (const p of PROGRAMS) {
    let best = -1;
    for (const re of p.aliases) {
      const m = re.exec(t);
      if (m && (best < 0 || m.index < best)) best = m.index;
    }
    if (best >= 0) hits.push({ p, at: best });
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.p);
}

/**
 * Matriz de origens de transferência que o radar acompanha para cada programa aéreo (12 origens × 3 programas).
 * Erro real que ela evita: varrer Livelo só para LATAM Pass e perder Livelo → Azul. Cada cruzamento é independente.
 */
export const TRANSFER_ORIGINS: readonly string[] = ['livelo', 'esfera', 'itau', 'c6', 'brb', 'inter', 'caixa', 'bradesco', 'bb', 'nubank', 'santander', 'pagbank'];
export const AIRLINE_PROGRAMS: readonly string[] = ['latampass', 'smiles', 'azul'];

/** Faixas do cronograma (como no radar da LATAM): uma por programa; transferência entra na faixa do programa que recebe. */
export type Lane = 'LATAM' | 'SMILES' | 'AZUL' | 'LIVELO' | 'ESFERA' | 'OUTROS';
export const LANES: readonly Lane[] = ['LATAM', 'SMILES', 'AZUL', 'LIVELO', 'ESFERA', 'OUTROS'];
export const LANE_LABEL: Record<Lane, string> = { LATAM: 'LATAM Pass', SMILES: 'Smiles', AZUL: 'Azul Fidelidade', LIVELO: 'Livelo', ESFERA: 'Esfera', OUTROS: 'Outros' };
const GROUP_LANE: Record<AirlineGroup, Lane> = { latam: 'LATAM', gol: 'SMILES', azul: 'AZUL' };
export function laneOf(beneficiary: AirlineGroup | null, origin: string | null, destination: string | null): Lane {
  if (beneficiary) return GROUP_LANE[beneficiary];
  const hub = [destination, origin].find((x) => x === 'livelo' || x === 'esfera');
  return hub === 'livelo' ? 'LIVELO' : hub === 'esfera' ? 'ESFERA' : 'OUTROS';
}

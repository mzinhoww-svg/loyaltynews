// Veredito do par (UX do Market Data): transforma o histórico em uma frase curta e um estado, para a tela responder
// "transfiro agora ou espero?" antes de mostrar qualquer tabela. Puro. Estimativas nunca viram número exato: o veredito compara
// o bônus vigente com a média e o recorde do próprio par em 12 meses e diz quando a amostra é curta.
import type { PairSummary } from './products';

export type VerdictState = 'recorde' | 'bom' | 'media' | 'esperar' | 'sem_campanha' | 'aprendendo';

export interface PairVerdict {
  state: VerdictState;
  sentence: string;
  /** Texto curto para selo (cartão do par, e-mail). */
  badge: string;
}

const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const dias = (n: number) => (n === 1 ? '1 dia' : `${n} dias`);

export function pairVerdict(p: Pick<PairSummary, 'count12m' | 'mean12m' | 'max12m' | 'current'> & Partial<Pick<PairSummary, 'typicalGapDays' | 'daysSinceLast'>>): PairVerdict {
  if (p.count12m < 3 || p.mean12m === null) {
    return { state: 'aprendendo', badge: 'Ainda aprendendo', sentence: `Ainda aprendendo: ${p.count12m} campanha${p.count12m === 1 ? '' : 's'} em 12 meses. Precisamos de 3 para comparar o bônus com o histórico.` };
  }
  const cur = p.current;
  if (cur) {
    if (cur.bonusPct === null) return { state: 'media', badge: 'No ar', sentence: 'Há campanha no ar, mas o bônus não foi informado pela fonte.' };
    const x = cur.bonusPct, mean = p.mean12m, max = p.max12m ?? mean;
    if (x > max) return { state: 'recorde', badge: 'Recorde de 12 meses', sentence: `Recorde de 12 meses: ${num(x)}% supera o maior bônus anterior do par (${num(max)}%).` };
    if (x > mean * 1.05) return { state: 'bom', badge: 'Bom momento', sentence: `Bom momento: ${num(x)}% está acima da média de ${num(mean)}% dos últimos 12 meses.` };
    if (x < mean * 0.95) return { state: 'esperar', badge: 'Pode valer esperar', sentence: `Pode valer esperar: ${num(x)}% está abaixo da média de ${num(mean)}%; o maior bônus do par foi ${num(max)}%.` };
    return { state: 'media', badge: 'Na média', sentence: `Na média: ${num(x)}% é parecido com a média de ${num(mean)}% dos últimos 12 meses.` };
  }
  const gap = p.typicalGapDays, since = p.daysSinceLast;
  // O intervalo só descreve o par enquanto o histórico recente o confirma: passado mais de 3 vezes sem bônus, fica só o fato.
  const tail = gap == null || since == null ? '' : since > 3 * gap ? ` O último bônus começou há ${dias(since)}.` : ` Este par costuma ter bônus a cada ${dias(gap)}; o último começou há ${dias(since)}.`;
  return { state: 'sem_campanha', badge: 'Sem campanha agora', sentence: `Sem campanha neste par agora.${tail}` };
}

/** Endereço legível do par: `transfer_bonus|livelo|smiles` vira `livelo-smiles`; origem "*" vira `todos`. Só transferência. */
export function pairSlug(pairKey: string): string | null {
  const [kind, origin, destination] = pairKey.split('|');
  if (kind !== 'transfer_bonus' || !origin || !destination || origin === '?' || destination === '?') return null;
  return `${origin === '*' ? 'todos' : origin}-${destination}`;
}

/** Inverso de `pairSlug`; null se o texto não tiver a forma `origem-destino` (só letras e números). */
export function pairKeyFromSlug(slug: string): string | null {
  const m = /^([a-z0-9]+)-([a-z0-9]+)$/.exec(slug);
  if (!m) return null;
  return `transfer_bonus|${m[1] === 'todos' ? '*' : m[1]}|${m[2]}`;
}

/** Contagem regressiva legível ("termina em 1 dia e 4 h"); null se já passou. */
export function timeLeft(validTo: string | null, now: string): string | null {
  if (!validTo) return null;
  const ms = Date.parse(validTo) - Date.parse(now);
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3_600_000);
  const d = Math.floor(h / 24);
  if (d >= 1) return `termina em ${dias(d)}${h % 24 ? ` e ${h % 24} h` : ''}`;
  if (h >= 1) return `termina em ${h} h`;
  return 'termina em menos de 1 hora';
}

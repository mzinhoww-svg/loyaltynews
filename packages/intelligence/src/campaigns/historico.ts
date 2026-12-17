// Histórico curado de campanhas (Campanhas Pro, data/campanhas-historico.v1.json): campanhas de jan/2022 em diante lidas post a post nos
// três blogs de referência, revisadas mês a mês. Aqui vira StoredCampaign para somar às campanhas do motor (loyalty_campaigns) nos produtos
// (histórico por par, médias, próximo bônus, anuário). Puro: quem chama carrega o arquivo (o worker do disco, o portal do bundle).
// Regra de mescla: a campanha do motor sempre vence (status ao vivo, confirmação do programa, curadoria da redação); a curada só entra
// onde o motor não tem a mesma campanha (mesmo par e início a até 4 dias).
import { programById } from './programs';
import { pairKey } from './score';
import { pairLabel, type StoredCampaign } from './products';

const DAY = 86_400_000;
export const HISTORICO_ARQUIVO = 'packages/intelligence/data/campanhas-historico.v1.json';
/** Janela em que um início igual no mesmo par é a mesma campanha. */
export const HISTORICO_MESMA_CAMPANHA_DIAS = 4;

/** Registro compacto do arquivo (mesmo formato que o portal lê em /campanhas/pro). */
export interface RegistroHistorico {
  id: string; t: string; o: string | null; d: string | null; p: number | null; pk: 'bonus' | 'desconto' | null;
  i: string; f: string | null; tod?: boolean; rel?: boolean; n?: number;
  s: Array<[string, string, string]>;
}
export interface ArquivoHistorico { geradoEm: string; campanhas: RegistroHistorico[] }

const KIND: Record<string, StoredCampaign['kind'] | undefined> = {
  transfer_bonus: 'transfer_bonus', points_purchase: 'points_purchase', club: 'club', award_sale: 'award_sale', accrual: 'accrual',
};
const fimDoDia = (d: string) => new Date(`${d}T23:59:00-03:00`).toISOString();
const meioDia = (d: string) => new Date(`${d}T12:00:00-03:00`).toISOString();

/**
 * Converte o arquivo curado. Fica de fora: bônus de cartão e campanhas de status (sem par comparável) e programa fora do catálogo do
 * Intelligence (sem nome nem página). Percentual de desconto (compra de pontos) não entra como bônus.
 */
export function historicoParaStored(arq: ArquivoHistorico, now: string): StoredCampaign[] {
  const t = Date.parse(now);
  const out: StoredCampaign[] = [];
  for (const r of arq.campanhas) {
    const kind = KIND[r.t];
    if (!kind || !r.s.length) continue;
    const allPartners = Boolean(r.tod) || (kind === 'transfer_bonus' && !r.o);
    const origin = allPartners ? null : r.o;
    if ([origin, r.d].some((p) => p !== null && !programById(p))) continue;
    if (kind === 'transfer_bonus' && !r.d) continue;
    // transferência entre contas do mesmo programa (ex.: Smiles para Smiles) não é bônus de parceiro: fica fora dos pares
    if (kind === 'transfer_bonus' && r.o && r.o === r.d) continue;
    const firstSeenAt = meioDia(r.i);
    const validTo = r.f ? fimDoDia(r.f) : null;
    const status: StoredCampaign['status'] = validTo
      ? (Date.parse(validTo) >= t && Date.parse(firstSeenAt) <= t ? 'vigente' : 'encerrada')
      : (t - Date.parse(firstSeenAt) <= 3 * DAY ? 'vigente_estimada' : 'encerrada');
    const base = { kind, origin, destination: r.d, allPartners };
    out.push({
      id: `hist-${r.id}`, pairKey: pairKey(base), ...base, bonusPct: r.pk === 'desconto' ? null : r.p, flash: Boolean(r.rel),
      firstSeenAt, validTo, status, score: r.n ?? null, scoreBadge: null, retroactive: true, officialConfirmed: false,
      label: pairLabel(base), firstUrl: r.s[0]![1],
    });
  }
  return out;
}

/** Soma o histórico curado às campanhas do motor sem duplicar: a do motor vence quando as duas são a mesma campanha. */
export function mesclarHistorico(motor: readonly StoredCampaign[], historico: readonly StoredCampaign[]): StoredCampaign[] {
  const inicios = new Map<string, number[]>();
  for (const m of motor) {
    const k = pairKey(m);
    const xs = inicios.get(k);
    if (xs) xs.push(Date.parse(m.firstSeenAt)); else inicios.set(k, [Date.parse(m.firstSeenAt)]);
  }
  const janela = HISTORICO_MESMA_CAMPANHA_DIAS * DAY;
  const extra = historico.filter((h) => {
    const xs = inicios.get(h.pairKey);
    if (!xs) return true;
    const th = Date.parse(h.firstSeenAt);
    return !xs.some((x) => Math.abs(x - th) <= janela);
  });
  return [...motor, ...extra];
}

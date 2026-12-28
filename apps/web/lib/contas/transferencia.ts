// Transferência com teto de bônus e crédito em partes. Datas em AAAA-MM-DD; frações, 0,8 = 80%.
import { baixo, type Conta, type Erro, type Faixa } from './tipos';

export interface Parte { fracao: number | null; credito: string | null; validade?: string | null }
export interface EntradaTransferencia {
  pontos: number; razao: number; minimo?: number; multiplo?: number;
  bonus: number; teto: number | null; usado: number | null;
  creditoBase: string | null; partes: Parte[];
  saldo: number; meta: number | null; data: string | null;
  abandonado: number | null; despesas: number | null; cadastroNoPrazo: boolean;
}
export type Decisao = 'guardar' | 'transferir' | 'depende' | 'chega_tarde' | 'vence_antes' | 'completar';
export interface Transferencia { base: number; bonus: Faixa; bonusEfetivo: number; naData: Faixa; noFim: Faixa; falta: Faixa | null; decisao: Decisao | null; custoPorMil: number | null; tetoPassou: boolean }

export function contaTransferencia(e: EntradaTransferencia): Conta<Transferencia> {
  const erros: Erro[] = [];
  if (!(e.pontos > 0)) erros.push({ campo: 'pontos', motivo: 'informe os pontos' });
  if (!(e.razao > 0)) erros.push({ campo: 'razao', motivo: 'informe quantas milhas cada ponto vira' });
  if (e.minimo && e.pontos < e.minimo) erros.push({ campo: 'pontos', motivo: 'abaixo do mínimo' });
  if (e.multiplo && e.pontos % e.multiplo !== 0) erros.push({ campo: 'pontos', motivo: 'fora do múltiplo aceito' });
  if (!e.cadastroNoPrazo) erros.push({ campo: 'cadastro', motivo: 'o bônus pede cadastro dentro do prazo' });
  const soma = e.partes.reduce((s, p) => s + (p.fracao ?? 0), 0);
  const fracoesConhecidas = e.partes.every((p) => p.fracao !== null);
  if (e.partes.length && (soma > 1 + 1e-9 || (fracoesConhecidas && Math.abs(soma - 1) > 1e-9))) erros.push({ campo: 'partes', motivo: 'as partes do bônus não somam 100%' });
  if (erros.length) return { ok: false, erros };

  const base = baixo(e.pontos * e.razao);
  const cheio = baixo(base * e.bonus);
  const limite = (usado: number) => (e.teto === null ? cheio : Math.min(cheio, Math.max(0, e.teto - usado)));
  const bonus: Faixa = { min: limite(e.usado ?? (e.teto ?? 0)), max: limite(e.usado ?? 0) };
  const noFim: Faixa = { min: base + bonus.min, max: base + bonus.max };

  let naData = noFim;
  let venceu = false;
  if (e.data !== null) {
    const d = e.data;
    const partes = e.partes.length ? e.partes : [{ fracao: 1, credito: null }];
    const situacao = (p: Parte) => (p.credito === null ? 'sem_data' : p.credito > d ? 'depois' : p.validade && p.validade < d ? 'venceu' : 'vale');
    const s = partes.map(situacao);
    venceu = s.includes('venceu');
    let min: number; let max: number;
    if (partes.every((p) => p.fracao !== null)) {
      const f = (ok: (x: string) => boolean) => partes.reduce((t, p, i) => t + (ok(s[i]!) ? p.fracao! : 0), 0);
      min = baixo(bonus.min * f((x) => x === 'vale'));
      max = baixo(bonus.max * f((x) => x === 'vale' || x === 'sem_data'));
    } else {
      const todasValem = s.every((x) => x === 'vale');
      const podem = s.some((x) => x === 'vale' || x === 'sem_data');
      const pendente = s.some((x) => x === 'depois' || x === 'venceu');
      min = todasValem ? bonus.min : 0;
      // Fração desconhecida com parte pendente: nunca o total.
      max = podem ? Math.max(0, bonus.max - (pendente ? 1 : 0)) : 0;
    }
    const b = e.creditoBase === null ? { min: 0, max: base } : e.creditoBase <= d ? { min: base, max: base } : { min: 0, max: 0 };
    naData = { min: b.min + min, max: b.max + max };
  }

  const tem = { min: e.saldo + naData.min, max: e.saldo + naData.max };
  let decisao: Decisao | null = null;
  if (e.meta !== null) {
    decisao = e.saldo >= e.meta ? 'guardar'
      : tem.min >= e.meta ? 'transferir'
      : tem.max >= e.meta ? 'depende'
      : e.saldo + noFim.max < e.meta ? 'completar'
      : venceu ? 'vence_antes' : 'chega_tarde';
  }
  const uteis = e.meta === null ? naData.min : Math.min(naData.min, Math.max(0, e.meta - e.saldo));
  const custo = (e.abandonado ?? 0) + (e.despesas ?? 0);
  return {
    ok: true, base, bonus, bonusEfetivo: base > 0 ? bonus.max / base : 0, naData, noFim,
    falta: e.meta === null ? null : { min: Math.max(0, e.meta - tem.max), max: Math.max(0, e.meta - tem.min) },
    decisao, custoPorMil: e.abandonado !== null && uteis > 0 ? (1000 * custo) / uteis : null,
    tetoPassou: e.teto !== null && e.usado !== null && e.usado > e.teto,
  };
}

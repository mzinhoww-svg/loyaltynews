// Próximo bônus provável: o cálculo ÚNICO do site (LN 2027, proposta em docs/ln-2027/previsao-unificacao.md, versão previsao-v2).
// /campanhas, a página do programa, /indicadores, o briefing e a newsletter leem daqui, para nunca se contradizerem.
// Regras (pacote 04-dados/previsao-campanhas.md): chave origem + destino + tipo; só campanhas que contam (publicadas, não exemplo,
// não descartadas); últimos 24 meses; inícios a menos de 3 dias viram uma; datas no fuso de São Paulo; 3+ ocorrências; nada de
// previsão quando há campanha ativa ou já cadastrada para o futuro na chave. Janela = última + p25 até última + p75 (mín/máx com
// menos de 4 intervalos). Chance em 30 dias pela sobrevivência dos intervalos (dado há quanto tempo foi a última); com menos de 4
// intervalos, Poisson sobre as mesmas ocorrências. No site público sai só a faixa (baixa, média, alta), nunca o número.

export const VERSAO_PREVISAO = 'previsao-v2';
export const FUSO_SP = 'America/Sao_Paulo';
const DIA = 86_400_000;
const MESES_JANELA = 24;
const DIAS_MESMA = 3;
const MINIMO = 3;
const HORIZONTE = 30;

export type StatusCampanha = 'proxima' | 'ativa' | 'encerrada';
export type Faixa = 'baixa' | 'media' | 'alta';

/** Data (AAAA-MM-DD) de um instante no fuso de São Paulo. */
/** Um só para o processo: criar o formatador custa 40 vezes a conta em si, e as listas passam aqui milhares de vezes. */
const DIA_SP = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_SP, year: 'numeric', month: '2-digit', day: '2-digit' });
export function diaSP(instante: string | Date): string {
  const d = typeof instante === 'string' ? new Date(instante) : instante;
  const p = DIA_SP.formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)!.value;
  return `${v('year')}-${v('month')}-${v('day')}`;
}
const num = (dia: string) => Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10))) / DIA;
const dias = (a: string, b: string) => Math.round(num(b) - num(a));
const somaDias = (dia: string, n: number) => new Date((num(dia) + n) * DIA).toISOString().slice(0, 10);
const menosMeses = (dia: string, m: number) => {
  const y = Number(dia.slice(0, 4)); const mo = Number(dia.slice(5, 7)) - 1 - m; const d = Number(dia.slice(8, 10));
  const base = new Date(Date.UTC(y, mo, 1)); const ult = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), Math.min(d, ult))).toISOString().slice(0, 10);
};

/**
 * Status de uma campanha, sempre calculado (nunca salvo à mão), no fuso de São Paulo.
 * Sem data de fim: ativa desde o início até ser marcada como encerrada.
 */
export function statusCampanha(c: { inicio: string; fim: string | null; encerrada?: boolean }, agora: string | Date): StatusCampanha {
  const hoje = diaSP(agora);
  const ini = diaSP(c.inicio);
  if (ini > hoje) return 'proxima';
  if (c.fim) return diaSP(c.fim) >= hoje ? 'ativa' : 'encerrada';
  return c.encerrada ? 'encerrada' : 'ativa';
}

export interface CampanhaParaPrevisao {
  id: string;
  /** Início (ISO). */
  inicio: string;
  fim: string | null;
  /** Marcada como encerrada pela fonte, quando não há data de fim. */
  encerrada?: boolean;
  /** Conta para a previsão: publicada, não exemplo, não descartada pela redação. */
  conta: boolean;
}

export interface Previsao {
  versao: typeof VERSAO_PREVISAO;
  existe: boolean;
  /** Por que não há previsão. */
  motivo: 'poucas_ocorrencias' | 'campanha_real' | null;
  /** Campanha ativa (ou já cadastrada para o futuro) da chave, mostrada no lugar da previsão. */
  campanhaReal: { id: string; status: StatusCampanha } | null;
  /** Ocorrências usadas, depois de juntar as duplicadas. */
  n: number;
  /** Mês/ano (AAAA-MM) da ocorrência mais antiga usada. */
  desde: string | null;
  ultima: string | null;
  diasDesdeUltima: number | null;
  intervalos: number[];
  mediana: number | null;
  janela: { inicio: string; fim: string } | null;
  atrasada: boolean;
  /** dias desde a última / mediana, de 0 a 1 (medidor). */
  medidor: number | null;
  /** Chance de ao menos uma campanha em 30 dias (uso interno; o site mostra só a faixa). */
  chance30d: number | null;
  faixa: Faixa | null;
  metodoChance: 'sobrevivencia' | 'poisson' | null;
}

/** Dias de calendário (São Paulo) entre dois instantes; nunca negativo. */
export const diasDesde = (inicio: string | Date, agora: string | Date): number => Math.max(0, dias(diaSP(inicio), diaSP(agora)));

function percentil(ordenados: number[], p: number): number {
  const pos = (ordenados.length - 1) * p;
  const lo = Math.floor(pos); const hi = Math.ceil(pos);
  return ordenados[lo]! + (ordenados[hi]! - ordenados[lo]!) * (pos - lo);
}
const mediana = (xs: number[]) => percentil([...xs].sort((a, b) => a - b), 0.5);
const faixaDe = (p: number): Faixa => (p < 0.34 ? 'baixa' : p < 0.67 ? 'media' : 'alta');

/** Previsão de UMA chave (origem + destino + tipo). Passe todas as campanhas da chave; o filtro é feito aqui. */
export function previsao(campanhas: readonly CampanhaParaPrevisao[], agora: string | Date): Previsao {
  const hoje = diaSP(agora);
  const vazia: Previsao = {
    versao: VERSAO_PREVISAO, existe: false, motivo: 'poucas_ocorrencias', campanhaReal: null, n: 0, desde: null, ultima: null, diasDesdeUltima: null,
    intervalos: [], mediana: null, janela: null, atrasada: false, medidor: null, chance30d: null, faixa: null, metodoChance: null,
  };
  const validas = campanhas.filter((c) => c.conta);

  // Campanha real na chave (ativa ou já cadastrada para o futuro): mostra a campanha, não a previsão.
  const reais = validas
    .map((c) => ({ id: c.id, status: statusCampanha(c, agora), inicio: diaSP(c.inicio) }))
    .filter((c) => c.status !== 'encerrada')
    .sort((a, b) => (a.status === b.status ? a.inicio.localeCompare(b.inicio) : a.status === 'ativa' ? -1 : 1));

  // Ocorrências passadas, nos últimos 24 meses, juntando inícios a menos de 3 dias.
  const corte = menosMeses(hoje, MESES_JANELA);
  const inicios = validas.map((c) => diaSP(c.inicio)).filter((d) => d < hoje && d >= corte).sort();
  const ocorr: string[] = [];
  for (const d of inicios) if (!ocorr.length || dias(ocorr[ocorr.length - 1]!, d) >= DIAS_MESMA) ocorr.push(d);

  const base = { ...vazia, n: ocorr.length, desde: ocorr[0]?.slice(0, 7) ?? null, ultima: ocorr[ocorr.length - 1] ?? null };
  if (base.ultima) base.diasDesdeUltima = dias(base.ultima, hoje);
  const intervalos = ocorr.slice(1).map((d, i) => dias(ocorr[i]!, d));
  // o ritmo do par vale também com campanha no ar: /indicadores mostra "costuma voltar a cada N dias" nos dois casos
  if (ocorr.length >= MINIMO) base.mediana = mediana(intervalos);
  if (reais.length) return { ...base, motivo: 'campanha_real', campanhaReal: { id: reais[0]!.id, status: reais[0]!.status } };
  if (ocorr.length < MINIMO) return base;

  const ord = [...intervalos].sort((a, b) => a - b);
  const poucos = intervalos.length < 4;
  const p25 = poucos ? ord[0]! : Math.round(percentil(ord, 0.25));
  const p75 = poucos ? ord[ord.length - 1]! : Math.round(percentil(ord, 0.75));
  const ultima = base.ultima!;
  const desde = base.diasDesdeUltima!;
  const janela = { inicio: somaDias(ultima, p25), fim: somaDias(ultima, p75) };
  const atrasada = janela.fim < hoje;
  const med = base.mediana!;

  // Chance em 30 dias: entre os intervalos maiores que o tempo já passado, quantos terminam nos próximos 30 dias.
  let chance: number; let metodo: 'sobrevivencia' | 'poisson';
  const sobrev = intervalos.filter((i) => i > desde);
  if (!poucos && sobrev.length) {
    chance = sobrev.filter((i) => i <= desde + HORIZONTE).length / sobrev.length;
    metodo = 'sobrevivencia';
  } else {
    const span = Math.min(730, Math.max(90, dias(ocorr[0]!, hoje)));
    chance = 1 - Math.exp(-(ocorr.length / span) * HORIZONTE);
    metodo = 'poisson';
  }
  chance = Math.round(chance * 100) / 100;
  return {
    ...base, existe: true, motivo: null, intervalos, mediana: med, janela: atrasada ? null : janela, atrasada,
    medidor: med > 0 ? Math.min(1, desde / med) : 1, chance30d: chance, faixa: faixaDe(chance), metodoChance: metodo,
  };
}

const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dm = (dia: string) => ({ d: Number(dia.slice(8, 10)), m: Number(dia.slice(5, 7)) - 1 });

/** "10 a 20 de jan." (mesmo mês) ou "entre 28 de jan. e 5 de fev.". */
export function textoJanela(j: { inicio: string; fim: string }): string {
  const a = dm(j.inicio); const b = dm(j.fim);
  if (j.inicio === j.fim) return `${a.d} de ${MESES[a.m]}`;
  if (a.m === b.m) return `${a.d} a ${b.d} de ${MESES[a.m]}`;
  return `entre ${a.d} de ${MESES[a.m]} e ${b.d} de ${MESES[b.m]}`;
}

/** "Baseado em 5 campanhas desde março de 2025". */
export function textoBase(p: Pick<Previsao, 'n' | 'desde'>): string {
  if (!p.desde) return '';
  return `Baseado em ${p.n} campanha${p.n === 1 ? '' : 's'} desde ${MESES_LONGOS[Number(p.desde.slice(5, 7)) - 1]} de ${p.desde.slice(0, 4)}`;
}

/** "Atrasada em relação ao padrão (última em 1 de maio)". */
export function textoAtraso(p: Pick<Previsao, 'ultima'>): string {
  const u = dm(p.ultima!);
  return `Atrasada em relação ao padrão (última em ${u.d} de ${MESES_LONGOS[u.m]})`;
}

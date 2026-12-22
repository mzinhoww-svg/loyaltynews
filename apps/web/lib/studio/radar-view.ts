// Formatação da tela do Radar de campanhas (Studio > Intelligence). Puro e testável: a página só desenha o que sai daqui.
import type { Ameaca, CalendarBar, CampaignKind, CoverageCell, MonthCalendar, RadarReport, Vigencia } from '@ln/intelligence';
import { GROUP_LABEL, LANE_LABEL, programById, type AirlineGroup } from '@ln/intelligence';

/** Situação de uma tarefa do motor do worker (espelho de MotorTaskStatus em @ln/workers/motor, só o que a tela usa). */
export interface MotorTarefa { task: string; everyMin: number; ultimaOk: string | null; ultimoStatus: string | null; falhasSeguidas: number; atrasada: boolean }

export type RadarDados = RadarReport & { sync: { novas: number; apagadas: number; peloMotor?: boolean }; motor?: MotorTarefa[] };

const NOME_TAREFA: Record<string, string> = { 'radar.sync': 'Radar', 'motor.saude': 'Saúde do motor', 'campanhas.consolidar': 'Campanhas e nota da oferta', 'radar.quente': 'Feeds dos blogs de milhas', 'produtos.calcular': 'Histórico, índice e mapa', 'radar.retroativa': 'Carga retroativa (24 meses)', 'regras.detectar': 'Mudança de regra (páginas oficiais)', 'clientes.relatorios': 'Briefing e painel por cliente', 'regulatorio.monitorar': 'Monitor regulatório', 'executivos.mudancas': 'Mudanças de cargo de executivos', 'ga4.tempo_real': 'Google Analytics em tempo real', 'ga4.relatorio': 'Relatório do Google Analytics' };

/** "15 min", "2 h", "30 dias": o intervalo na maior unidade inteira. */
export const intervalo = (min: number): string => (min >= 2880 && min % 1440 === 0 ? `${min / 1440} dias` : min >= 60 && min % 60 === 0 ? `${min / 60} h` : `${min} min`);

/** Uma linha por tarefa do motor: "Radar: em dia (última 14:05, a cada 15 min)" ou "Radar: atrasado (...)". */
export function linhasMotor(motor: MotorTarefa[] | undefined): Array<{ texto: string; ok: boolean }> {
  if (!motor?.length) return [{ texto: 'Motor do worker ainda sem execuções registradas: a tela sincroniza sozinha a cada abertura.', ok: false }];
  return motor.map((m) => {
    const nome = NOME_TAREFA[m.task] ?? m.task;
    const ultima = m.ultimaOk ? `última ${dataHora(m.ultimaOk)}` : 'nunca rodou';
    const falhas = m.falhasSeguidas ? `, ${m.falhasSeguidas} falha(s) seguida(s)` : '';
    return { texto: `${nome}: ${m.atrasada || m.falhasSeguidas >= 3 ? 'atrasado' : 'em dia'} (${ultima}, a cada ${intervalo(m.everyMin)}${falhas})`, ok: !m.atrasada && m.falhasSeguidas < 3 };
  });
}

export const VISOES = [
  { valor: 'neutra', rotulo: 'Neutra (portal)' },
  { valor: 'latam', rotulo: 'LATAM' },
  { valor: 'gol', rotulo: 'GOL / Smiles' },
  { valor: 'azul', rotulo: 'Azul' },
] as const;

export const ROTULO_AMEACA: Record<Ameaca, string> = { propria: 'própria', baixa: 'baixa', media: 'média', alta: 'alta', critica: 'crítica' };
export const ROTULO_VIGENCIA: Record<Vigencia, string> = { ativa: 'vigente', vencida: 'vencida', nc: '(n/c)', futura: 'futura' };
export const ROTULO_TIPO: Record<CampaignKind, string> = {
  transfer_bonus: 'Transferência bonificada', points_purchase: 'Compra de pontos', club: 'Clube', award_sale: 'Promoção de resgate', accrual: 'Acúmulo turbinado', other: 'Campanha',
};
export const ROTULO_SINAL: Record<string, string> = {
  quick: 'resposta rápida', allPartners: 'todos os cartões', flash: 'relâmpago', shortValidity: 'validade curta', outOfCadence: 'fora da cadência',
  coversBonus: 'cobre o bônus do rival', triggerAggressive: 'gatilho agressivo', drainMechanism: 'mesmo mecanismo', exactClock: 'hora exata nas duas',
};
export const ROTULO_COBERTURA: Record<CoverageCell['state'], string> = { ativa: 'ativa', nc: '(n/c)', nao_vista: 'não vista' };

export const nomePrograma = (id: string | null): string => (id ? programById(id)?.name ?? id : '?');
export const nomeGrupo = (g: AirlineGroup | null): string => (g ? GROUP_LABEL[g] : 'sem grupo aéreo');
export const nomeFaixa = (l: keyof typeof LANE_LABEL): string => LANE_LABEL[l];

const BRT = -3 * 3_600_000;
/** "07/12 13:00" em hora de Brasília. */
export function dataHora(iso: string, comHora = true): string {
  const d = new Date(Date.parse(iso) + BRT).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}${comHora ? ` ${d.slice(11, 16)}` : ''}`;
}
export const pct = (p: number | null): string => (p === null ? '—' : `${Math.round(p * 100)}%`);
export const horas = (h: number): string => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(h < 10 ? 1 : 0).replace('.', ',')} h`);

/** Dia da semana curto (S T Q Q S S D), começando na segunda. */
export function diaDaSemana(dia: string): string {
  const w = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'][w]!;
}
export const fimDeSemana = (dia: string): boolean => [0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay());

export type Celula = { tipo: 'vazia'; dia: string } | { tipo: 'barra'; barra: CalendarBar; span: number; numero: number };

/**
 * Linhas da faixa do cronograma: barras que não se sobrepõem dividem a mesma linha (empacotamento guloso por início).
 * Cada linha soma exatamente o número de dias do mês (a tabela nunca desalinha).
 */
export function linhasDaFaixa(bars: CalendarBar[], days: string[], numeroDe: (id: string) => number): Celula[][] {
  const idx = new Map(days.map((d, i) => [d, i]));
  const rows: Array<{ fim: number; itens: Array<{ ini: number; fim: number; barra: CalendarBar }> }> = [];
  for (const b of [...bars].sort((x, y) => x.startDay.localeCompare(y.startDay) || y.endDay.localeCompare(x.endDay))) {
    const ini = idx.get(b.startDay) ?? 0, fim = idx.get(b.endDay) ?? days.length - 1;
    let row = rows.find((r) => r.fim < ini);
    if (!row) { row = { fim: -1, itens: [] }; rows.push(row); }
    row.itens.push({ ini, fim, barra: b });
    row.fim = fim;
  }
  return rows.map((r) => {
    const cells: Celula[] = [];
    let pos = 0;
    for (const it of r.itens) {
      while (pos < it.ini) cells.push({ tipo: 'vazia', dia: days[pos++]! });
      cells.push({ tipo: 'barra', barra: it.barra, span: it.fim - it.ini + 1, numero: numeroDe(it.barra.campaignId) });
      pos = it.fim + 1;
    }
    while (pos < days.length) cells.push({ tipo: 'vazia', dia: days[pos++]! });
    return cells;
  });
}

/** Numeração estável das campanhas do mês (ordem da primeira publicação), para cruzar barra e legenda. */
export function numeracao(cal: MonthCalendar): Map<string, number> {
  const all = cal.lanes.flatMap((l) => l.bars).sort((a, b) => a.firstSeen.localeCompare(b.firstSeen));
  return new Map(all.map((b, i) => [b.campaignId, i + 1]));
}

/** Mês anterior e seguinte (AAAA-MM). */
export function mesVizinho(mes: string, delta: number): string {
  const [y, m] = mes.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeDoMes = (mes: string): string => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

/** Brier em palavras (0 perfeito; 0,25 é chutar 50%). */
export function leituraBrier(b: number | null): string {
  if (b === null) return 'sem gatilhos encerrados suficientes para avaliar';
  if (b <= 0.1) return 'muito bom';
  if (b <= 0.18) return 'bom';
  if (b < 0.25) return 'melhor que o acaso';
  return 'ainda não melhor que o acaso';
}

// API pública das campanhas do Intelligence (Motor, Fase 2). Só lê as fotos do motor (intel_snapshots) e as campanhas consolidadas;
// devolve fatos curtos com o link da primeira fonte, nunca identificador interno de fonte nem texto da página. Desligada (404) enquanto
// o Market Data do portal estiver desligado (campanhasPublicasAtivas). O índice de agressividade só sai com o portão de qualidade
// (4 semanas observadas) E 28 dias de motor no ar (a carga retroativa enche as semanas logo de cara; o índice ao vivo precisa de um mês).
//   GET /api/publico/campanhas          pares (12 meses, próximo bônus em faixa), mapa de parcerias, índice (se liberado)
//   GET /api/publico/campanhas/:par     campanhas de um par (chave tipo|origem|destino)
//   GET /api/publico/milheiro           termômetro do milheiro (preço CITADO; só programa com 5+ citações em 30 dias)
//   GET /api/publico/cartoes            benchmark de cartões curado (só conferência com até 90 dias)
import type { Db } from '@ln/auth';
import { INDEX_PUBLIC_MOTOR_DAYS, latestSnapshot, motorDays, loadStoredCampaigns, pairCampaigns } from '@ln/workers/intel-products';
import { schema } from '@ln/db';
import { cardBenchmark, diaSP, isPublicPair, pairLabel, pairSummaries, programById, programName, pairKeyFromSlug, pairSlug, pairVerdict, type AggressivenessIndex, type PairSummary, type PartnershipEdge, type Thermometer } from '@ln/intelligence';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { runtimeFlags } from '@/lib/runtime-flags';
import { comCache } from '@/lib/cache-leitura';
import { historicoParaProdutos } from '@/lib/ln/campanhas-pro';
import { HttpError, json, type RouteFn } from './http';

const PAR = /^[a-z_]+\|[a-z0-9*?]+\|[a-z0-9?]+$/;

export interface VereditoPublico { estado: string; frase: string; selo: string }
export interface ParPublico {
  /** Endereço legível (livelo-smiles); a chave técnica continua aceita na rota. */
  slug: string;
  /** Programas do par: origem null = todos os parceiros. */
  origem: { id: string; nome: string } | null; destino: { id: string; nome: string } | null;
  veredito: VereditoPublico;
  /** Menor bônus, dias típicos entre campanhas e dias desde a última (ausentes em fotos antigas). */
  minimoBonus12m: number | null; intervaloDias: number | null; diasDesdeUltima: number | null;
  chave: string; rotulo: string; tipo: string; campanhas12m: number; mediaBonus12m: number | null; maiorBonus12m: number | null;
  ultima: { bonus: number | null; vistaEm: string } | null;
  vigente: { bonus: number | null; posicao: 'acima' | 'na_media' | 'abaixo' | null; nota: number | null; todosOsParceiros: boolean } | null;
  vigenteAte: string | null;
  /** Só faixa, e só com 3+ campanhas em 12 meses. */
  proximoBonus30d: 'baixa' | 'media' | 'alta' | null;
  /** Campanhas da própria origem (sem as de "todos os parceiros" do destino). Ausente em resposta antiga. */
  proprias?: number;
}
export interface CampanhasPublicas {
  atualizadoEm: string;
  pares: ParPublico[];
  mapa: { mes: string; ligacoes: Array<{ origem: string; destino: string; bonus12m: number; ultimoBonus: number | null; ultimaVez: string | null; paridade: { pontos: number; milhas: number; fonte: string; conferidaEm: string } | null }> };
  indice: { semana: string; linhas: Array<{ posicao: number; programa: string; indice: number; campanhas: number }> } | null;
}

/**
 * Origem, destino e rótulo tirados da CHAVE do par. A foto do motor chegou a gravar o rótulo de uma campanha "todos os parceiros" em
 * pares com origem conhecida (livelo-smiles saía como "todos os parceiros"); a chave é a identidade e nunca erra.
 */
export function identidadeDoPar(chave: string): { origem: ParPublico['origem']; destino: ParPublico['destino']; rotulo: string } {
  const [, o = '?', d = '?'] = chave.split('|');
  const prog = (id: string) => (id === '*' || id === '?' ? null : { id, nome: programName(id) });
  const origem = prog(o); const destino = prog(d);
  return { origem, destino, rotulo: pairLabel({ kind: 'transfer_bonus', origin: origem?.id ?? null, destination: destino?.id ?? null, allPartners: o === '*' }) };
}

function veredito(p: PairSummary): VereditoPublico {
  const v = pairVerdict(p);
  return { estado: v.state, frase: v.sentence, selo: v.badge };
}

/**
 * Faixa do próximo bônus. Com a flag lnCampanhas ligada (LN 2027, Fase 2), vem do cálculo único (previsao-v2), o mesmo de /campanhas:
 * par com campanha ativa ou já cadastrada não tem faixa. Desligada, segue o método antigo (Poisson em 12 meses), sem mudar produção.
 */
export function faixaProximoBonus(p: PairSummary, unico = runtimeFlags().lnCampanhas === true): ParPublico['proximoBonus30d'] {
  if (unico) return p.previsao?.existe ? p.previsao.faixa : null;
  return p.next30d.sample >= 3 ? p.next30d.band : null;
}

/** A foto do motor é de até 1 h atrás (ou mais, se ele parar): campanha cujo prazo passou depois dela sai do ar na leitura. */
export function semVencida(p: PairSummary, now: Date): PairSummary {
  return p.current?.until && diaSP(p.current.until) < diaSP(now) ? { ...p, current: null } : p;
}

/** Quantas campanhas cada par tem por conta própria (a chave da campanha é a do par). */
export function contarProprias(cs: ReadonlyArray<{ pairKey: string }>): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of cs) m.set(x.pairKey, (m.get(x.pairKey) ?? 0) + 1);
  return m;
}

/**
 * Contagem por foto do motor: a base inteira é pesada. Vale 10 min e segue valendo por mais 10 se o banco falhar, sempre mais
 * que a foto guardada, para a lista não cair com a foto ainda boa.
 */
const PROPRIAS_TTL_MS = 10 * 60_000;
const propriasPorPar = async (db: Db, now: Date, foto: Date): Promise<Map<string, number>> =>
  (await comCache(`mercado:proprias:${foto.getTime()}`, async () => contarProprias(await loadStoredCampaigns(db, now, await historicoParaProdutos(now))), { ttlMs: PROPRIAS_TTL_MS, velhoMs: 2 * PROPRIAS_TTL_MS }))!;

function indisponivel(): never {
  throw new HttpError(404, 'NOT_FOUND', 'Indisponível.');
}

/** Fotos do motor como vieram do banco. O que depende de hoje (campanha vencida, veredito) é calculado depois do cache. */
const fotosDoMotor = (db: Db, now: Date) => comCache('mercado:fotos', async () => {
  const [h, i, m] = await Promise.all([latestSnapshot(db, 'historico_pares'), latestSnapshot(db, 'indice_agressividade'), latestSnapshot(db, 'mapa_parcerias')]);
  if (!h || !m) return null;
  return { h, m, indice: i && i.gatesOk && (await motorDays(db, now)) >= INDEX_PUBLIC_MOTOR_DAYS ? i : null };
});

export async function loadCampanhasPublicas(db: Db, now: Date): Promise<CampanhasPublicas | null> {
  const fotos = await fotosDoMotor(db, now);
  if (!fotos) return null;
  const { h, m, indice } = fotos;
  const proprias = await propriasPorPar(db, now, h.computedAt);
  // só transferência com origem e destino conhecidos e campanha em 12 meses (o resto fica no Studio)
  const pares = (h.payload as { pairs: PairSummary[] }).pairs.filter(isPublicPair).map((p) => semVencida(p, now)).map((p): ParPublico => ({
    slug: pairSlug(p.pairKey) ?? p.pairKey, veredito: veredito(p),
    origem: identidadeDoPar(p.pairKey).origem, destino: identidadeDoPar(p.pairKey).destino, proprias: proprias.get(p.pairKey) ?? 0,
    minimoBonus12m: p.min12m ?? null, intervaloDias: p.typicalGapDays ?? null, diasDesdeUltima: p.daysSinceLast ?? null,
    vigenteAte: p.current?.until ?? null,
    chave: p.pairKey, rotulo: identidadeDoPar(p.pairKey).rotulo, tipo: p.kind, campanhas12m: p.count12m, mediaBonus12m: p.mean12m, maiorBonus12m: p.max12m,
    ultima: p.last ? { bonus: p.last.bonusPct, vistaEm: p.last.firstSeenAt } : null,
    vigente: p.current ? { bonus: p.current.bonusPct, posicao: p.current.vsMean, nota: p.current.score, todosOsParceiros: p.current.allPartners ?? false } : null,
    proximoBonus30d: faixaProximoBonus(p),
  }));
  const mapa = m.payload as { month: string; edges: PartnershipEdge[] };
  const idx = indice ? (indice.payload as AggressivenessIndex) : null;
  return {
    atualizadoEm: [h.computedAt, m.computedAt].sort((a, b) => a.getTime() - b.getTime())[0]!.toISOString(),
    pares,
    mapa: {
      mes: mapa.month,
      // ligação sem bônus em 12 meses só aparece quando tem paridade conferida
      ligacoes: mapa.edges.filter((e) => e.count12m > 0 || e.parity).map((e) => ({
        origem: e.originName, destino: e.destinationName, bonus12m: e.count12m, ultimoBonus: e.lastBonus, ultimaVez: e.lastAt,
        paridade: e.parity ? { pontos: e.parity.pointsFrom, milhas: e.parity.milesTo, fonte: e.parity.sourceUrl, conferidaEm: e.parity.verifiedAt } : null,
      })),
    },
    indice: idx ? { semana: idx.week, linhas: idx.rows.map((r) => ({ posicao: r.rank, programa: r.name, indice: r.index, campanhas: r.campaigns })) } : null,
  };
}

export const publicCampanhas: RouteFn = async (_req, c) => {
  if (!campanhasPublicasAtivas()) indisponivel();
  const d = await loadCampanhasPublicas(c.deps.db, c.deps.now());
  if (!d) indisponivel();
  return json({ data: d });
};

/** Totais de todo o histórico do par, das mesmas campanhas da tabela (não da foto do motor, que pode ser de antes do histórico). */
export function totaisDoPar(cs: ReadonlyArray<{ bonusPct: number | null; firstSeenAt: string }>) {
  const bs = cs.map((x) => x.bonusPct).filter((b): b is number => b !== null);
  const desde = cs.reduce<string | null>((m, x) => (m === null || x.firstSeenAt < m ? x.firstSeenAt : m), null);
  return {
    campanhasTotal: cs.length, mediaTotal: bs.length ? Math.round((bs.reduce((a, b) => a + b, 0) / bs.length) * 10) / 10 : null,
    maximoTotal: bs.length ? Math.max(...bs) : null, desde,
  };
}

export const publicCampanhaPar: RouteFn = async (_req, c) => {
  if (!campanhasPublicasAtivas()) indisponivel();
  const dado = decodeURIComponent(c.params.par ?? '');
  const chave = PAR.test(dado) ? dado : pairKeyFromSlug(dado) ?? '';
  if (!PAR.test(chave) || chave.length > 80) indisponivel();
  const now = c.deps.now();
  // Situação, médias e previsão do par mudam com o dia e já saem calculadas do pacote do motor: por isso o dia de São Paulo entra na
  // chave (a spec pedia recalcular depois do cache). Na virada do dia, lê de novo; nunca mostra como vigente o que venceu ontem.
  const data = await comCache(`mercado:par:${chave}:${diaSP(now)}`, () => lerParPublico(c.deps.db, chave, now));
  if (!data) indisponivel();
  return json({ data });
};

async function lerParPublico(db: Db, chave: string, now: Date) {
  const [cs, h] = await Promise.all([historicoParaProdutos(now).then((hist) => pairCampaigns(db, chave, now, hist)), latestSnapshot(db, 'historico_pares')]);
  if (!cs.length) return null;
  // "qualquercoisa-smiles" herdaria as campanhas de todos os parceiros: origem fora do cadastro só vale com campanha própria
  const [tipo, origem = ''] = chave.split('|');
  if (tipo === 'transfer_bonus' && !/^[*?]$/.test(origem) && !programById(origem) && !cs.some((x) => x.pairKey === chave)) return null;
  const foto = h ? (h.payload as { pairs: PairSummary[] }).pairs.find((p) => p.pairKey === chave) : undefined;
  // resumo calculado na hora sobre as campanhas da tabela (motor + histórico desde 2022): não depende de o worker ter rodado
  const resumo = pairSummaries(cs, now.toISOString()).find((p) => p.pairKey === chave) ?? foto;
  const vigente = cs.find((x) => x.status !== 'encerrada') ?? null;
  return {
    chave, slug: pairSlug(chave), rotulo: chave.startsWith('transfer_bonus|') ? identidadeDoPar(chave).rotulo : foto?.label ?? cs.find((x) => x.pairKey === chave)?.label ?? cs[0]!.label,
    proprias: cs.filter((x) => x.pairKey === chave).length,
    resumo: resumo ? {
      campanhas12m: resumo.count12m, media12m: resumo.mean12m, maximo12m: resumo.max12m, minimo12m: resumo.min12m ?? null,
      intervaloDias: resumo.typicalGapDays ?? null, diasDesdeUltima: resumo.daysSinceLast ?? null,
      proximoBonus30d: faixaProximoBonus(resumo), veredito: veredito(resumo),
      vigenteAte: vigente?.validTo ?? null,
      ...totaisDoPar(cs),
    } : null,
    campanhas: cs.map((x) => ({
      vistaEm: x.firstSeenAt, bonus: x.bonusPct, ate: x.validTo, situacao: x.status, nota: x.score, todosOsParceiros: x.allPartners,
      relampago: x.flash, confirmadaPeloPrograma: x.officialConfirmed, link: x.firstUrl,
    })),
  };
}

export const publicMilheiro: RouteFn = async (_req, c) => {
  if (!campanhasPublicasAtivas()) indisponivel();
  const s = await latestSnapshot(c.deps.db, 'termometro_milheiro');
  if (!s) indisponivel();
  const th = s.payload as Thermometer;
  return json({
    data: {
      semana: th.week, atualizadoEm: s.computedAt.toISOString(),
      programas: th.rows.filter((r) => r.publicable).map((r) => ({
        programa: r.name, mediana7d: r.median7d, mediana30d: r.median30d, minimo30d: r.min30d, maximo30d: r.max30d, citacoes30d: r.quotes30d, semanas: r.weekly, tendencia: r.trend,
      })),
    },
  });
};

export const publicCartoes: RouteFn = async (_req, c) => {
  if (!campanhasPublicasAtivas()) indisponivel();
  const rows = await c.deps.db.select().from(schema.cardBenchmarks);
  const b = cardBenchmark(rows.map((r) => ({ ...r, verifiedAt: r.verifiedAt.toISOString() })), c.deps.now().toISOString());
  const vivos = b.rows.filter((r) => !r.stale);
  return json({
    data: {
      // a página diz "data da última conferência na fonte": é a conferência mais nova dos cartões exibidos, não a hora do pedido
      atualizadoEm: vivos.map((r) => r.verifiedAt).sort().at(-1) ?? b.computedAt,
      cartoes: vivos.map((r, i) => ({
        posicao: i + 1, emissor: r.issuer, cartao: r.name, programa: r.programName, pontosPorDolar: r.pointsPerUsd, anuidade: r.annualFeeBrl, rendaMinima: r.minIncomeBrl,
        destaques: r.perks, conferidoEm: r.verifiedAt, link: r.sourceUrl,
      })),
    },
  });
};

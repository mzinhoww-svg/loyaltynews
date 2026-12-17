// Campanhas Pro: histórico mês a mês desde jan/2022 (arquivo curado em @ln/intelligence/data/campanhas-historico.v1.json, montado por
// packages/intelligence/scripts/campanhas-pro-montar.ts). Regras puras, sem banco. Títulos e frases são da redação LN, gerados a partir
// dos campos (nunca texto de blog); os blogs aparecem só como fonte, com link.
import { historicoParaStored, type ArquivoHistorico, type StoredCampaign } from '@ln/intelligence';

export const TIPOS_PRO = ['transfer_bonus', 'points_purchase', 'club', 'award_sale', 'accrual', 'card', 'status'] as const;
export type TipoPro = (typeof TIPOS_PRO)[number];
export const ROTULO_TIPO_PRO: Record<TipoPro, string> = {
  transfer_bonus: 'Transferência bonificada',
  points_purchase: 'Compra de pontos',
  club: 'Clube',
  award_sale: 'Resgate com desconto',
  accrual: 'Acúmulo turbinado',
  card: 'Bônus de cartão',
  status: 'Status e categoria',
};

export type Blog = 'pp' | 'ppv' | 'mm';
export interface ProgramaPro { nome: string; papel: string; grupo: 'latam' | 'gol' | 'azul' | null; slug?: string | null; cor?: string | null }
export interface RegistroPro {
  id: string; t: TipoPro; o: string | null; d: string | null; p: number | null; pk: 'bonus' | 'desconto' | null;
  i: string; if: 'texto' | 'pub'; f: string | null; tod?: boolean; rel?: boolean; n?: number;
  ca?: { g: string; pr: number; h: number };
  s: Array<[Blog, string, string]>;
}
export interface ArquivoPro {
  versao: string; geradoEm: string; metodo: string;
  fontes: Record<Blog, { nome: string; url: string }>;
  programas: Record<string, ProgramaPro>;
  campanhas: RegistroPro[];
}

export interface CampanhaPro extends RegistroPro {
  titulo: string;
  tipoRotulo: string;
  /** Programa da faixa (quem recebe a transferência ou faz a campanha). */
  faixa: string;
  /** Campanhas que este registro foi resposta (gatilho) e às quais respondeu. */
  gatilho: CampanhaPro | null;
  respostas: CampanhaPro[];
}

export const INICIO_HISTORICO = '2022-01';

let cache: { arq: ArquivoPro; lista: CampanhaPro[]; porId: Map<string, CampanhaPro> } | null = null;

export async function carregarPro(): Promise<{ arq: ArquivoPro; lista: CampanhaPro[]; porId: Map<string, CampanhaPro> }> {
  if (cache) return cache;
  const arq = (await import('@ln/intelligence/data/campanhas-historico.v1.json')).default as unknown as ArquivoPro;
  cache = montar(arq);
  return cache;
}

export function nomeProg(arq: Pick<ArquivoPro, 'programas'>, id: string | null): string {
  if (!id) return 'vários parceiros';
  return arq.programas[id]?.nome ?? id;
}

/** Título LN: "Livelo → Smiles: até 100% de bônus na transferência". */
export function tituloPro(arq: Pick<ArquivoPro, 'programas'>, r: Pick<RegistroPro, 't' | 'o' | 'd' | 'p' | 'pk' | 'tod'>): string {
  const n = (id: string | null) => nomeProg(arq, id);
  const pct = r.p !== null ? `até ${r.p}%${r.pk === 'desconto' ? ' de desconto' : ' de bônus'}` : null;
  switch (r.t) {
    case 'transfer_bonus':
      if (r.o && r.o === r.d) return `${n(r.d)}: transferência entre contas${pct ? ` com ${pct}` : ' bonificada'}`;
      return `${r.tod || !r.o ? 'Parceiros' : n(r.o)} → ${n(r.d)}${pct ? `: ${pct} na transferência` : ': transferência bonificada'}`;
    case 'points_purchase':
      return `${n(r.d)}: compra de ${/latam|smiles|azul|tap|iberia|ba|qatar|aadvantage|flyingblue|connectmiles|lifemiles|united|alaska/.test(r.d ?? '') ? 'milhas' : 'pontos'}${pct ? ` com ${pct}` : ' em promoção'}`;
    case 'club':
      return `Clube ${n(r.d)}${pct ? `: ${pct}` : ': assinatura com vantagem extra'}`;
    case 'award_sale':
      return `${n(r.d)}: resgate${pct ? ` com ${pct}` : ' com menos pontos'}`;
    case 'accrual':
      return `${n(r.d)}: acúmulo turbinado${pct ? ` (${pct})` : ''}${r.o ? ` com ${n(r.o)}` : ''}`;
    case 'card':
      return `${n(r.d)}: bônus na contratação de cartão${r.o ? ` ${n(r.o)}` : ''}`;
    case 'status':
      return `${n(r.d)}: campanha de status e categoria`;
  }
}

export function montar(arq: ArquivoPro) {
  const porId = new Map<string, CampanhaPro>();
  const lista = arq.campanhas.map((r) => {
    const c: CampanhaPro = { ...r, titulo: tituloPro(arq, r), tipoRotulo: ROTULO_TIPO_PRO[r.t], faixa: r.d ?? r.o ?? 'outros', gatilho: null, respostas: [] };
    porId.set(c.id, c);
    return c;
  });
  for (const c of lista) {
    if (!c.ca) continue;
    const g = porId.get(c.ca.g);
    if (g) { c.gatilho = g; g.respostas.push(c); }
  }
  return { arq, lista, porId };
}

const dia = (s: string) => Date.parse(`${s}T12:00:00Z`);
const mesDe = (s: string) => s.slice(0, 7);
export function ultimoDia(mes: string): string {
  const [y, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
/** Fim usado para desenhar: o declarado; sem ele, o próprio dia de início (a barra não inventa duração). */
export const fimDesenho = (c: Pick<RegistroPro, 'i' | 'f'>) => c.f ?? c.i;

/** Campanhas que tocam o mês (começam, terminam ou atravessam). */
export function doMes(lista: CampanhaPro[], mes: string): CampanhaPro[] {
  const ini = `${mes}-01`, fim = ultimoDia(mes);
  return lista.filter((c) => c.i <= fim && fimDesenho(c) >= ini);
}

export function mesesDisponiveis(hoje: string): string[] {
  const out: string[] = [];
  let [y, m] = INICIO_HISTORICO.split('-').map(Number) as [number, number];
  const ate = mesDe(hoje);
  for (;;) {
    const s = `${y}-${String(m).padStart(2, '0')}`;
    out.push(s);
    if (s >= ate) break;
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

export interface FiltrosPro { mes: string; programa: string | null; tipo: TipoPro | null; contra: boolean }
export function lerFiltrosPro(sp: Record<string, string | string[] | undefined>, hoje: string): FiltrosPro {
  const um = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) ?? null;
  const mes = um('mes');
  const tipo = um('tipo');
  const programa = um('programa');
  const meses = mesesDisponiveis(hoje);
  return {
    mes: mes && meses.includes(mes) ? mes : meses.at(-1)!,
    programa: programa && /^[a-z0-9]{1,24}$/.test(programa) ? programa : null,
    tipo: tipo && (TIPOS_PRO as readonly string[]).includes(tipo) ? (tipo as TipoPro) : null,
    contra: um('contra') === '1',
  };
}
export function hrefPro(f: Partial<FiltrosPro>): string {
  const q = new URLSearchParams();
  if (f.mes) q.set('mes', f.mes);
  if (f.programa) q.set('programa', f.programa);
  if (f.tipo) q.set('tipo', f.tipo);
  if (f.contra) q.set('contra', '1');
  const s = q.toString();
  return `/campanhas/pro${s ? `?${s}` : ''}`;
}
export function filtrarPro(lista: CampanhaPro[], f: Pick<FiltrosPro, 'programa' | 'tipo' | 'contra'>): CampanhaPro[] {
  return lista.filter((c) => (!f.programa || c.o === f.programa || c.d === f.programa)
    && (!f.tipo || c.t === f.tipo)
    && (!f.contra || Boolean(c.ca) || c.respostas.length > 0));
}

/** Faixas do mês: uma por programa, com as campanhas em linhas sem sobreposição (barras contínuas). */
export interface BarraPro { c: CampanhaPro; de: number; ate: number; cortaAntes: boolean; cortaDepois: boolean }
export interface FaixaPro { programa: string; linhas: BarraPro[][] }
export function faixasDoMes(lista: CampanhaPro[], mes: string): FaixaPro[] {
  const ini = `${mes}-01`, fim = ultimoDia(mes), nDias = Number(fim.slice(8));
  const porProg = new Map<string, CampanhaPro[]>();
  for (const c of doMes(lista, mes)) (porProg.get(c.faixa) ?? porProg.set(c.faixa, []).get(c.faixa)!).push(c);
  const faixas: FaixaPro[] = [];
  for (const [programa, cs] of porProg) {
    const linhas: BarraPro[][] = [];
    for (const c of [...cs].sort((a, b) => a.i.localeCompare(b.i) || fimDesenho(b).localeCompare(fimDesenho(a)))) {
      const de = c.i < ini ? 1 : Number(c.i.slice(8));
      const ate = fimDesenho(c) > fim ? nDias : Number(fimDesenho(c).slice(8));
      const b: BarraPro = { c, de, ate, cortaAntes: c.i < ini, cortaDepois: fimDesenho(c) > fim };
      const livre = linhas.find((l) => l.every((x) => x.ate < de || x.de > ate));
      if (livre) livre.push(b); else linhas.push([b]);
    }
    faixas.push({ programa, linhas });
  }
  return faixas.sort((a, b) => b.linhas.flat().length - a.linhas.flat().length || a.programa.localeCompare(b.programa));
}

/** Cobertura: campanhas por mês (pelo início) e por programa, para mostrar ao leitor o tamanho do histórico. */
export function cobertura(lista: CampanhaPro[], hoje: string) {
  const meses = mesesDisponiveis(hoje);
  const porMes = new Map(meses.map((m) => [m, { total: 0, contra: 0, porTipo: {} as Partial<Record<TipoPro, number>> }]));
  const porProg = new Map<string, number>();
  for (const c of lista) {
    const x = porMes.get(mesDe(c.i));
    if (x) { x.total += 1; if (c.ca) x.contra += 1; x.porTipo[c.t] = (x.porTipo[c.t] ?? 0) + 1; }
    for (const p of new Set([c.o, c.d].filter((v): v is string => Boolean(v)))) porProg.set(p, (porProg.get(p) ?? 0) + 1);
  }
  return { meses: [...porMes].map(([mes, v]) => ({ mes, ...v })), programas: [...porProg].sort((a, b) => b[1] - a[1]) };
}

export const duracaoDias = (c: Pick<RegistroPro, 'i' | 'f'>) => (c.f ? Math.round((dia(c.f) - dia(c.i)) / 86_400_000) + 1 : null);

/** Campanha ao vivo do motor (lista pública de /campanhas), na forma mínima que este módulo usa. */
export interface AoVivo {
  slug: string; tipo: string; origem: { id: string; nome: string } | null; destino: { id: string; nome: string } | null; bonus: number | null;
  todosOsParceiros: boolean; relampago: boolean; inicio: string; fim: string | null; fonte: { url: string }; vistaEm: string;
}

/**
 * Soma ao histórico curado as campanhas ao vivo do motor que começaram depois da última data do arquivo (o arquivo é refeito pela
 * redação; entre uma carga e outra, o mês corrente continua completo). Sem contra-ataque calculado para essas: o motor do radar mostra
 * no Studio. Fonte: o link da leitura do motor (blog), com o blog identificado pelo endereço.
 */
export function comAoVivo(base: { arq: ArquivoPro; lista: CampanhaPro[]; porId: Map<string, CampanhaPro> }, vivo: { campanhas: AoVivo[] } | null) {
  if (!vivo?.campanhas.length) return base;
  const corte = base.arq.campanhas.reduce((m, c) => (c.s[0]![2] > m ? c.s[0]![2] : m), '').slice(0, 10);
  const blogDe = (u: string): Blog | null => (/passageirodeprimeira/.test(u) ? 'pp' : /pontospravoar/.test(u) ? 'ppv' : /mestredasmilhas/.test(u) ? 'mm' : null);
  const novos: RegistroPro[] = [];
  const programas = { ...base.arq.programas };
  for (const v of vivo.campanhas) {
    const i = v.inicio.slice(0, 10);
    const blog = blogDe(v.fonte.url);
    if (i <= corte || !blog || !(TIPOS_PRO as readonly string[]).includes(v.tipo)) continue;
    for (const p of [v.origem, v.destino]) if (p && !programas[p.id]) programas[p.id] = { nome: p.nome, papel: 'other', grupo: null };
    novos.push({
      id: `v-${v.slug}`, t: v.tipo as TipoPro, o: v.origem?.id ?? null, d: v.destino?.id ?? null, p: v.bonus, pk: v.bonus !== null ? 'bonus' : null,
      i, if: 'pub', f: v.fim ? v.fim.slice(0, 10) : null, tod: v.todosOsParceiros || undefined, rel: v.relampago || undefined,
      s: [[blog, v.fonte.url, v.vistaEm.slice(0, 16)]],
    });
  }
  if (!novos.length) return base;
  return montar({ ...base.arq, programas, campanhas: [...base.arq.campanhas, ...novos] });
}

/** Histórico curado no formato dos produtos do Intelligence (pares, médias), para somar ao motor nas rotas do portal. */
export async function historicoParaProdutos(agora: Date): Promise<StoredCampaign[]> {
  if (process.env.LN_HISTORICO_CURADO === 'off') return []; // desliga sem deploy de código (e isola testes de dados fixos)
  const { arq } = await carregarPro();
  return historicoParaStored(arq as unknown as ArquivoHistorico, agora.toISOString());
}

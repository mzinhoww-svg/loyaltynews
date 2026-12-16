// LN 2027, Fase 1 (DP-139): regras puras da base de programas, usadas pelo Studio, pela API e pelo portal.
// Sem acesso a banco: tudo aqui é testável sem servidor (lib/ln/programas.test.ts).

export const TIPOS_PROGRAMA = ['aerea', 'banco', 'coalizao', 'varejo', 'cashback', 'hotelaria', 'cartao', 'outro'] as const;
export type TipoPrograma = (typeof TIPOS_PROGRAMA)[number];
export const ROTULO_TIPO: Record<TipoPrograma, string> = {
  aerea: 'Aérea', banco: 'Banco', coalizao: 'Coalizão', varejo: 'Varejo', cashback: 'Cashback', hotelaria: 'Hotelaria', cartao: 'Cartão', outro: 'Outro',
};

export const STATUS_EDITORIAL = ['rascunho', 'em_revisao', 'publicado', 'despublicado'] as const;
export type StatusEditorial = (typeof STATUS_EDITORIAL)[number];
export const ROTULO_STATUS: Record<StatusEditorial, string> = { rascunho: 'Rascunho', em_revisao: 'Em revisão', publicado: 'Publicado', despublicado: 'Despublicado' };

export const BLOCOS = ['geral', 'clube', 'acumulo', 'resgate', 'parceiros', 'validade', 'observacoes'] as const;
export type Bloco = (typeof BLOCOS)[number];
export const ROTULO_BLOCO: Record<Bloco, string> = {
  geral: 'Geral', clube: 'Clube', acumulo: 'Acúmulo', resgate: 'Resgate', parceiros: 'Parceiros', validade: 'Validade', observacoes: 'Observações',
};

export const CATEGORIAS_MUDANCA = ['regras', 'parceiros', 'clube', 'validade', 'nome_marca', 'outro'] as const;
export type CategoriaMudanca = (typeof CATEGORIAS_MUDANCA)[number];
export const ROTULO_CATEGORIA: Record<CategoriaMudanca, string> = {
  regras: 'Regras', parceiros: 'Parceiros', clube: 'Clube', validade: 'Validade', nome_marca: 'Nome ou marca', outro: 'Outro',
};

/** Campos editoriais de um programa (colunas de trabalho). */
export interface ConteudoPrograma {
  name: string;
  kind: TipoPrograma;
  company: string | null;
  website: string | null;
  summary: string | null;
  hasClub: boolean | null;
  clubName: string | null;
  tiers: string[];
  transferPartners: string[];
  earnRules: string | null;
  redeemRules: string | null;
  pointsValidity: string | null;
  notes: string | null;
}

export const CAMPOS_DO_BLOCO: Record<Bloco, (keyof ConteudoPrograma)[]> = {
  geral: ['company', 'website', 'summary'],
  clube: ['hasClub', 'clubName', 'tiers'],
  acumulo: ['earnRules'],
  resgate: ['redeemRules'],
  parceiros: ['transferPartners'],
  validade: ['pointsValidity'],
  observacoes: ['notes'],
};

const preenchido = (v: unknown): boolean =>
  v !== null && v !== undefined && (typeof v === 'boolean' || (Array.isArray(v) ? v.length > 0 : String(v).trim() !== ''));

/** Blocos com algum dado factual preenchido (nome e tipo não contam: identificam o programa). */
export function blocosPreenchidos(p: ConteudoPrograma): Bloco[] {
  return BLOCOS.filter((b) => CAMPOS_DO_BLOCO[b].some((c) => preenchido(p[c])));
}

/** Blocos preenchidos sem nenhuma fonte ligada: impedem "Enviar para revisão" e a publicação. */
export function blocosSemFonte(p: ConteudoPrograma, fontesPorBloco: Partial<Record<Bloco, unknown[]>>): Bloco[] {
  return blocosPreenchidos(p).filter((b) => !(fontesPorBloco[b]?.length));
}

export const MENSAGEM_SEM_FONTE = (blocos: Bloco[]) =>
  `Faltam fontes em: ${blocos.map((b) => ROTULO_BLOCO[b]).join(', ')}. Adicione o link oficial de cada bloco antes de enviar para revisão.`;

// ---------------------------------------------------------------------------
// Fluxo editorial
// ---------------------------------------------------------------------------

export type Permissoes = { transition: boolean; publish: boolean; update: boolean };
export type Transicao = { de: StatusEditorial; para: StatusEditorial; exige: keyof Permissoes; comentario?: 'obrigatorio' };

/** Transições permitidas. "Editar um publicado" não é transição: muda as colunas de trabalho e o status vai a rascunho, a foto segue no ar. */
export const TRANSICOES: Transicao[] = [
  { de: 'rascunho', para: 'em_revisao', exige: 'transition' },
  { de: 'em_revisao', para: 'rascunho', exige: 'publish', comentario: 'obrigatorio' },
  { de: 'em_revisao', para: 'publicado', exige: 'publish' },
  { de: 'rascunho', para: 'publicado', exige: 'publish' },
  { de: 'publicado', para: 'despublicado', exige: 'publish' },
  { de: 'despublicado', para: 'rascunho', exige: 'update' },
];

export type ResultadoTransicao = { ok: true } | { ok: false; motivo: string };

export function podeTransitar(
  de: StatusEditorial,
  para: StatusEditorial,
  perm: Permissoes,
  ctx: { semFonte: Bloco[]; comentario?: string | null; exemplo?: boolean },
): ResultadoTransicao {
  const t = TRANSICOES.find((x) => x.de === de && x.para === para);
  if (!t) return { ok: false, motivo: `Não dá para passar de ${ROTULO_STATUS[de]} para ${ROTULO_STATUS[para]}.` };
  if (!perm[t.exige]) return { ok: false, motivo: para === 'publicado' || para === 'despublicado' || (de === 'em_revisao' && para === 'rascunho') ? 'Só a chefia de redação publica, despublica ou devolve.' : 'Seu papel não permite esta ação.' };
  if (t.comentario === 'obrigatorio' && !(ctx.comentario ?? '').trim()) return { ok: false, motivo: 'Escreva o que precisa mudar para devolver ao redator.' };
  if ((para === 'em_revisao' || para === 'publicado') && ctx.semFonte.length) return { ok: false, motivo: MENSAGEM_SEM_FONTE(ctx.semFonte) };
  if (para === 'publicado' && ctx.exemplo) return { ok: false, motivo: 'Registro de exemplo nunca é publicado.' };
  return { ok: true };
}

/** Diferença campo a campo entre duas versões (para o histórico). */
export function diffConteudo(antes: Partial<ConteudoPrograma>, depois: Partial<ConteudoPrograma>): Record<string, { antes: unknown; depois: unknown }> {
  const out: Record<string, { antes: unknown; depois: unknown }> = {};
  for (const k of new Set([...Object.keys(antes), ...Object.keys(depois)]) as Set<keyof ConteudoPrograma>) {
    const a = antes[k] ?? null;
    const d = depois[k] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(d)) out[k] = { antes: a, depois: d };
  }
  return out;
}

export const DIAS_DESATUALIZADO = 90;
export function desatualizado(verificadoEm: string | Date | null | undefined, agora: Date): boolean {
  if (!verificadoEm) return true;
  return agora.getTime() - new Date(verificadoEm).getTime() > DIAS_DESATUALIZADO * 86_400_000;
}

// ---------------------------------------------------------------------------
// Versão pública (foto gravada ao publicar)
// ---------------------------------------------------------------------------

export interface FontePublica { url: string; titulo: string; verificadoEm: string }
export interface MarcaPublica { slug: string; nome: string; logo: string | null; logoNegativo: string | null }
export interface ProgramaPublico {
  slug: string;
  nome: string;
  tipo: TipoPrograma;
  empresa: string | null;
  site: string | null;
  resumo: string | null;
  temClube: boolean | null;
  nomeClube: string | null;
  niveis: string[];
  parceiros: { slug: string | null; nome: string }[];
  acumulo: string | null;
  resgate: string | null;
  validade: string | null;
  observacoes: string | null;
  marca: MarcaPublica | null;
  fontes: Partial<Record<Bloco, FontePublica[]>>;
  verificadoEm: string;
  publicadoEm: string;
}

export function fotoPublica(
  p: ConteudoPrograma & { slug: string },
  extra: { marca: MarcaPublica | null; parceiros: { slug: string | null; nome: string }[]; fontes: Partial<Record<Bloco, FontePublica[]>>; verificadoEm: string; publicadoEm: string },
): ProgramaPublico {
  return {
    slug: p.slug, nome: p.name, tipo: p.kind, empresa: p.company, site: p.website, resumo: p.summary, temClube: p.hasClub, nomeClube: p.clubName,
    niveis: p.tiers, parceiros: extra.parceiros, acumulo: p.earnRules, resgate: p.redeemRules, validade: p.pointsValidity, observacoes: p.notes,
    marca: extra.marca, fontes: extra.fontes, verificadoEm: extra.verificadoEm, publicadoEm: extra.publicadoEm,
  };
}

// ---------------------------------------------------------------------------
// Busca, filtros e ordenação (portal)
// ---------------------------------------------------------------------------

export const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function distancia1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, erros = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++erros > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return erros + (a.length - i) + (b.length - j) <= 1;
}

/** Busca sem acento e tolerante a um erro de digitação por palavra (palavras de 4+ letras). */
export function casaBusca(texto: string, q: string): boolean {
  const alvo = normalizar(texto);
  const palavras = alvo.split(' ');
  return normalizar(q).split(' ').filter(Boolean).every((t) =>
    alvo.includes(t) || (t.length >= 4 && palavras.some((p) => distancia1(p.slice(0, t.length + 1), t) || distancia1(p, t))));
}

export const ORDENS = ['az', 'recentes', 'campanhas'] as const;
export type Ordem = (typeof ORDENS)[number];
export const ROTULO_ORDEM: Record<Ordem, string> = { az: 'A a Z', recentes: 'Atualizados há menos tempo', campanhas: 'Com mais campanhas' };

export interface FiltrosProgramas { tipo: TipoPrograma | null; clube: boolean; q: string; ordem: Ordem }

export function lerFiltros(sp: Record<string, string | string[] | undefined>): FiltrosProgramas {
  const um = (k: string) => { const v = sp[k]; return Array.isArray(v) ? v[0] : v; };
  const tipo = um('tipo');
  const ordem = um('ordem');
  return {
    tipo: (TIPOS_PROGRAMA as readonly string[]).includes(tipo ?? '') ? (tipo as TipoPrograma) : null,
    clube: um('clube') === '1',
    q: (um('q') ?? '').slice(0, 60),
    ordem: (ORDENS as readonly string[]).includes(ordem ?? '') ? (ordem as Ordem) : 'az',
  };
}

export function urlFiltros(f: Partial<FiltrosProgramas>, base = '/programas'): string {
  const sp = new URLSearchParams();
  if (f.tipo) sp.set('tipo', f.tipo);
  if (f.clube) sp.set('clube', '1');
  if (f.q) sp.set('q', f.q);
  if (f.ordem && f.ordem !== 'az') sp.set('ordem', f.ordem);
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}

export function filtrarProgramas<T extends Pick<ProgramaPublico, 'nome' | 'tipo' | 'temClube' | 'empresa' | 'verificadoEm'> & { campanhasAtivas?: number }>(lista: T[], f: FiltrosProgramas): T[] {
  const r = lista.filter((p) => (!f.tipo || p.tipo === f.tipo) && (!f.clube || p.temClube === true) && (!f.q || casaBusca(`${p.nome} ${p.empresa ?? ''}`, f.q)));
  const porNome = (a: T, b: T) => a.nome.localeCompare(b.nome, 'pt-BR');
  if (f.ordem === 'recentes') return r.sort((a, b) => b.verificadoEm.localeCompare(a.verificadoEm) || porNome(a, b));
  if (f.ordem === 'campanhas') return r.sort((a, b) => (b.campanhasAtivas ?? 0) - (a.campanhasAtivas ?? 0) || porNome(a, b));
  return r.sort(porNome);
}

// ---------------------------------------------------------------------------
// Comparação
// ---------------------------------------------------------------------------

export const MAX_COMPARAR = 4;
export const NAO_INFORMADO = 'Não informado';

export function lerComparar(v: string | string[] | undefined): string[] {
  const bruto = (Array.isArray(v) ? v.join(',') : v ?? '').split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s));
  return [...new Set(bruto)].slice(0, MAX_COMPARAR);
}

export interface LinhaComparacao { secao: string; rotulo: string; valores: string[]; difere: boolean }

const sn = (b: boolean | null) => (b === null ? NAO_INFORMADO : b ? 'Sim' : 'Não');
const txt = (v: string | null | undefined) => (v && v.trim() ? v.trim() : NAO_INFORMADO);
const lista = (v: string[]) => (v.length ? v.join(', ') : NAO_INFORMADO);

export function montarComparacao(ps: ProgramaPublico[]): LinhaComparacao[] {
  const linhas: [string, string, (p: ProgramaPublico) => string][] = [
    ['Geral', 'Tipo', (p) => ROTULO_TIPO[p.tipo]],
    ['Geral', 'Empresa', (p) => txt(p.empresa)],
    ['Clube', 'Tem clube', (p) => sn(p.temClube)],
    ['Clube', 'Nome do clube', (p) => txt(p.nomeClube)],
    ['Clube', 'Níveis', (p) => lista(p.niveis)],
    ['Acúmulo', 'Regras de acúmulo', (p) => txt(p.acumulo)],
    ['Resgate', 'Regras de resgate', (p) => txt(p.resgate)],
    ['Parceiros', 'Transfere para', (p) => lista(p.parceiros.map((x) => x.nome))],
    ['Validade', 'Validade dos pontos', (p) => txt(p.validade)],
  ];
  return linhas.map(([secao, rotulo, f]) => {
    const valores = ps.map(f);
    return { secao, rotulo, valores, difere: new Set(valores).size > 1 };
  });
}

/** "Atualizado em" no fuso de São Paulo, por extenso curto (16 dez 2026). */
export function dataCurta(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)).replace(/\./g, '').replace(/ de /g, ' ');
}

/** Slug a partir de um nome (sem acento, minúsculas, hífen). */
export const slugDe = (nome: string) => normalizar(nome).replace(/ /g, '-').slice(0, 60).replace(/-+$/, '');

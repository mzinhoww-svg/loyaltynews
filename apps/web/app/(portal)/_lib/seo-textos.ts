// Textos e regras de busca do portal (spec seo_playbook): títulos, textos das páginas de transferência e o que entra no índice.
// Tudo puro e tirado só dos dados da página: valor ausente some da frase, nunca vira palpite.
import type { Metadata } from 'next';
import type { ParDetalhe } from './campanhas';
import type { ParPublico } from '@/app/api/_lib/campanhas-publicas';
import { ritmoVale } from '@/lib/ln/ritmo-par';
import type { CampanhaPublica } from '@/lib/ln/campanhas';
import { diaSP } from './dia-sp';
import { SITE_NAME } from './site';
import { DESCRICAO_MAX, TITULO_MAX, descricaoSeo, primeiroQueCabe } from './corte-texto';


/** `<title>` com o nome do site só quando cabe; título longo vai sozinho (o nome do site já aparece no resultado). */
export function tituloSeo(titulo: string): NonNullable<Metadata['title']> {
  const comMarca = `${titulo} | ${SITE_NAME}`;
  return { absolute: comMarca.length <= TITULO_MAX ? comMarca : titulo };
}

/** Nome do programa como se busca (o nome completo da base traz parênteses e barras). */
const NOME_CURTO: Readonly<Record<string, string>> = { itau: 'Itaú', caixa: 'Caixa', nubank: 'Nubank', azul: 'Azul', inter: 'Inter', c6: 'C6 Bank', btg: 'BTG' };
export const nomeCurto = (p: { id: string; nome: string } | null): string | null => (p ? NOME_CURTO[p.id] ?? p.nome : null);

const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const dia = (iso: string) => diaSP(iso).split('-').reverse().join('/');
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesPorExtenso = (iso: string) => { const [a, m] = diaSP(iso).split('-'); return `${MESES[Number(m) - 1]} de ${a}`; };
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ---------------------------------------------------------------- páginas de transferência (par)

/** Origem e destino pelo par (`livelo|smiles` da chave); origem `null` = todos os parceiros. */
export interface NomesDoPar { origem: string | null; destino: string }

export const tituloDoPar = ({ origem, destino }: NomesDoPar): string =>
  origem ? `Transferir pontos ${origem} para ${destino}: bônus e histórico` : `Bônus de transferência para ${destino}: todos os parceiros`;

/**
 * `<title>` da página do par, com o termo que o leitor digita ("transferência bonificada"). O H1 e os links seguem com `tituloDoPar`.
 */
export const tituloDeBuscaDoPar = ({ origem, destino }: NomesDoPar): string => {
  const base = origem ? `Transferência bonificada ${origem} para ${destino}` : `Transferência bonificada para ${destino} hoje`;
  return primeiroQueCabe(origem ? [`${base}: bônus hoje e histórico`, `${base}: bônus hoje`, base] : [`${base}: todos os parceiros`, base]);
};

/** Mínimo de campanhas da própria origem para a página ter dado que as outras do mesmo destino não têm. */
export const MIN_PROPRIAS = 3;
/**
 * Par que entra no índice: "todos os parceiros" (a página-mãe do destino) ou origem com 3+ campanhas próprias. Os demais só repetem o
 * histórico geral do destino. Resposta antiga (sem `proprias`) não tira ninguém do índice.
 */
export const parIndexavel = (p: { chave: string; slug?: string | null; proprias?: number }): boolean =>
  // sem endereço legível = chave técnica de outro tipo ou de programa não identificado: nunca no índice
  p.slug !== null && (p.chave.split('|')[1] === '*' || p.proprias === undefined || p.proprias >= MIN_PROPRIAS);

export interface TextosDoPar { titulo: string; descricao: string; abertura: string; perguntas: { p: string; r: string }[] }

/** Abertura e perguntas da página do par, só com os números que a própria página mostra. */
export function textosDoPar(d: ParDetalhe, n: NomesDoPar): TextosDoPar {
  const r = d.resumo;
  const rota = n.origem ? `de ${n.origem} para ${n.destino}` : `para ${n.destino}`;
  const vigente = d.campanhas.find((c) => c.situacao !== 'encerrada') ?? null;
  const ultima = d.campanhas.find((c) => c.situacao === 'encerrada') ?? null;
  const agora = vigente
    ? `Há transferência bonificada ${rota} no ar${vigente.bonus !== null ? `: bônus de até ${pct(vigente.bonus)}` : ''}${vigente.ate ? `, válido até ${dia(vigente.ate)}` : ''}.`
    : `Não há transferência bonificada ${rota} registrada no ar neste momento.`;
  const agoraCurto = vigente ? agora : `Sem transferência bonificada ${rota} no ar neste momento.`;
  const anterior = ultima ? `${vigente ? 'A campanha anterior' : 'A última campanha'} foi registrada em ${dia(ultima.vistaEm)}${ultima.bonus !== null ? `, com até ${pct(ultima.bonus)}` : ''}${ultima.todosOsParceiros && n.origem ? ' para todos os parceiros' : ''}.` : null;
  const media = r && r.campanhas12m > 0
    ? r.campanhas12m === 1 ? `Em 12 meses foi registrada 1 campanha${r.maximo12m !== null ? `, com bônus de até ${pct(r.maximo12m)}` : ''}.`
      : `Em 12 meses foram ${plural(r.campanhas12m, 'campanha', 'campanhas')}${r.media12m !== null ? `, com bônus médio de ${pct(r.media12m)}` : ''}${r.maximo12m !== null ? ` e máximo de ${pct(r.maximo12m)}` : ''}.` : null;
  const volta = r && ritmoVale(r) ? `Uma campanha nova costuma aparecer a cada ${plural(r.intervaloDias, 'dia', 'dias')}.` : null;
  const junta = (...xs: (string | null)[]) => xs.filter(Boolean).join(' ');
  const perguntas = [
    { p: `Tem bônus ${rota} hoje?`, r: junta(agora, anterior) },
    // só com campanha no ar: sem ela, o veredito repete a primeira resposta
    ...(vigente && r && r.veredito.estado !== 'aprendendo' ? [{ p: `Vale a pena transferir ${rota} agora?`, r: r.veredito.frase }] : []),
    ...(media ? [{ p: `Qual é o bônus médio ${rota}?`, r: junta(media, r?.campanhasTotal && r.desde && r.mediaTotal != null ? `No histórico desde ${mesPorExtenso(r.desde)}, a média é de ${pct(r.mediaTotal)} em ${plural(r.campanhasTotal, 'campanha', 'campanhas')}.` : null) }] : []),
    ...(volta ? [{ p: 'Quando costuma voltar?', r: junta(volta, r?.diasDesdeUltima === 0 ? 'A mais recente começou hoje.' : r?.diasDesdeUltima != null ? `A mais recente começou há ${plural(r.diasDesdeUltima, 'dia', 'dias')}.` : null, 'É uma média do histórico, não uma promessa do programa.') }] : []),
  ];
  return { titulo: tituloDoPar(n), descricao: descricaoSeo(primeiroQueCabe([junta(agora, media), junta(agoraCurto, media), agoraCurto], DESCRICAO_MAX), anterior ?? ''), abertura: junta(agora, anterior, media, volta), perguntas };
}

/** Nomes do par a partir do rótulo e da chave: a chave manda; o rótulo só completa programa fora do cadastro. */
export function nomesDoPar(d: Pick<ParDetalhe, 'chave' | 'rotulo'>): NomesDoPar {
  const [, o = '', t = ''] = d.chave.split('|');
  const [ro = '', rd = ''] = d.rotulo.replace(/^Transferência:\s*/, '').split(/\s*(?:→|->)\s*/);
  return { origem: o === '*' ? null : nomeCurto({ id: o, nome: ro || o }), destino: nomeCurto({ id: t, nome: rd || t })! };
}

// ---------------------------------------------------------------- campanhas

/**
 * Título da campanha com mês e ano do início: a mesma combinação volta várias vezes por ano com o mesmo nome. Se outra do mesmo mês
 * (`irmas`, a lista de campanhas) ficaria com o título igual, entra o dia de início.
 * Desvio da arquitetura: ela previa o tipo da oferta em `tituloDoPar`, mas os títulos repetidos eram destas campanhas, do mesmo tipo.
 */
export function tituloCampanha(c: Pick<CampanhaPublica, 'titulo' | 'inicio'>, irmas: readonly Pick<CampanhaPublica, 'titulo' | 'inicio'>[] = []): string {
  const mes = mesPorExtenso(c.inicio);
  const repetiria = irmas.some((x) => x.titulo === c.titulo && x.inicio !== c.inicio && mesPorExtenso(x.inicio) === mes);
  const quando = repetiria ? [`início em ${dia(c.inicio)}`, dia(c.inicio)] : [mes, `${mes.slice(0, 3)}/${mes.slice(-4)}`];
  // "Itaú (Pontos Itaú / Iupp)" vira "Itaú" só quando o nome inteiro não cabe; o bônus e a data nunca saem
  const semParenteses = c.titulo.replace(/ \([^)]+\)/g, '');
  return primeiroQueCabe([c.titulo, semParenteses, semParenteses.replace(/ com até ([\d.,]+%) de bônus$/, ', até $1')].flatMap((t) => quando.map((q) => `${t} (${q})`)));
}

/**
 * Campanhas no índice. Padrão: todas (LN 2027, Fase 2: o histórico tem valor de busca). Com LN_SEO_CAMPANHAS_REPETIDAS=noindex, das
 * encerradas só a mais recente de cada combinação fica; ativas e próximas sempre ficam.
 */
export const agruparRepetidas = (env: Record<string, string | undefined> = process.env): boolean => env.LN_SEO_CAMPANHAS_REPETIDAS === 'noindex';
type ParaIndice = Pick<CampanhaPublica, 'slug' | 'chave' | 'inicio' | 'status'>;
const maisNova = (a: ParaIndice, b: ParaIndice) => b.inicio.localeCompare(a.inicio) || b.slug.localeCompare(a.slug);
export function campanhasNoIndice<T extends ParaIndice>(lista: readonly T[], agrupar = agruparRepetidas()): T[] {
  if (!agrupar) return [...lista];
  const topo = new Map<string, T>();
  for (const c of lista) { const t = topo.get(c.chave); if (!t || maisNova(c, t) < 0) topo.set(c.chave, c); }
  return lista.filter((c) => c.status !== 'encerrada' || topo.get(c.chave)?.slug === c.slug);
}

/** Pares do sitemap. */
export const paresNoIndice = (pares: readonly ParPublico[]): ParPublico[] => pares.filter(parIndexavel);

import { createHash } from 'node:crypto';
import { OG_CARD } from './og-card';

/**
 * Card de compartilhamento das páginas de dados (campanha, evento, par, programa e indicador), 1200×630.
 * Função pura, como og-card.ts: decide texto, tamanho e quebra antes de desenhar. Nome longo encolhe e quebra; nunca leva reticências.
 */
export const TIPOS_OG = ['campanha', 'evento', 'par', 'programa', 'indicador'] as const;
export type TipoOg = (typeof TIPOS_OG)[number];
export const ehTipoOg = (t: string): t is TipoOg => (TIPOS_OG as readonly string[]).includes(t);

export interface DadosOg {
  /** O que a página é: "Transferência bonificada", "Evento". */
  rotulo: string;
  titulo: string;
  /** Situação mostrada na página. `viva: false` (encerrada, cancelada, sem bônus) tira o destaque do card inteiro. */
  situacao: { texto: string; viva: boolean } | null;
  numero: { antes?: string; valor: string; depois: string } | null;
  /** Período, local ou empresa. Datas sempre com ano: a rede social guarda a imagem por meses. */
  detalhe: string | null;
  /** Seção do site, no rodapé. */
  secao: string;
}

/** Muda junto com o desenho do card, para a rede social buscar a imagem de novo. */
const VERSAO_DO_DESENHO = 1;

/** Entra no endereço da imagem (`?v=`): o que aparece no card mudou, o endereço muda. */
export const versaoOg = (d: DadosOg): string =>
  createHash('sha256').update(JSON.stringify([VERSAO_DO_DESENHO, d.rotulo, d.titulo, d.situacao?.texto, d.situacao?.viva, d.numero?.antes, d.numero?.valor, d.numero?.depois, d.detalhe, d.secao])).digest('hex').slice(0, 8);

/** Caracteres que a Inter do card tem. Fora deles o gerador buscaria outra fonte na internet a cada imagem. */
const FORA_DA_FONTE = /[^\u0020-\u007e\u00a0-\u00ac\u00ae-\u00ff\u0131\u0152\u0153\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u20ac\u2122]/g;
const SEM_DECOMPOSICAO: Readonly<Record<string, string>> = { 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', '→': '>', '\u2010': '-', '\u2011': '-', '\u2212': '-' };
export function textoSeguro(t: string): string {
  return t.normalize('NFC')
    .replace(FORA_DA_FONTE, (c) => SEM_DECOMPOSICAO[c] ?? (/\s/.test(c) ? ' ' : c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(FORA_DA_FONTE, '')))
    .replace(/[^\S\u00a0]+/g, ' ').trim(); // o espaço que não quebra ("12 meses") fica
}

/** Largura do texto em Inter Bold, por classe de letra e arredondada para cima: o texto desenhado nunca passa dela. */
export function larguraEstimada(texto: string, corpo: number): number {
  let em = 0;
  for (const c of texto) {
    em += /[ijlIìíîï\s]/.test(c) ? 0.33 : /[rt.,:;!'|¡·()[\]/\\`´¸]/.test(c) ? 0.41 : /[aceksxz\-*"?àáâãäåçèéêëJL7]/.test(c) ? 0.6
      : /[mwMW%@Ææ©®™¼½¾…—Œœ]/.test(c) ? 1.05 : /[A-ZÀ-Þ&+<=>~¤]/.test(c) ? 0.8 : 0.7;
  }
  return em * corpo;
}

/** Quebra por largura; palavra maior que a linha é partida (endereço ou nome sem espaço), nunca cortada. */
export function quebrar(texto: string, corpo: number, largura: number): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(' ').filter(Boolean)) {
    const proxima = atual ? `${atual} ${palavra}` : palavra;
    if (larguraEstimada(proxima, corpo) <= largura) { atual = proxima; continue; }
    if (atual) linhas.push(atual);
    atual = '';
    for (const letra of palavra) {
      if (larguraEstimada(atual + letra, corpo) > largura) { linhas.push(atual); atual = ''; }
      atual += letra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

interface Bloco { linhas: string[]; corpo: number; altura: number }
/** Maior corpo em que o texto cabe em `maxLinhas` e em `alturaMax`; `null` = não cabe nem no mínimo. */
function encaixar(texto: string, largura: number, o: { max: number; min: number; maxLinhas: number; alturaMax: number; inteiro?: boolean }): Bloco | null {
  for (let corpo = o.max; corpo >= o.min; corpo -= 2) {
    const linhas = quebrar(texto, corpo, largura);
    const altura = Math.round(corpo * 1.16);
    // palavra partida só no corpo mínimo: antes disso, encolher resolve
    const partida = linhas.join(' ') !== texto;
    if (linhas.length <= o.maxLinhas && linhas.length * altura <= o.alturaMax && (!partida || (!o.inteiro && corpo - 2 < o.min))) return { linhas, corpo, altura };
  }
  return null;
}

export const OG_CAIXA = { largura: 344, respiro: 24, vao: 56, espacoRotulo: 2.5 } as const;

export interface PlanoOgPagina {
  rotulo: string;
  corpoRotulo: number;
  secao: string;
  viva: boolean;
  situacao: string | null;
  titulo: Bloco;
  detalhe: Bloco | null;
  numero: { antes: string | null; valor: string; corpoValor: number; depois: Bloco } | null;
}

/** Lança erro quando o nome não cabe nem no corpo mínimo; a rota devolve a imagem padrão. */
export function planejarOgPagina(d: DadosOg): PlanoOgPagina {
  const util = OG_CARD.width - OG_CARD.padding * 2;
  const texto = d.numero ? util - OG_CAIXA.largura - OG_CAIXA.vao : util;
  const titulo = encaixar(textoSeguro(d.titulo), texto, { max: 72, min: 30, maxLinhas: 7, alturaMax: 250 });
  if (!titulo?.linhas.length) throw new Error('nome não cabe no card de compartilhamento');
  const detalheTexto = d.detalhe ? textoSeguro(d.detalhe) : '';
  // uma linha de preferência; detalhe que não cabe em 3 sai inteiro: o card não corta informação ao meio
  const detalhe = detalheTexto ? encaixar(detalheTexto, texto, { max: 30, min: 24, maxLinhas: 1, alturaMax: 70, inteiro: true }) ?? encaixar(detalheTexto, texto, { max: 28, min: 20, maxLinhas: 3, alturaMax: 72, inteiro: true }) : null;
  const caixa = OG_CAIXA.largura - OG_CAIXA.respiro * 2;
  let numero: PlanoOgPagina['numero'] = null;
  if (d.numero) {
    const valor = textoSeguro(d.numero.valor);
    let corpoValor = 124;
    while (corpoValor > 40 && larguraEstimada(valor, corpoValor) > caixa) corpoValor -= 2;
    const depois = encaixar(textoSeguro(d.numero.depois), caixa, { max: 28, min: 20, maxLinhas: 3, alturaMax: 100 });
    if (larguraEstimada(valor, corpoValor) > caixa || !depois) throw new Error('número não cabe no card de compartilhamento');
    numero = { antes: d.numero.antes ? textoSeguro(d.numero.antes) : null, valor, corpoValor, depois };
  }
  const rotulo = textoSeguro(d.rotulo).toLocaleUpperCase('pt-BR');
  let corpoRotulo = 24;
  while (corpoRotulo > 14 && larguraEstimada(rotulo, corpoRotulo) + rotulo.length * OG_CAIXA.espacoRotulo > texto + OG_CAIXA.vao / 2) corpoRotulo--;
  return { rotulo, corpoRotulo, secao: textoSeguro(d.secao), viva: d.situacao?.viva ?? true, situacao: d.situacao ? textoSeguro(d.situacao.texto).toLocaleUpperCase('pt-BR') : null, titulo, detalhe, numero };
}

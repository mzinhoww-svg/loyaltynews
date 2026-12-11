// Formato da matéria (pedido do dono em 11/12/2026: "todas as notícias têm 2 min de leitura"). Até aqui toda matéria tinha a mesma meta
// fixa de 250 a 450 palavras (DP-128), o que dá 2 min em quase todas. Agora o formato sai do MATERIAL disponível, de forma determinística:
// pouca evidência vira nota curta; evidência longa ou de mais de uma fonte vira explicativa; várias fontes com muito material viram especial.
// O tamanho nunca vem de enchimento: o modelo escreve menos que a meta quando a evidência não sustenta, e o piso do gate (BODY_MIN_WORDS)
// continua o mesmo.
import type { Evidence } from '../types';

export type Formato = 'nota' | 'noticia' | 'explicativa' | 'especial';

export interface FormatoSpec {
  nome: Formato;
  /** Meta de palavras do corpo [mín, máx]. */
  palavras: readonly [number, number];
  paragrafos: readonly [number, number];
  /** Intertítulos ("## ...", parágrafo próprio): quantos, no mínimo. */
  intertitulos: number;
  /** Caracteres de cada evidência enviados ao modelo. */
  evidenciaChars: number;
  /** Teto de saída da redação (tokens): reserva de orçamento. */
  maxTokens: number;
  estrutura: string;
}

export const FORMATOS: Record<Formato, FormatoSpec> = {
  nota: {
    nome: 'nota', palavras: [180, 300], paragrafos: [3, 4], intertitulos: 0, evidenciaChars: 6000, maxTokens: 2500,
    estrutura: 'Nota curta e direta: o fato, a quem se aplica e o detalhe prático mais importante. Sem intertítulos.',
  },
  noticia: {
    nome: 'noticia', palavras: [350, 600], paragrafos: [5, 8], intertitulos: 0, evidenciaChars: 8000, maxTokens: 4000,
    estrutura: 'Notícia completa: fato principal; contexto (o que existia antes, a quem se aplica); regras, prazos, condições e valores que a evidência traz; o que muda para quem participa, se a evidência disser; o que ainda não foi informado. Intertítulo só se ajudar a leitura.',
  },
  explicativa: {
    nome: 'explicativa', palavras: [800, 1200], paragrafos: [9, 14], intertitulos: 2, evidenciaChars: 12000, maxTokens: 7000,
    estrutura: 'Matéria explicativa: abre com o fato e por que ele importa para quem acumula ou usa pontos, depois seções com intertítulos (ex.: "## Como funciona", "## Quem pode participar", "## Prazos e condições", "## O que ainda não foi informado"), cada seção com o que as evidências trazem, explicando cada termo de nicho na primeira vez.',
  },
  especial: {
    nome: 'especial', palavras: [1600, 2200], paragrafos: [15, 24], intertitulos: 4, evidenciaChars: 15000, maxTokens: 11000,
    estrutura: 'Especial: matéria de fundo que junta o que as várias fontes trazem. Abertura forte com o fato central; depois seções com intertítulos que cubram o anúncio, o histórico que as evidências contam, as regras em detalhe, o que cada fonte acrescenta, o impacto para o consumidor e para o mercado quando a evidência disser, e o que segue em aberto. Cada seção traz informação nova; nada se repete.',
  },
};

const wordsOf = (t: string): number => t.split(/\s+/).filter(Boolean).length;
/** Palavras de material útil por evidência (até 2.500 por evidência, para um texto enorme não decidir sozinho). */
const usefulWords = (e: Evidence): number => Math.min(2500, wordsOf(e.text));

export function escolherFormato(evidences: readonly Evidence[]): FormatoSpec {
  const total = evidences.reduce((n, e) => n + usefulWords(e), 0);
  const fontes = new Set(evidences.map((e) => e.sourceId)).size;
  const maior = evidences.reduce((n, e) => Math.max(n, usefulWords(e)), 0);
  if (total >= 2600 && evidences.length >= 3 && fontes >= 2) return FORMATOS.especial;
  if (total >= 1100 && (evidences.length >= 2 || maior >= 1100)) return FORMATOS.explicativa;
  if (total < 350) return FORMATOS.nota;
  return FORMATOS.noticia;
}

/** O que vai na entrada da redação: o modelo segue isto em vez de uma meta fixa. */
export function formatoParaEntrada(f: FormatoSpec, evidences?: readonly Evidence[]) {
  return { nome: f.nome, palavras: evidences ? metaDePalavras(f, evidences) : f.palavras, paragrafos: f.paragrafos, intertitulosMinimos: f.intertitulos, estrutura: f.estrutura };
}

/**
 * Meta de palavras limitada ao material (11/12/2026): a matéria não pede mais palavras do que as evidências somam. Uma fonte de 400
 * palavras vira notícia de 350 a 400, não de até 600, para o modelo não encher com o que a fonte não diz (o que a checagem barra).
 */
export function metaDePalavras(f: FormatoSpec, evidences: readonly Evidence[]): readonly [number, number] {
  const total = evidences.reduce((n, e) => n + usefulWords(e), 0);
  const max = Math.min(f.palavras[1], Math.max(f.palavras[0], total));
  return [Math.min(f.palavras[0], max), max];
}

/** Teto de saída da redação pelo formato que veio na entrada (sem formato: o padrão antigo). */
export function draftMaxTokens(input: unknown, padrao: number): number {
  const f = typeof input === 'object' && input !== null ? (input as Record<string, unknown>)['formato'] : null;
  const nome = typeof f === 'object' && f !== null ? (f as Record<string, unknown>)['nome'] : null;
  return typeof nome === 'string' && nome in FORMATOS ? Math.max(padrao, FORMATOS[nome as Formato].maxTokens) : padrao;
}

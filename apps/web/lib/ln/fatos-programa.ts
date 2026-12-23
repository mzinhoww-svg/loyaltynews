// Fatos curtos do cartão de programa (/programas). Módulo puro: cada fato sai identificado, nunca reconhecido pela posição na lista.
import type { ProgramaPublico } from './programas';

/** Abreviações cujo ponto não termina a frase, mesmo seguidas de maiúscula ("Sr. João", "ex. Smiles"). */
const ABREVIACAO = /(?:^|[\s(])(?:sr|sra|srs|sras|dr|dra|prof|profa|ex|p\. ?ex|etc|obs|art|arts|inc|nº|n|no|núm|núms|tel|av|aprox|máx|mín|cia|ltda|vs|\p{Lu})\.$/iu;

/** Primeira frase completa, nunca cortada no meio, e se sobrou texto depois dela. Na dúvida, mantém mais texto em vez de cortar. */
export function primeiraFrase(texto: string): { frase: string; temMais: boolean } {
  const t = texto.trim();
  for (const m of t.matchAll(/[.!?](?=\s+["“(]?\p{Lu})/gu)) {
    const frase = t.slice(0, m.index + 1);
    if (!ABREVIACAO.test(frase)) return { frase, temMais: true };
  }
  return { frase: t, temMais: false };
}

export interface FatosDoPrograma {
  clube: string | null;
  transfere: string | null;
  /** Primeira frase da regra, sem o rótulo "Validade". */
  validade: string | null;
  /** A ficha traz mais do que a primeira frase (muitas vezes, a exceção). A tela precisa avisar. */
  validadeTemMais: boolean;
}

export const AVISO_VALIDADE = 'Regra completa na ficha.';

type Dados = Pick<ProgramaPublico, 'temClube' | 'nomeClube' | 'validade'> & { parceiros: readonly unknown[] };

export function fatosDoPrograma(p: Dados): FatosDoPrograma {
  const v = p.validade?.trim() ? primeiraFrase(p.validade) : null;
  const n = p.parceiros.length;
  return {
    clube: p.temClube === null ? null : p.temClube ? `Clube${p.nomeClube ? `: ${p.nomeClube}` : ''}` : 'Sem clube de assinatura',
    transfere: n ? `Transfere para ${n} ${n === 1 ? 'parceiro' : 'parceiros'}` : null,
    validade: v?.frase ?? null,
    validadeTemMais: v?.temMais ?? false,
  };
}

/** Os mesmos fatos em texto pronto, para o cartão que só aceita uma lista. Sem nenhum fato, o nome da empresa. */
export function listaDeFatos(p: Dados & Pick<ProgramaPublico, 'empresa'>): string[] {
  const f = fatosDoPrograma(p);
  const lista = [f.clube, f.transfere, f.validade && `Validade: ${f.validade}${f.validadeTemMais ? ` ${AVISO_VALIDADE}` : ''}`].filter((x): x is string => Boolean(x));
  return lista.length || !p.empresa ? lista : [p.empresa];
}

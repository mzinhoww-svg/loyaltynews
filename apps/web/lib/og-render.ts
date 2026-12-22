import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { ImageResponse } from 'next/og';
import { OG_CARD } from './og-card';

/**
 * Desenho dos cards de compartilhamento. Cada imagem ocupa o processo por uma fração de segundo e alguns MB; um robô pode pedir
 * centenas de uma vez. Por isso o limite vale para o processo inteiro (todas as rotas de card) e o excesso é recusado, não acumulado.
 */
export const MAX_SIMULTANEAS = 2;
export const MAX_FILA = 8;
/** PNGs guardados, de cerca de 30 KB cada: a mesma página compartilhada em várias redes é desenhada uma vez. */
export const MAX_GUARDADAS = 24;

export class FilaDeOgCheia extends Error {
  constructor() { super('fila de imagens de compartilhamento cheia'); this.name = 'FilaDeOgCheia'; }
}

interface Estado { emCurso: number; fila: (() => void)[]; prontas: Map<string, ArrayBuffer>; voos: Map<string, Promise<ArrayBuffer>> }
// No globalThis porque o Next empacota cada rota com a própria cópia do módulo (como em cache-leitura.ts).
const CHAVE_GLOBAL = Symbol.for('ln.og-render');
const estado = (): Estado => ((globalThis as { [CHAVE_GLOBAL]?: Estado })[CHAVE_GLOBAL] ??= { emCurso: 0, fila: [], prontas: new Map(), voos: new Map() });

/** Executa com uma das vagas de desenho; sem vaga, espera na fila; fila cheia, lança `FilaDeOgCheia`. */
export async function comVaga<T>(fazer: () => Promise<T>): Promise<T> {
  const e = estado();
  if (e.emCurso >= MAX_SIMULTANEAS) {
    if (e.fila.length >= MAX_FILA) throw new FilaDeOgCheia();
    await new Promise<void>((pronto) => e.fila.push(pronto)); // a vaga é passada adiante, sem voltar a ficar livre
  } else e.emCurso++;
  try {
    return await fazer();
  } finally {
    const proximo = e.fila.shift();
    if (proximo) proximo(); else e.emCurso--;
  }
}

/** Uma imagem por chave: pedido igual ao mesmo tempo espera o primeiro, e as últimas ficam guardadas. A chave leva a versão dos dados. */
export async function umaPorChave(chave: string, desenhar: () => Promise<ArrayBuffer>): Promise<ArrayBuffer> {
  const e = estado();
  const pronta = e.prontas.get(chave);
  if (pronta) {
    e.prontas.delete(chave);
    e.prontas.set(chave, pronta);
    return pronta;
  }
  const emCurso = e.voos.get(chave);
  if (emCurso) return emCurso;
  const voo = comVaga(desenhar).then((png) => {
    e.prontas.set(chave, png);
    while (e.prontas.size > MAX_GUARDADAS) e.prontas.delete(e.prontas.keys().next().value!);
    return png;
  }).finally(() => e.voos.delete(chave));
  e.voos.set(chave, voo);
  return voo;
}

/** Lê a Inter estática do pacote de marca; o start da Vertra roda na raiz do repo, o npm workspace em apps/web. */
function fonte(nome: string): Buffer {
  const raiz = process.cwd();
  const caminhos = [join(raiz, 'public', 'fonts', nome), join(raiz, 'apps', 'web', 'public', 'fonts', nome)];
  for (const caminho of caminhos) {
    // O Turbopack não precisa rastrear o projeto inteiro: os TTF vivem em public/, que é copiado para o deploy.
    if (existsSync(/* turbopackIgnore: true */ caminho)) return readFileSync(/* turbopackIgnore: true */ caminho);
  }
  throw new Error(`fonte de OG ausente: ${nome}`);
}

let fontes: { regular: Buffer; bold: Buffer } | null = null;

/** Card em PNG, pronto por inteiro: a falha aparece aqui, e não no meio de uma resposta 200 já começada. */
export async function desenharPng(card: ReactElement): Promise<ArrayBuffer> {
  fontes ??= { regular: fonte('inter-og-regular.ttf'), bold: fonte('inter-og-bold.ttf') };
  const png = await new ImageResponse(card, {
    width: OG_CARD.width,
    height: OG_CARD.height,
    fonts: [
      { name: 'Inter', data: fontes.regular, weight: 400, style: 'normal' },
      { name: 'Inter', data: fontes.bold, weight: 700, style: 'normal' },
    ],
  }).arrayBuffer();
  if (!png.byteLength) throw new Error('imagem de compartilhamento vazia');
  return png;
}

/** Imagem padrão da marca. Caminho relativo: atrás do proxy, a URL do pedido traz o endereço interno. */
export const irParaPadrao = (cache: string): Response => new Response(null, { status: 302, headers: { Location: '/og/padrao.png', 'Cache-Control': cache } });

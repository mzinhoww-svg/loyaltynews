import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// LN-0.09: contraste dos pares de tokens do estilo LN (styles/estilo-ln.css), nos temas claro e escuro.
// Texto: 7:1 (AAA, pedido do dono em 16/12: "o melhor contraste"). Texto grande, ícones, bordas de campo e foco: 3:1. Os valores vêm do próprio CSS (fonte única).
const css = readFileSync(resolve(__dirname, "../styles/estilo-ln.css"), "utf8");

function bloco(inicio: string): Record<string, string> {
  const i = css.indexOf(inicio);
  const corpo = css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
  const out: Record<string, string> = {};
  for (const [, k, v] of corpo.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[k!] = v!.toLowerCase();
  return out;
}
const claro = bloco("/* ============================== 1. Tokens");
const escuro = { ...claro, ...bloco("[data-estilo='ln'][data-theme='dark'] {\n  --fundo") };

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
export function contraste(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

const TEXTO: Array<[string, string]> = [
  ["tinta-1", "fundo"], ["tinta-1", "superficie"], ["tinta-1", "rebaixo"], ["tinta-1", "hover"], ["tinta-1", "acao-suave"],
  ["tinta-2", "superficie"], ["tinta-2", "fundo"], ["tinta-2", "rebaixo"],
  ["tinta-3", "superficie"], ["tinta-3", "fundo"], ["tinta-3", "rebaixo"],
  ["acao-texto", "acao"], ["acao-texto", "acao-hover"], ["acao", "superficie"], ["acao", "fundo"],
  ["ok", "ok-suave"], ["alerta", "alerta-suave"], ["erro", "erro-suave"], ["info", "info-suave"],
  ["pastel-sol-ink", "pastel-sol-soft"], ["pastel-lilas-ink", "pastel-lilas-soft"], ["pastel-azul-ink", "pastel-azul-soft"],
  ["ln-destaque-texto", "superficie"],
];
const GRANDE_E_ICONES: Array<[string, string]> = [["linha-forte", "superficie"], ["ln-foco", "superficie"], ["ln-foco", "fundo"], ["ci-acento", "superficie"]];

export const RESULTADO_CONTRASTE = (["claro", "escuro"] as const).flatMap((tema) => {
  const t = tema === "claro" ? claro : escuro;
  return [...TEXTO.map((p) => ({ tema, par: p, min: 7 })), ...GRANDE_E_ICONES.map((p) => ({ tema, par: p, min: 3 }))].map((r) => ({ ...r, razao: contraste(t[r.par[0]]!, t[r.par[1]]!) }));
});

describe("contraste AAA do texto e AA de ícones no estilo LN", () => {
  it("leu os tokens dos dois temas", () => {
    expect(Object.keys(claro).length).toBeGreaterThan(30);
    expect(escuro.fundo).toBe("#0d1211");
  });
  it.each(RESULTADO_CONTRASTE.map((r) => [`${r.tema}: ${r.par[0]} sobre ${r.par[1]} (mín. ${r.min})`, r] as const))("%s", (_n, r) => {
    expect(r.razao).toBeGreaterThanOrEqual(r.min);
  });
});

/**
 * Paleta da marca para a ilustração conceitual: cópia dos tokens `brandColors` de packages/ui (brandkit 2.0, "approved";
 * fonte: packages/ui/tokens/design.tokens.json, gerado em packages/ui/src/tokens/tokens.ts). Este pacote não depende de
 * @ln/ui; o teste `palette matches packages/ui tokens` confere que os valores continuam iguais aos do design system.
 */
export const ILLUSTRATION_PALETTE = {
  /** verde-petróleo, cor dominante do fundo */
  primary: '#153C3C',
  secondary: '#34877A',
  mint: '#DDEFE8',
  signal: '#A7DDC9',
  black: '#101C1C',
  white: '#FFFFFF',
} as const;

export type IllustrationPaletteKey = keyof typeof ILLUSTRATION_PALETTE;

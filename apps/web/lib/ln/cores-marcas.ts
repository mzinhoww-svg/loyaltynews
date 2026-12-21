// Cor de cada programa nas barras do calendário de /campanhas. Pedido do dono (17/12/2026): "pinte da cor da empresa" (Smiles laranja,
// LATAM coral, Azul azul, Esfera vermelho, Livelo roxo, Premmia verde e assim por diante). O texto sobre a barra é escolhido entre
// branco e quase preto pelo maior contraste; os testes exigem AA (4,5:1) em todas.

/** Cor de fundo por id do motor de campanhas (o mesmo id de origem/destino da API pública). */
export const COR_PROGRAMA: Record<string, string> = {
  smiles: '#F47920', // laranja Smiles
  latampass: '#E8475F', // coral LATAM
  azul: '#0A4DA2', // azul Azul Fidelidade
  esfera: '#D40F14', // vermelho Esfera
  livelo: '#7B1F7E', // roxo Livelo
  premmia: '#00853F', // verde Premmia
  itau: '#EC7000',
  c6: '#242424',
  caixa: '#005CA9',
  inter: '#FF7A00',
  sicredi: '#3FA110',
  all: '#1B1464',
  bradesco: '#CC092F',
  nubank: '#820AD1',
  santander: '#EC0000',
  btg: '#0D2A5C',
  brb: '#003C7E',
  bb: '#FCE300',
  sicoob: '#003641',
  dotz: '#FF5A00',
  meliuz: '#E84E8A',
};

const ESCURO = '#14181A';
const CLARO = '#FFFFFF';

function luminancia(hex: string): number {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Texto legível sobre uma cor de marca, e a cor para onde a listra se mistura sem perder o contraste (sempre oposta ao texto). */
export function textoSobre(fundo: string): { texto: string; listra: string } {
  const claro = contraste(fundo, CLARO) >= contraste(fundo, ESCURO);
  return claro ? { texto: CLARO, listra: '#000000' } : { texto: ESCURO, listra: '#FFFFFF' };
}

/** Fundo e texto da barra do programa; sem cor cadastrada, null (a tela usa os tokens neutros). */
export function corDoPrograma(id: string | null | undefined): { fundo: string; texto: string } | null {
  const fundo = id ? COR_PROGRAMA[id] : undefined;
  if (!fundo) return null;
  return { fundo, texto: contraste(fundo, CLARO) >= contraste(fundo, ESCURO) ? CLARO : ESCURO };
}

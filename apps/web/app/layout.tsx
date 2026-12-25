import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { DadosEstruturados } from './(portal)/_components/PaginaLd';
import { CABECALHO_ARTIGO } from '@/lib/blog/tipos';
import { lerVista } from '@/lib/blog/vista';
import './fonts/reserva.css';

/**
 * Inter variável (100–900), subset latin, auto-hospedada: um único woff2 de 48.256 B.
 * Carregada no layout RAIZ para valer no portal e no Studio. `swap`: o texto aparece na hora com a reserva de mesmas medidas e troca
 * quando a fonte chega. Com `optional` (decisão do PM de 25/11), a primeira visita em rede comum ficava inteira em Arial: a marca só
 * aparecia da segunda página em diante. Medido em 23/12 com rede lenta: mesmo LCP e CLS até 0,044. Segue sem `preload`, para não
 * disputar banda com a imagem do LCP.
 */
const inter = localFont({
  src: './fonts/inter-latin-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  variable: '--ln-font-inter',
  preload: false,
  fallback: ['LN Inter Reserva', 'LN Inter Reserva Android'],
  adjustFontFallback: 'Arial',
});

/**
 * Plus Jakarta Sans variável (subset latin, auto-hospedada, OFL 1.1): fonte do estilo LN no portal (LoyaltyNews 2027, LN-0.06).
 * Mesmo arquivo que o Studio já usa e a mesma política da Inter: `swap` sem preload, com reserva de mesmas medidas.
 */
const jakarta = localFont({
  src: './fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  weight: '200 800',
  style: 'normal',
  display: 'swap',
  variable: '--ln-font-jakarta',
  preload: false,
  fallback: ['LN Jakarta Reserva', 'LN Jakarta Reserva Android'],
  adjustFontFallback: 'Arial',
});

/**
 * Source Serif 4 variável (subset latin, auto-hospedada, OFL 1.1, 50.936 B): só nos TÍTULOS do portal (`--fonte-titulo`). Corpo, linha fina
 * e interface seguem em Plus Jakarta. A reserva é a serifada do aparelho em negrito, com as medidas da fonte (fonts/reserva.css).
 */
const serifa = localFont({
  src: './fonts/source-serif-4-latin-wght-normal.woff2',
  weight: '200 900',
  style: 'normal',
  display: 'swap',
  variable: '--ln-font-serifa',
  preload: false,
  fallback: ['LN Serifa Reserva', 'LN Serifa Reserva Android'],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: { default: 'Loyalty News', template: '%s · Loyalty News' },
  description: 'Notícias e inteligência do mercado brasileiro de fidelização.',
};

/** Artigo do blog: o idioma dele no <html> e os dados estruturados no <head>. Falha de leitura não derruba o layout: a página responde pelo erro. */
async function artigoDoBlog() {
  const slug = (await headers()).get(CABECALHO_ARTIGO);
  return slug ? lerVista(slug).catch(() => null) : null;
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const artigo = await artigoDoBlog();
  return (
    // suppressHydrationWarning: o script do tema do portal grava data-theme no <html> antes da hidratação (LN-0.08).
    <html lang={artigo?.idioma ?? 'pt-BR'} className={`${inter.variable} ${jakarta.variable} ${serifa.variable}`} suppressHydrationWarning>
      {artigo?.jsonLd ? <head><DadosEstruturados ld={[artigo.jsonLd]} /></head> : null}
      <body>{children}</body>
    </html>
  );
}

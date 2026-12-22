import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './fonts/reserva.css';

/**
 * Inter variável (100–900), subset latin, auto-hospedada: um único woff2 de 48.256 B.
 * Carregada no layout RAIZ para valer no portal e no Studio. `optional` NÃO troca a fonte depois do primeiro desenho:
 * se ela não chega na janela de bloqueio, o texto fica na reserva Arial com as métricas da Inter (sem CLS); na visita
 * seguinte, com cache, a identidade aparece. Sem `preload`, a fonte não disputa banda com a imagem do LCP.
 * Decisão do PM de 25/11 (aceite-tipografia.md; substitui o swap com preload).
 */
const inter = localFont({
  src: './fonts/inter-latin-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'optional',
  variable: '--ln-font-inter',
  preload: false,
  fallback: ['LN Inter Reserva', 'LN Inter Reserva Android'],
  adjustFontFallback: 'Arial',
});

/**
 * Plus Jakarta Sans variável (subset latin, auto-hospedada, OFL 1.1): fonte do estilo LN no portal (LoyaltyNews 2027, LN-0.06).
 * Mesmo arquivo que o Studio já usa e a mesma política da Inter: `optional` sem preload (sem CLS e sem disputar banda com o LCP).
 */
const jakarta = localFont({
  src: './fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  weight: '200 800',
  style: 'normal',
  display: 'optional',
  variable: '--ln-font-jakarta',
  preload: false,
  fallback: ['LN Jakarta Reserva', 'LN Jakarta Reserva Android'],
  adjustFontFallback: 'Arial',
});

export const metadata: Metadata = {
  title: { default: 'Loyalty News', template: '%s · Loyalty News' },
  description: 'Notícias e inteligência do mercado brasileiro de fidelização.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: o script do tema do portal grava data-theme no <html> antes da hidratação (LN-0.08).
    <html lang="pt-BR" className={`${inter.variable} ${jakarta.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

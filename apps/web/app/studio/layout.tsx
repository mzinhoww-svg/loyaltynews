import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import '@ln/ui/styles.css';
import './studio.css';
import './entrada.css';
import './mongarde.css';
import './executivos.css';
import './mesa.css';
import { TEMA_INICIAL } from './_components/TemaStudio';

// O Studio nunca é indexado nem aparece em sitemap.
export const metadata: Metadata = {
  title: { default: 'LN Studio', template: '%s · LN Studio' },
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

/**
 * Plus Jakarta Sans variável (subset latin, auto-hospedada, OFL 1.1): fonte do Studio no estilo de Matheus Mongarde (ZapFlow OS, MIT).
 * Só o Studio a carrega; o portal segue na Inter. Mesma regra da Inter no layout raiz: `swap`, sem preload, reserva Arial ajustada.
 */
const jakarta = localFont({
  src: '../fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  weight: '200 800',
  style: 'normal',
  display: 'swap',
  variable: '--ln-font-jakarta',
  preload: false,
  adjustFontFallback: 'Arial',
});

export default function StudioRootLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`studio ${jakarta.variable}`} data-estilo="mongarde">
      {/* aplica o tema escolhido (claro/escuro) antes do primeiro desenho */}
      <script dangerouslySetInnerHTML={{ __html: TEMA_INICIAL }} />
      {children}
    </div>
  );
}

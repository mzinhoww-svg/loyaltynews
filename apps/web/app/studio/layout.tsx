import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import '@ln/ui/styles.css';
import './studio.css';
import './entrada.css';
import './mongarde.css';
import './executivos.css';
import './mesa.css';
// Redesenho completo (2.2.0): um estilo só para as telas st-* e lnk-* do Studio. Por último.
import './oficina.css';
import { TEMA_INICIAL } from './_components/TemaStudio';

// O Studio nunca é indexado nem aparece em sitemap.
export const metadata: Metadata = {
  title: { default: 'LN Studio', template: '%s · LN Studio' },
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

/**
 * Plus Jakarta Sans variável (subset latin, auto-hospedada, OFL 1.1): fonte do Studio no estilo de Matheus Mongarde (ZapFlow OS, MIT).
 * O portal usa o mesmo arquivo. Mesma regra do layout raiz: `swap`, sem preload, com reserva de mesmas medidas (fonts/reserva.css).
 */
const jakarta = localFont({
  src: '../fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  weight: '200 800',
  style: 'normal',
  display: 'swap',
  variable: '--ln-font-jakarta',
  preload: false,
  fallback: ['LN Jakarta Reserva', 'LN Jakarta Reserva Android'],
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

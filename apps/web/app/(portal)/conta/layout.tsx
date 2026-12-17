// LN 2027, Fase 3 (flag lnConta): Conta LN do leitor. Desligada = 404 em todas as páginas. Fora do índice dos buscadores.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { AvisosFlutuantes } from '@ln/ui';
import { contaLigada } from '../_lib/conta-ln';
import './conta-ln.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function LayoutConta({ children }: { children: ReactNode }) {
  if (!contaLigada()) notFound();
  return <AvisosFlutuantes><div className="lnk-conta">{children}</div></AvisosFlutuantes>;
}

// LN 2027, Fase 5 (flag lnPro): diretório de fornecedores. Desligada = 404 em todas as páginas.
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { fornecedoresLigados } from './_dados';
import './fornecedores.css';

export const dynamic = 'force-dynamic';

export default function LayoutFornecedores({ children }: { children: ReactNode }) {
  if (!fornecedoresLigados()) notFound();
  return children;
}

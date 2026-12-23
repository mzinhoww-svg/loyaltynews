// Endereço de vários níveis que nenhuma tela atende: sem esta rota ele cairia no 404 do portal, fora da moldura do Studio.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Página não encontrada' };

export default function EnderecoInexistente() {
  notFound();
}

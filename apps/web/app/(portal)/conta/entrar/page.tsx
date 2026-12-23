import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHead } from '../../_components/ui';
import { leitorAtual } from '../../_lib/conta-ln';
import { destinoSeguro } from '@/lib/ln/conta';
import { Entrar } from '../_components/Entrar';

export const metadata: Metadata = { title: 'Entrar na Conta LN' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaEntrar({ searchParams }: Props) {
  const sp = await searchParams;
  const destino = destinoSeguro(typeof sp.destino === 'string' ? sp.destino : null);
  if (await leitorAtual()) redirect(destino ?? '/conta');
  return (
    <div className="pes-dupla">
      <div>
        <PageHead title="Crie sua conta na LN" lead="Entre com seu celular: o código chega no WhatsApp. Já tem conta? Use o mesmo número." />
        <ul className="pes-beneficios">
          <li>Receba alertas das campanhas dos seus programas e as newsletters que escolher.</li>
          <li>Siga os programas que você usa e veja tudo num lugar só.</li>
          <li>Nada vem marcado: você decide o que receber e muda quando quiser.</li>
        </ul>
      </div>
      <Entrar destino={destino} />
    </div>
  );
}

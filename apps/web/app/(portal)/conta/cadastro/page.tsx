import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { contaDoLeitor, leitorAtual, newsletterProLigada, programasParaSeguir } from '../../_lib/conta-ln';
import { destinoSeguro } from '@/lib/ln/conta';
import { Cadastro } from '../_components/Cadastro';

export const metadata: Metadata = { title: 'Cadastro na Conta LN' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaCadastro({ searchParams }: Props) {
  const sp = await searchParams;
  const destino = destinoSeguro(typeof sp.destino === 'string' ? sp.destino : null);
  const l = await leitorAtual();
  if (!l) redirect(`/conta/entrar?destino=${encodeURIComponent('/conta/cadastro')}`);
  if (l.etapa >= 5) redirect(destino ?? '/conta');
  const [resumo, programas] = await Promise.all([contaDoLeitor(l), programasParaSeguir()]);
  if (!resumo) redirect('/conta/entrar');
  return (
    <div className="lnk-conta lnk-conta--estreita">
      <Cadastro inicial={resumo} programas={programas} destino={destino} comPro={newsletterProLigada()} />
    </div>
  );
}

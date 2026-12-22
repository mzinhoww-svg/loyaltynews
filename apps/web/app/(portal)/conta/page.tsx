import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHead } from '../_components/ui';
import { contaDoLeitor, leitorAtual, newsletterProLigada, programasParaSeguir } from '../_lib/conta-ln';
import { ContaPainel } from './_components/ContaPainel';

export const metadata: Metadata = { title: 'Minha conta' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaConta({ searchParams }: Props) {
  const sp = await searchParams;
  const l = await leitorAtual();
  if (!l) redirect('/conta/entrar');
  if (l.etapa < 5) redirect('/conta/cadastro');
  const [resumo, programas] = await Promise.all([contaDoLeitor(l), programasParaSeguir()]);
  if (!resumo) redirect('/conta/entrar');
  return (
    <>
      <PageHead title="Minha conta" lead="Seus programas, alertas, newsletters e dados." />
      <ContaPainel inicial={resumo} logos={Object.fromEntries(programas.map((x) => [x.slug, x.logo]))} comPro={newsletterProLigada()} bemVindo={sp.bem_vindo === '1'} />
    </>
  );
}

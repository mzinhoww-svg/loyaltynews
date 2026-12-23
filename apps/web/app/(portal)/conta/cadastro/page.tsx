import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHead } from '../../_components/ui';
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
    <div className="pes-dupla is-larga">
      <div>
        <PageHead title="Sua Conta LN" lead="São poucas perguntas e cada etapa fica salva." />
        <ul className="pes-beneficios">
          <li>Se precisar sair, você volta de onde parou.</li>
          <li>Tudo o que escolher aqui pode ser mudado depois, na sua conta.</li>
        </ul>
      </div>
      <div className="lnk-conta-cartao"><Cadastro inicial={resumo} programas={programas} destino={destino} comPro={newsletterProLigada()} /></div>
    </div>
  );
}

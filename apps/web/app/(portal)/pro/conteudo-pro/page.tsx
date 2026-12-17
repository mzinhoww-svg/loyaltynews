// LN 2027, Fase 5 (flag lnPro): tela para quem pede conteúdo Pro sem estar na Conta LN. Explica o acesso e manda criar a conta.
// Decisão do dono (17/12): por tempo limitado, o Pro é grátis para qualquer leitor com a Conta LN. Sem cookie e sem dado pessoal.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Icone } from '@ln/ui';
import { destinoSeguro } from '@/lib/ln/conta';
import { runtimeFlags } from '@/lib/runtime-flags';
import { PageHead } from '../../_components/ui';
import '../_components/pro-interesse.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Conteúdo Pro', robots: { index: false, follow: true } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ConteudoPro({ searchParams }: Props) {
  if (runtimeFlags().lnPro !== true) notFound();
  const sp = await searchParams;
  const destino = destinoSeguro(typeof sp.destino === 'string' ? sp.destino : null) ?? '/pro';
  return (
    <div className="lnpi-pagina">
      <PageHead
        title="Este conteúdo é do LN Pro"
        lead="Estudos, a base completa de programas para baixar e o diretório de fornecedores fazem parte do LN Pro. Por tempo limitado, o acesso é grátis para quem tem a Conta LN."
      />
      <div className="lnpi-ok">
        <Icone nome="lock" tamanho={28} />
        <h2 className="lnk-painel__titulo">Crie sua Conta LN para continuar</h2>
        <ul className="lnpi-lista">
          <li>A conta é grátis e você entra com o seu celular.</li>
          <li>Com ela, o conteúdo Pro abre na hora, sem cartão e sem cobrança.</li>
          <li>Já tem conta? Entre com o mesmo número e volte para esta página.</li>
        </ul>
        <div className="lnpi-acoes">
          <a className="lnk-btn lnk-btn--acao" href={`/conta/entrar?destino=${encodeURIComponent(destino)}`}>Criar conta ou entrar</a>
          <a className="lnk-btn lnk-btn--quieto" href="/pro">Conhecer o LN Pro</a>
        </div>
        <p className="lnpi-nota">Nada é cobrado sem você escolher um plano.</p>
      </div>
    </div>
  );
}

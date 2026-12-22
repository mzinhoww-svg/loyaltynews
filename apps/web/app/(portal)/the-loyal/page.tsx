import type { Metadata } from 'next';
import { EmptyState, PageHead } from '../_components/ui';
import { PaginaLd } from '../_components/PaginaLd';
import { formulariosAtivos } from '@/lib/portal-formularios';
import Link from 'next/link';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { TheLoyalCancelar, TheLoyalForm } from './TheLoyalForm';

export const dynamic = 'force-dynamic';

const LEAD = 'Inteligência de mercado para começar o dia: curadoria sobre fidelização, pontos, bancos, tecnologia, varejo e viagens.';
const TRILHA = [{ label: 'The Loyal' }];

export function generateMetadata(): Metadata {
  return {
    title: 'The Loyal — newsletter',
    description: `Newsletter The Loyal. ${LEAD}`,
    alternates: { canonical: '/the-loyal' },
    robots: formulariosAtivos() ? undefined : { index: false, follow: true },
  };
}

// Inscrição aberta com os formulários públicos (portalFormularios, DP-57; decisão DP-132), sem nenhum envio: a entrega (flag theLoyal)
// segue desligada. Quando ligar, cada inscrito recebe antes um e-mail de confirmação.
export default function TheLoyalPage() {
  const aberta = formulariosAtivos();
  return (
    <>
      <PaginaLd nome="The Loyal" descricao={LEAD} path="/the-loyal" trilha={TRILHA} />
      <PageHead
        title="The Loyal"
        lead={LEAD}
        crumbs={TRILHA}
      />
      {aberta ? (
        <>
          <p><strong>A The Loyal ainda não começou a circular.</strong> A inscrição guarda seu lugar; nenhum e-mail sai antes da primeira edição.</p>
          <p className="pt-meta">O que você vai receber: a seção de campanhas de transferência com o veredito de cada par, o que está no ar, o que costuma voltar e a fonte de cada número. Você pode sair a qualquer momento.{marketDataAtivo() ? <> <Link href="/the-loyal/exemplo">Veja uma edição de exemplo</Link>.</> : null}</p>
          <TheLoyalForm />
          <h2 style={{ marginTop: 32 }}>Cancelar inscrição</h2>
          <TheLoyalCancelar />
        </>
      ) : (
        <EmptyState title="The Loyal ainda não está aberto para inscrições">
          A inscrição na The Loyal está fechada. Nada é enviado hoje.
        </EmptyState>
      )}
    </>
  );
}

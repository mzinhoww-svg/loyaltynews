import type { Metadata } from 'next';
import { EmptyState } from '../_components/ui';
import { TopoSecao } from '../_components/secao/Secao';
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
    <div data-estilo="ln" className="lnk-tela pes">
      <PaginaLd nome="The Loyal" descricao={LEAD} path="/the-loyal" trilha={TRILHA} />
      <TopoSecao titulo="The Loyal" lead={LEAD} trilha={TRILHA} />
      {aberta ? (
        <>
          <div className="pes-dupla">
            <div>
              <p className="pes-aviso"><strong>A The Loyal ainda não começou a circular.</strong> A inscrição guarda seu lugar; nenhum e-mail sai antes da primeira edição.</p>
              <h2>O que você vai receber</h2>
              <ul className="pes-beneficios">
                <li>A seção de campanhas de transferência com o veredito de cada par.</li>
                <li>O que está no ar e o que costuma voltar.</li>
                <li>A fonte de cada número.</li>
              </ul>
              <p className="pes-nota">Você pode sair a qualquer momento.{marketDataAtivo() ? <> <Link href="/the-loyal/exemplo">Veja uma edição de exemplo</Link>.</> : null}</p>
            </div>
            <TheLoyalForm />
          </div>
          <section className="pes-sair" aria-labelledby="sair-titulo">
            <div>
              <h2 id="sair-titulo">Cancelar inscrição</h2>
              <p className="pes-nota">Informe o e-mail e a inscrição é apagada.</p>
            </div>
            <TheLoyalCancelar />
          </section>
        </>
      ) : (
        <EmptyState title="The Loyal ainda não está aberto para inscrições">
          A inscrição na The Loyal está fechada. Nada é enviado hoje.
        </EmptyState>
      )}
    </div>
  );
}

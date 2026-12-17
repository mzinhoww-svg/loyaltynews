import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, PageHead } from '../../_components/ui';

// Link de assinante inativo (redesenho 16/12): uma só mensagem para revogado, vencido, pausado ou inexistente, sem dizer qual (o endereço é a credencial).
export const metadata: Metadata = { title: 'Link de acesso inativo', robots: { index: false, follow: false, nocache: true }, referrer: 'no-referrer' };

export default function AssinanteInativo() {
  return (
    <>
      <PageHead title="Este link de acesso não está ativo" />
      <EmptyState appearance="box" title="Peça um novo link à sua equipe ou ao Loyalty News">
        O endereço pode ter vencido ou sido trocado. Por segurança, não dizemos qual é o caso. Fale com quem cuida da assinatura na sua empresa ou{' '}
        <Link href="/contato" className="pt-more">entre em contato com o Loyalty News</Link>.
      </EmptyState>
    </>
  );
}

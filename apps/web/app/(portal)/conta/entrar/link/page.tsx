import type { Metadata } from 'next';
import { PageHead } from '../../../_components/ui';
import { UsarLink } from '../../_components/UsarLink';

export const metadata: Metadata = { title: 'Entrar na Conta LN', referrer: 'no-referrer' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// O link do e-mail abre esta página, que só mostra um botão: robôs que conferem links no e-mail não gastam o link de uso único.
export default async function PaginaLink({ searchParams }: Props) {
  const t = (await searchParams).t;
  return (
    <div className="pes-dupla">
      <PageHead title="Entrar na LN" lead="Confirme pelo botão para abrir a sua conta." />
      <UsarLink token={typeof t === 'string' ? t : ''} />
    </div>
  );
}

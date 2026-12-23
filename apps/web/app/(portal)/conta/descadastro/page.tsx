import type { Metadata } from 'next';
import { PageHead } from '../../_components/ui';
import { Descadastro } from '../_components/Descadastro';

export const metadata: Metadata = { title: 'Cancelar inscrição', referrer: 'no-referrer' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Link de descadastro de todo e-mail. O provedor de e-mail usa o cabeçalho List-Unsubscribe-Post (um clique, sem esta página);
// quem clica no link do rodapé vê esta página e confirma com um botão.
export default async function PaginaDescadastro({ searchParams }: Props) {
  const t = (await searchParams).t;
  return (
    <div className="pes-dupla">
      <PageHead title="Cancelar inscrição" lead="Vale só para a lista do e-mail que você recebeu. Sua conta e as outras inscrições continuam como estão." />
      <Descadastro token={typeof t === 'string' ? t : ''} />
    </div>
  );
}

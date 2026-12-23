import type { Metadata } from 'next';
import Link from 'next/link';
import { AtalhosEditorias } from './_components/ListaLeitura';
import { EmptyState, PageHead } from './_components/ui';

// 404 com a marca (cabeçalho e rodapé do portal), título próprio e fora do índice de busca.
export const metadata: Metadata = { title: 'Página não encontrada', robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <div className="lt">
      <PageHead title="Página não encontrada" />
      <EmptyState
        appearance="box"
        title="Não encontramos o que você procurava"
        action={<><Link href="/" className="lnk-btn lnk-btn--quieto">Voltar à página inicial</Link><Link href="/busca" className="lnk-btn lnk-btn--quieto">Buscar no portal</Link></>}
      >
        O endereço pode ter mudado ou a matéria ainda não foi publicada.
      </EmptyState>
      <AtalhosEditorias titulo="Ou navegue pelas editorias" />
    </div>
  );
}

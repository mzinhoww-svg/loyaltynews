import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@ln/ui';

// 404 do Studio dentro da moldura (menu e topo continuam). Quem não tem sessão vai para a entrada antes, pelo layout.
export const metadata: Metadata = { title: 'Página não encontrada' };

export default function StudioNaoEncontrada() {
  return (
    <>
      <h1>Página não encontrada</h1>
      <EmptyState
        title="Este endereço não existe no Studio"
        description="O endereço pode ter mudado ou o item foi removido. Use o menu ou volte ao início do Studio."
        action={
          <Link className="st-btn sec" href="/studio">
            Voltar ao início do Studio
          </Link>
        }
      />
    </>
  );
}

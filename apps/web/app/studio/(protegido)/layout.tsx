import type { ReactNode } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { flagAtiva } from '@/lib/studio/flags';
import { StudioLayout } from '@ln/ui';
import { visibleModules, GRUPOS, checkAccess } from '@/lib/studio/modules';
import { StudioSidebar, type NavItem } from '../_components/Sidebar';
import { MigalhasStudio } from '../_components/MigalhasStudio';
import { TemaStudio } from '../_components/TemaStudio';
import { RenovaSessao } from '../_components/RenovaSessao';
import { Icone } from '../_components/Icone';
import { currentSession, urlDeEntrada } from '../_lib/guard';

export const dynamic = 'force-dynamic';

/** Iniciais do e-mail (ou do id) para o botão redondo da conta. */
const iniciais = (quem: string) => {
  const nome = quem.split('@')[0] ?? quem;
  const partes = nome.split(/[._-]+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? partes[0]?.[1] ?? '')).toUpperCase() || 'LN';
};

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const { session } = await currentSession();
  const acesso = checkAccess(session, ['admin', 'editor_chefe', 'editor', 'revisor', 'comercial', 'leitor']);
  if (!acesso.ok) redirect(await urlDeEntrada(acesso.reason));
  const itens: NavItem[] = visibleModules(session, flagAtiva).map((m) => ({
    slug: m.slug,
    nome: m.nome,
    grupo: GRUPOS[m.grupo],
    flagDesligada: Boolean(m.flag) && !flagAtiva(m.flag!),
  }));
  const quem = session!.email ?? session!.userId;
  // data de hoje no fuso da operação (Cuiabá), em chip, como no topo do estilo Mongarde
  const hoje = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'America/Cuiaba' }).format(new Date());
  return (
    <StudioLayout sidebar={<StudioSidebar itens={itens} />}>
      <RenovaSessao />
      <header className="st-top st-moldura">
        <div className="st-moldura__esq">
          <span className="st-chip-data">
            <Icone nome="calendario" tamanho={14} />
            <span>{hoje}</span>
          </span>
          <MigalhasStudio />
        </div>
        <div className="st-moldura__acoes">
          <TemaStudio />
          <Link href="/studio/conta" className="st-conta" data-link-conta>
            <span className="st-conta__iniciais" aria-hidden="true">
              {iniciais(quem)}
            </span>
            <span className="st-conta__texto">
              <span className="st-conta__rotulo">Minha conta</span>
              <span className="st-conta__quem">
                Sessão: <strong>{quem}</strong>
              </span>
              <span className="st-conta__papeis">
                <span className="st-sr">papéis: </span>
                {session!.roles.join(', ')}
              </span>
            </span>
          </Link>
        </div>
      </header>
      {children}
    </StudioLayout>
  );
}

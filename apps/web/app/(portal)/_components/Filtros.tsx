import { linkFiltro } from '@ln/ui';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { RolarFiltroAtivo } from './FiltroRolagem';

/**
 * Filtros do portal num padrão único (17/12, pedido do dono: contraste e UX de todos os filtros).
 * - Cada filtro é um link com o estado na URL (compartilhável, funciona sem JavaScript, botão voltar desfaz).
 * - No celular cada grupo é UMA linha que rola de lado (com rótulo visível); no computador as opções quebram linha.
 * - Opção ativa: fundo cheio na cor de ação + marca ✓ (o estado não depende só da cor) e aria-current.
 * - Resumo com a contagem do que está na tela e "Limpar filtros" quando há filtro.
 * Estilos em ../filtros-ln.css (classes lnf-*), com os tokens do estilo LN: contraste AAA no claro e no escuro.
 */
export interface OpcaoFiltro {
  rotulo: ReactNode;
  href: string;
  ativo: boolean;
  /** Quantidade de itens na opção (mostrada ao lado do rótulo). */
  n?: number;
  /** Nome acessível quando o rótulo não é texto simples. */
  titulo?: string;
  /** Opção "Todos/Todas" (sem filtro): quando ativa, fica com o destaque suave, para o que o leitor escolheu se destacar mais. */
  padrao?: boolean;
}

export function FiltroGrupo({
  rotulo,
  opcoes,
  atual = 'page',
  rotuloOculto = false,
  rotuloLista,
  testId,
}: {
  rotulo: string;
  /** Nome da lista para leitores de tela, quando difere do rótulo visível (ex.: "Filtrar por tipo"). */
  rotuloLista?: string;
  opcoes: OpcaoFiltro[];
  /** Valor de aria-current na opção ativa ('true' onde testes e leitores já esperam esse valor). */
  atual?: 'page' | 'true';
  rotuloOculto?: boolean;
  testId?: string;
}) {
  // Grupo com uma só escolha real (ex.: todos os eventos são presenciais) não filtra nada: some, em vez de ocupar espaço.
  if (opcoes.filter((o) => !o.padrao).length < 2 && !opcoes.some((o) => o.ativo && !o.padrao)) return null;
  return (
    <div className="lnf-grupo" data-testid={testId}>
      <span className={rotuloOculto ? 'lnf-oculto' : 'lnf-rotulo'} aria-hidden="true">{rotulo}</span>
      <ul className="lnf-trilho" aria-label={rotuloLista ?? rotulo}>
        {opcoes.map((o, i) => (
          <li key={`${i}-${o.href}`}>
            <Link className="lnf-chip" {...linkFiltro(o.href)} aria-current={o.ativo ? atual : undefined} data-padrao={o.padrao ? '' : undefined} title={o.titulo} scroll={false}>
              {o.ativo ? (
                <svg className="lnf-chip__marca" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : null}
              <span>{o.rotulo}</span>
              {typeof o.n === 'number' ? (
                <>
                  {/* Para leitores de tela o nome fica "Segmento (12)": os parênteses só não aparecem na tela. */}
                  <span className="lnf-oculto"> (</span>
                  <span className="lnf-chip__n">{o.n}</span>
                  <span className="lnf-oculto">)</span>
                </>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Contêiner dos grupos: rola cada linha até a opção ativa ao abrir a página (no celular ela poderia ficar fora da tela). */
export function Filtros({ children, rotulo, testId }: { children: ReactNode; rotulo: string; testId?: string }) {
  return (
    <section className="lnf" aria-label={rotulo} data-testid={testId}>
      {children}
      <RolarFiltroAtivo />
    </section>
  );
}

/** Linha de resumo: "49 de 197 executivos · Aérea / programa" e o atalho para limpar. */
export function FiltroResumo({ children, limparHref, testId }: { children?: ReactNode; limparHref?: string | null; testId?: string }) {
  if (!children && !limparHref) return null;
  return (
    <p className="lnf-resumo" data-testid={testId}>
      {children ? <span>{children}</span> : null}
      {limparHref ? (
        <Link className="lnf-limpar" {...linkFiltro(limparHref)} scroll={false}>
          Limpar filtros
        </Link>
      ) : null}
    </p>
  );
}

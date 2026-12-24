// Peças comuns das cinco seções de dados do portal: Campanhas, Campanhas Pro, Programas, Transferências e Agenda.
// A ordem é sempre a mesma: topo (título à esquerda, data e selos à direita), faixa de números, controles, resultado e lista.
// Tudo é servidor e URL: funciona sem JavaScript. O movimento é CSS (secoes-ln.css) e some com prefers-reduced-motion.
import { linkFiltro } from '@ln/ui';
import type { ReactNode } from 'react';
import { PageHead } from '../ui';
import { GavetaFiltros } from './GavetaFiltros';

export function TopoSecao({ titulo, lead, trilha, children }: { titulo: string; lead?: string; trilha: { label: string; href?: string }[]; children?: ReactNode }) {
  return (
    <div className="sec-topo">
      <PageHead title={titulo} lead={lead} crumbs={trilha} />
      {children ? <div className="sec-topo__lado">{children}</div> : null}
    </div>
  );
}

/**
 * Abertura da seção: a resposta principal (um número, de quem é e o que quer dizer) e os outros números ao lado, numa linha só.
 * `children` é a LinhaDeIndicadores. Sem `resposta`, sobram só os números, na faixa horizontal de sempre.
 */
export function Abertura({ resposta, children }: {
  resposta?: { rotulo: string; numero: ReactNode; antes?: string; marca?: ReactNode; titulo: ReactNode; apoio?: ReactNode } | null;
  children: ReactNode;
}) {
  if (!resposta) return <>{children}</>;
  const r = resposta;
  return (
    <div className="sec-abre">
      <section className="sec-abre__resposta" aria-label={r.rotulo}>
        <h2>{r.rotulo}</h2>
        <div className="sec-abre__linha">
          <p className="sec-abre__numero">{r.antes ? <small>{r.antes}</small> : null}{r.numero}</p>
          {r.marca ? <span className="sec-abre__marca">{r.marca}</span> : null}
          <div className="sec-abre__quem">
            <p className="sec-abre__titulo">{r.titulo}</p>
            {r.apoio ? <p className="sec-abre__apoio">{r.apoio}</p> : null}
          </div>
        </div>
      </section>
      {children}
    </div>
  );
}

/**
 * Barra de controles: `abas` (escolha principal, por links), `form` (campos do formulário GET, que no celular ficam numa gaveta) e o
 * resultado (contagem, filtros ativos e limpar). `campos` são só os campos: o botão "Aplicar" é daqui, igual nas cinco.
 */
export function Controles({ rotulo = 'Filtros', abas, vista, acao, ocultos, campos, ativos = 0, buscaRotulo, evento, resultado, chips, limpar, testId }: {
  rotulo?: string;
  abas?: ReactNode;
  vista?: ReactNode;
  acao: string;
  ocultos?: Record<string, string | null | undefined>;
  campos: ReactNode;
  /** Quantos campos do formulário estão em uso (aparece no botão da gaveta, no celular). */
  ativos?: number;
  /** Com busca por texto, o formulário vira um marco de busca com este nome. */
  buscaRotulo?: string;
  evento?: string;
  resultado: ReactNode;
  chips?: ReactNode;
  limpar?: string | null;
  testId?: string;
}) {
  return (
    <section className="sec-ctl" aria-label={rotulo} data-testid={testId}>
      <h2 className="lnk-sr">{rotulo}</h2>
      {abas || vista ? <div className="sec-ctl__abas">{abas ?? <span />}{vista}</div> : null}
      <GavetaFiltros ativos={ativos}>
        <form method="get" action={acao} className="sec-ctl__form" role={buscaRotulo ? 'search' : undefined} aria-label={buscaRotulo}>
          {Object.entries(ocultos ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          {campos}
          <button className="lnk-btn lnk-btn--acao" type="submit" data-ln-evento={evento} data-ln-props={evento ? JSON.stringify({ filtro: 'formulario' }) : undefined}>Aplicar</button>
        </form>
      </GavetaFiltros>
      <div className="sec-ctl__res" data-testid={testId ? `${testId.replace(/s$/, '')}-resumo` : undefined}>
        <p role="status" aria-live="polite">{resultado}</p>
        {chips}
        {limpar ? <a className="lnk-chip-limpar" {...linkFiltro(limpar)}>Limpar filtros</a> : null}
      </div>
    </section>
  );
}

/** Campo com rótulo em cima e lista de opções (o número entre parênteses diz quantos itens há em cada uma). */
export function CampoLista({ id, nome, rotulo, valor, todos, opcoes, grupos }: {
  id: string; nome: string; rotulo: string; valor?: string | null; todos?: string;
  opcoes?: readonly { valor: string; rotulo: string; n?: number }[];
  grupos?: readonly { rotulo: string; opcoes: readonly { valor: string; rotulo: string; n?: number }[] }[];
}) {
  const op = (o: { valor: string; rotulo: string; n?: number }) => <option key={o.valor} value={o.valor}>{typeof o.n === 'number' ? `${o.rotulo} (${o.n})` : o.rotulo}</option>;
  return (
    <div className="lnk-campo">
      <label className="lnk-campo__rotulo" htmlFor={id}>{rotulo}</label>
      <select id={id} className="lnk-entrada" name={nome} defaultValue={valor ?? ''}>
        {todos ? <option value="">{todos}</option> : null}
        {opcoes?.map(op)}
        {grupos?.map((g) => <optgroup key={g.rotulo} label={g.rotulo}>{g.opcoes.map(op)}</optgroup>)}
      </select>
    </div>
  );
}

export interface Coluna {
  id: string;
  /** Rótulo curto embaixo da coluna ("jan"). */
  rotulo: string;
  /** Nome completo para leitor de tela e dica ("janeiro de 2027"). */
  nome: string;
  valor: number;
  /** Parte do valor em destaque (ex.: contra-ataques). */
  parte?: number;
  href?: string;
  ativa?: boolean;
  /** Período que já passou: coluna mais clara. */
  passada?: boolean;
}

/**
 * Gráfico de colunas que também é navegação: cada coluna com valor é um link. Escala do zero ao maior valor, número em cima de cada
 * coluna (não depende de passar o mouse) e o nome completo para leitor de tela.
 */
export function Colunas({ rotulo, unidade, itens, parteNome, legenda, maximo }: { rotulo: string; unidade: readonly [string, string]; itens: readonly Coluna[]; parteNome?: readonly [string, string]; legenda?: ReactNode; /** Topo da escala quando vários gráficos dividem a mesma régua. */ maximo?: number }) {
  const max = maximo ?? Math.max(1, ...itens.map((i) => i.valor));
  const txt = (n: number, [um, muitos]: readonly [string, string]) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : muitos}`;
  return (
    <figure className="sec-col" aria-label={rotulo}>
      <ol className="sec-col__lista" style={{ ['--n' as string]: itens.length }}>
        {itens.map((i, k) => {
          const nome = `${i.nome}: ${txt(i.valor, unidade)}${i.parte && parteNome ? `, ${txt(i.parte, parteNome)}` : ''}`;
          const dentro = (
            <>
              <span className="sec-col__n" aria-hidden="true">{i.valor ? i.valor.toLocaleString('pt-BR') : ''}</span>
              <span className="sec-col__trilho" aria-hidden="true">
                <span className="sec-col__barra" style={{ height: `${(100 * i.valor) / max}%`, ['--k' as string]: k }}>
                  {i.parte ? <span className="sec-col__parte" style={{ height: `${(100 * i.parte) / i.valor}%` }} /> : null}
                </span>
              </span>
              <span className="sec-col__rot" aria-hidden="true">{i.rotulo}</span>
              <span className="lnk-sr">{nome}</span>
            </>
          );
          const cls = `sec-col__item${i.ativa ? ' is-ativa' : ''}${i.passada ? ' is-passada' : ''}`;
          return (
            <li key={i.id}>
              {i.href && (i.valor || i.ativa) ? <a className={cls} {...linkFiltro(i.href)} title={nome} aria-current={i.ativa ? 'true' : undefined}>{dentro}</a> : <span className={cls}>{dentro}</span>}
            </li>
          );
        })}
      </ol>
      {legenda ? <figcaption className="sec-col__leg">{legenda}</figcaption> : null}
    </figure>
  );
}

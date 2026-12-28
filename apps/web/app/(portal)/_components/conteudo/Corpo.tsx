// Desenha a marcação de conteudo/corpo.ts com as peças da matéria (pt-body) e as deste diretório.
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { linkValido } from '@/conteudo';
import { lerCorpo, lerTrechos, type Bloco } from '@/conteudo/corpo';
import { contaNoAr } from '@/lib/contas/calendario';
import { diaSP } from '../../_lib/dia-sp';
import { BonusDeAgora, CampanhasDoPrograma, MilheiroDeAgora, ProximosEventos, QuemDirige, lerMilheiroDoSite } from './AoVivo';
import { CalculadoraBonus, CalculadoraClube, CalculadoraValor } from './Calculadoras';
import { CalculadoraCaixa } from './contas/Caixa';
import { CalculadoraCampanhaTotais } from './contas/CampanhaTotais';
import { CalculadoraClubeMeta } from './contas/ClubeMeta';
import { CalculadoraJornada } from './contas/Jornada';
import { CalculadoraQuebra } from './contas/Quebra';
import { CalculadoraTransferencia } from './contas/Transferencia';
import { Figura } from './Figuras';

export function Texto({ children }: { children: string }): ReactNode {
  return lerTrechos(children).map((t, i) => {
    if (typeof t === 'string') return <Fragment key={i}>{t}</Fragment>;
    if (t.tipo === 'forte') return <strong key={i}>{t.texto}</strong>;
    if (t.href.startsWith('https://')) return <a key={i} href={t.href} target="_blank" rel="noopener noreferrer">{t.texto}</a>;
    return linkValido(t.href) ? <Link key={i} href={t.href}>{t.texto}</Link> : <Fragment key={i}>{t.texto}</Fragment>;
  });
}

async function ValorComReferencia({ id }: { id: string }) {
  const p = (await lerMilheiroDoSite())?.programas.find((x) => x.programa.toLowerCase().startsWith(id || 'smiles'));
  return <CalculadoraValor referencia={p?.mediana30d ? { nome: p.programa, valor: p.mediana30d } : null} />;
}

function Peca({ nome, id }: { nome: string; id: string }) {
  if (nome === 'dado') return <Figura id={id} />;
  if (nome === 'bonus') return <BonusDeAgora id={id} />;
  if (nome === 'milheiro') return <MilheiroDeAgora />;
  if (nome === 'campanhas') return <CampanhasDoPrograma id={id} />;
  if (nome === 'eventos') return <ProximosEventos />;
  if (nome === 'executivos') return <QuemDirige id={id} />;
  if (nome === 'calc-valor') return <ValorComReferencia id={id} />;
  if (nome === 'calc-bonus') return <CalculadoraBonus />;
  if (nome === 'calc-clube') return <CalculadoraClube />;
  // Até o dia dela, a conta nova deixa no lugar a de bônus, que já estava no guia.
  if (nome === 'calc-transferencia') return contaNoAr('transferencia') ? <CalculadoraTransferencia hoje={diaSP(new Date().toISOString())} /> : <CalculadoraBonus />;
  if (nome === 'calc-campanha') return <CalculadoraCampanhaTotais />;
  if (nome === 'calc-clube-meta') return <CalculadoraClubeMeta />;
  if (nome === 'calc-caixa') return <CalculadoraCaixa />;
  if (nome === 'calc-quebra') return <CalculadoraQuebra />;
  if (nome === 'calc-jornada') return <CalculadoraJornada />;
  return null;
}

function Desenho({ b }: { b: Bloco }) {
  switch (b.tipo) {
    case 'h2': return <h2 id={b.id}>{b.texto}</h2>;
    case 'h3': return <h3 id={b.id}>{b.texto}</h3>;
    case 'p': return <p><Texto>{b.texto}</Texto></p>;
    case 'lista': { const L = b.ordenada ? 'ol' : 'ul'; return <L>{b.itens.map((i) => <li key={i}><Texto>{i}</Texto></li>)}</L>; }
    case 'tabela': return (
      <div className="ct-rola ct-solta" tabIndex={0} role="region" aria-label={`Tabela: ${b.cabecalho.join(', ')}`}>
        <table>
          <thead><tr>{b.cabecalho.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{b.linhas.map((l, i) => <tr key={i}>{l.map((c, k) => (k === 0 ? <th key={k} scope="row"><Texto>{c}</Texto></th> : <td key={k}><Texto>{c}</Texto></td>))}</tr>)}</tbody>
        </table>
      </div>
    );
    case 'peca': return <Peca nome={b.nome} id={b.id} />;
  }
}

export const Corpo = ({ corpo }: { corpo: string }) => <div className="pt-body ct-corpo">{lerCorpo(corpo).map((b, i) => <Desenho key={i} b={b} />)}</div>;

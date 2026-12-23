// Componentes de dados do Market Data (UX fase A): veredito, régua de faixa, selo de fonte e data, cartão de par e estado de espera.
// Server components, sem JavaScript no navegador; a cor nunca é o único sinal (todo estado tem texto). Números no padrão brasileiro.
import { diaSP } from '../_lib/dia-sp';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ritmoVale } from '@/lib/ln/ritmo-par';
import type { ParPublico, VereditoPublico } from '@/app/api/_lib/campanhas-publicas';

export const numTxt = (v: number): string => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
export const diaMes = (iso: string): string => diaSP(iso).slice(5).split('-').reverse().join('/');

const ESTADO_CLASSE: Record<string, string> = {
  recorde: 'mk-v--recorde', bom: 'mk-v--bom', media: 'mk-v--media', esperar: 'mk-v--esperar', sem_campanha: 'mk-v--neutro', aprendendo: 'mk-v--neutro',
};
const ESTADO_ICONE: Record<string, string> = { recorde: '★', bom: '▲', media: '●', esperar: '▼', sem_campanha: '○', aprendendo: '…' };

/** Selo curto do veredito ("Bom momento"); o ícone é decorativo, o texto leva o sentido. */
export function SeloVeredito({ v }: { v: VereditoPublico }) {
  return <span className={`mk-selo ${ESTADO_CLASSE[v.estado] ?? 'mk-v--neutro'}`}><span aria-hidden="true">{ESTADO_ICONE[v.estado] ?? '●'} </span>{v.selo}</span>;
}

/** A resposta do topo da tela: uma frase com o número da comparação e, se houver, o prazo. */
export function Veredito({ v, prazo, children }: { v: VereditoPublico; prazo?: string | null; children?: ReactNode }) {
  return (
    <section className={`mk-veredito ${ESTADO_CLASSE[v.estado] ?? 'mk-v--neutro'}`} aria-label="Veredito" data-estado={v.estado}>
      <SeloVeredito v={v} />
      <p className="mk-veredito-frase">{v.frase}{prazo ? <> <strong>{prazo[0]!.toUpperCase() + prazo.slice(1)}.</strong></> : null}</p>
      {children}
    </section>
  );
}

/** Onde o bônus de agora cai no histórico do par (menor, média, maior em 12 meses). */
export function ReguaFaixa({ min, media, max, atual }: { min: number | null; media: number | null; max: number | null; atual: number | null }) {
  if (min === null || media === null || max === null || max <= min) return null;
  const pos = (x: number) => `${Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100))}%`;
  const texto = `Bônus do par em 12 meses: de ${numTxt(min)}% a ${numTxt(max)}%, média de ${numTxt(media)}%${atual !== null ? `, agora ${numTxt(atual)}%` : ''}.`;
  return (
    <figure className="mk-regua" role="img" aria-label={texto}>
      <div className="mk-regua-trilho" aria-hidden="true">
        <span className="mk-regua-media" style={{ left: pos(media) }} />
        {atual !== null ? <span className="mk-regua-atual" style={{ left: pos(atual) }} /> : null}
      </div>
      <div className="mk-regua-rotulos" aria-hidden="true">
        <span>menor {numTxt(min)}%</span>
        <span>média {numTxt(media)}%</span>
        <span>maior {numTxt(max)}%</span>
      </div>
      {atual !== null ? <figcaption className="mk-regua-agora" aria-hidden="true">agora {numTxt(atual)}%</figcaption> : null}
    </figure>
  );
}

/** Fonte e data de todo número: o leitor confere em um toque. */
export function SeloFonte({ children, em, href }: { children?: ReactNode; em?: string | null; href?: string }) {
  return (
    <p className="mk-fonte">
      {href ? <a href={href} target="_blank" rel="noopener noreferrer">{children ?? 'Fonte'}</a> : children}
      {em ? <> · atualizado em {diaMes(em)}/{em.slice(0, 4)}</> : null}
    </p>
  );
}

/** Uma linha da lista de pares (celular e desktop): par, bônus de agora, veredito curto e quando costuma voltar. */
export function CartaoPar({ p, agora }: { p: ParPublico; agora: string }) {
  const bonus = p.vigente ? (p.vigente.bonus !== null ? `${numTxt(p.vigente.bonus)}%` : 'no ar') : null;
  return (
    <li className="mk-cartao">
      <Link href={`/indicadores/transferencias/${p.slug}`} className="mk-cartao-link">
        <span className="mk-cartao-par">
          <strong>{p.origem ? p.origem.nome : 'Todos os parceiros'}</strong>
          <span aria-hidden="true"> → </span><span className="pt-sr"> para </span>
          <strong>{p.destino?.nome ?? '?'}</strong>
        </span>
        <span className="mk-cartao-num">{bonus ?? <span className="mk-cartao-sem">sem campanha</span>}</span>
        <SeloVeredito v={p.veredito} />
        <span className="mk-cartao-meta">
          {p.vigenteAte ? `até ${diaMes(p.vigenteAte)} · ` : ''}
          {p.mediaBonus12m !== null ? `média ${numTxt(p.mediaBonus12m)}% · ` : ''}
          {p.campanhas12m} em 12 meses
          {!p.vigente && ritmoVale(p) ? ` · costuma voltar a cada ${p.intervaloDias} ${p.intervaloDias === 1 ? 'dia' : 'dias'}` : ''}
          {!p.vigente && p.proximoBonus30d ? ` · chance ${p.proximoBonus30d === 'media' ? 'média' : p.proximoBonus30d} em 30 dias` : ''}
        </span>
      </Link>
      <span className="pt-sr">Dados de {agora}</span>
    </li>
  );
}

/** Estado de espera desenhado: diz o que vai aparecer e quando, no lugar de uma tabela vazia. */
export function EstadoEspera({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="mk-espera" aria-label={titulo}>
      <h2>{titulo}</h2>
      <p>{children}</p>
      {acao}
    </section>
  );
}

'use client';
// Contas dos guias. A página vale sem JavaScript: o texto ao lado explica a mesma conta com um exemplo.
import { useState, type ReactNode } from 'react';

export const numero = (s: string) => { const n = Number(s.replace(/\s|R\$/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const inteiro = (v: number) => Math.round(v).toLocaleString('pt-BR');

export function Campo({ rotulo, valor, mudar }: { rotulo: string; valor: string; mudar: (v: string) => void }) {
  return <label>{rotulo}<input type="text" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => mudar(e.target.value)} /></label>;
}
export const Quadro = ({ titulo, campos, saida, nota }: { titulo: string; campos: ReactNode; saida: ReactNode; nota: string }) => (
  <section className="ct-calc" aria-label={titulo}>
    <h3>{titulo}</h3>
    <div className="ct-calc__campos">{campos}</div>
    <p className="ct-calc__saida" aria-live="polite">{saida}</p>
    <p className="ct-calc__nota">{nota}</p>
  </section>
);

/** Quanto rende cada mil milhas num resgate. */
export function CalculadoraValor({ referencia }: { referencia: { nome: string; valor: number } | null }) {
  const [preco, setPreco] = useState('900');
  const [milhas, setMilhas] = useState('45.000');
  const [taxas, setTaxas] = useState('60');
  const m = numero(milhas);
  const v = m ? (Math.max(0, numero(preco) - numero(taxas)) / m) * 1000 : 0;
  return (
    <Quadro titulo="Quanto vale a sua milha neste resgate"
      campos={<><Campo rotulo="Preço em dinheiro, em R$" valor={preco} mudar={setPreco} /><Campo rotulo="Milhas pedidas" valor={milhas} mudar={setMilhas} /><Campo rotulo="Taxas pagas à parte, em R$" valor={taxas} mudar={setTaxas} /></>}
      saida={m ? <>Cada mil milhas rendem <strong>{brl(v)}</strong> neste resgate.{referencia ? <> No {referencia.nome}, o milheiro está em {brl(referencia.valor)}: {v >= referencia.valor ? 'usar as milhas compensa mais que esse preço.' : 'o resgate rende menos que esse preço.'}</> : null}</> : 'Preencha a quantidade de milhas.'}
      nota="Conta: preço em dinheiro menos as taxas, dividido pelas milhas, vezes mil." />
  );
}

/** Custo do milheiro final, depois do bônus. */
export function CalculadoraBonus() {
  const [custo, setCusto] = useState('35');
  const [bonus, setBonus] = useState('100');
  const [pontos, setPontos] = useState('20.000');
  const b = numero(bonus); const c = numero(custo); const p = numero(pontos);
  return (
    <Quadro titulo="Quanto custa a milha depois do bônus"
      campos={<><Campo rotulo="Custo de mil pontos, em R$" valor={custo} mudar={setCusto} /><Campo rotulo="Bônus, em %" valor={bonus} mudar={setBonus} /><Campo rotulo="Pontos a transferir" valor={pontos} mudar={setPontos} /></>}
      saida={<>Chegam <strong>{inteiro(p * (1 + b / 100))}</strong> milhas, a <strong>{brl(c / (1 + b / 100))}</strong> o milheiro.</>}
      nota="Conta com paridade de 1 para 1. Se o par usa outra paridade, divida os pontos por ela antes." />
  );
}

/** Custo por mil pontos de um clube de assinatura. */
export function CalculadoraClube() {
  const [mensal, setMensal] = useState('47,41');
  const [pontos, setPontos] = useState('1.000');
  const [extra, setExtra] = useState('0');
  const total = numero(pontos) * 12 + numero(extra);
  const custo = total ? (numero(mensal) * 12 * 1000) / total : 0;
  return (
    <Quadro titulo="Quanto custa cada mil pontos do clube"
      campos={<><Campo rotulo="Mensalidade, em R$" valor={mensal} mudar={setMensal} /><Campo rotulo="Pontos por mês" valor={pontos} mudar={setPontos} /><Campo rotulo="Pontos extras no ano" valor={extra} mudar={setExtra} /></>}
      saida={total ? <>Em 12 meses entram <strong>{inteiro(total)}</strong> pontos, a <strong>{brl(custo)}</strong> cada mil.</> : 'Preencha os pontos do plano.'}
      nota="Pontos extras são os de adesão ou de campanha, somados uma vez no ano." />
  );
}

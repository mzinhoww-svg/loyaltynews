'use client';
// Calculadoras para quem cuida de um programa (/calculadoras). As contas ficam em lib/contas-fidelidade.ts.
import { useState } from 'react';
import { contaCampanha, contaEncerramento } from '@/lib/contas-fidelidade';
import { Campo, Quadro, inteiro, numero } from './Calculadoras';

const reais = (v: number) => Math.round(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).replace('-', '−'); // o hífen deixaria o sinal sozinho no fim da linha
const porcento = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const DECISAO = {
  ampliar: 'Até o pior cenário provável dá lucro. Você pode ampliar por etapas.',
  repetir: 'O resultado ainda pode ser acaso. Repita o teste com mais gente ou com um custo menor.',
  encerrar: 'Até o melhor cenário provável dá prejuízo. Encerre ou mude a oferta.',
};

export function CalculadoraCampanha() {
  const [pessoas, setPessoas] = useState('10.000');
  const [com, setCom] = useState('14');
  const [sem, setSem] = useState('12');
  const [margem, setMargem] = useState('45');
  const [beneficio, setBeneficio] = useState('4');
  const [fixo, setFixo] = useState('1.400');
  const r = contaCampanha({ pessoas: numero(pessoas), taxaCom: numero(com) / 100, taxaSem: numero(sem) / 100, margem: numero(margem), beneficio: numero(beneficio), custoFixo: numero(fixo) });
  return (
    <Quadro titulo="Calcule a sua campanha"
      campos={<>
        <Campo rotulo="Pessoas em cada grupo" valor={pessoas} mudar={setPessoas} />
        <Campo rotulo="Compraram com a campanha, em %" valor={com} mudar={setCom} />
        <Campo rotulo="Compraram sem a campanha, em %" valor={sem} mudar={setSem} />
        <Campo rotulo="Margem por compra, em R$" valor={margem} mudar={setMargem} />
        <Campo rotulo="Benefício por compra, em R$" valor={beneficio} mudar={setBeneficio} />
        <Campo rotulo="Custo fixo da campanha, em R$" valor={fixo} mudar={setFixo} />
      </>}
      saida={r ? <>
        Resultado: <strong>{reais(r.resultado)}</strong>, com {inteiro(r.comprasNovas)} compras novas.{' '}
        {r.paraEmpatar === null ? 'O benefício consome toda a margem, e nenhum volume empata.' : `Para empatar, são precisas ${inteiro(r.paraEmpatar)}.`}{' '}
        Pela margem de erro, o resultado fica entre {reais(r.minimo)} e {reais(r.maximo)}. {DECISAO[r.decisao]}
      </> : 'Preencha o tamanho dos grupos e a margem. As taxas vão de 0 a 100%.'}
      nota="Conta: compras novas vezes a margem, menos o benefício pago em todas as compras de quem recebeu, menos o custo fixo. Margem antes do benefício, faixa de 95% de confiança." />
  );
}

export function CalculadoraEncerramento() {
  const [receita, setReceita] = useState('100.000.000');
  const [peso, setPeso] = useState('40');
  const [margem, setMargem] = useState('30');
  const [economia, setEconomia] = useState('1.200.000');
  const [custo, setCusto] = useState('300.000');
  const [queda, setQueda] = useState('3');
  const r = contaEncerramento({ receita: numero(receita), peso: numero(peso) / 100, margem: numero(margem) / 100, economia: numero(economia), custoDeEncerrar: numero(custo), queda: numero(queda) / 100 });
  return (
    <Quadro titulo="Calcule o seu programa"
      campos={<>
        <Campo rotulo="Receita da empresa por ano, em R$" valor={receita} mudar={setReceita} />
        <Campo rotulo="Peso dos participantes na receita, em %" valor={peso} mudar={setPeso} />
        <Campo rotulo="Margem dessa receita, em %" valor={margem} mudar={setMargem} />
        <Campo rotulo="Economia por ano com o fim, em R$" valor={economia} mudar={setEconomia} />
        <Campo rotulo="Custo de encerrar, em R$" valor={custo} mudar={setCusto} />
        <Campo rotulo="Queda esperada nas compras, em %" valor={queda} mudar={setQueda} />
      </>}
      saida={r ? <>
        Limite de queda: <strong>{porcento(r.limite)}</strong>. Acima disso, encerrar custa mais do que economiza.{' '}
        Com queda de {porcento(numero(queda) / 100)}, o primeiro ano fecha em {reais(r.resultado)}.
      </> : 'Preencha a receita, o peso dos participantes e a margem. As porcentagens vão de 0 a 100%.'}
      nota="Conta: economia do primeiro ano dividida pela margem que depende dos participantes. Margem antes dos custos do programa, sem impostos." />
  );
}

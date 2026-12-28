'use client';
// Caixa de um programa em 36 meses. Conta em lib/contas/caixa.ts.
import { contaCaixa } from '@/lib/contas/caixa';
import { baixar, paraCsv } from '@/lib/contas/exportar';
import { lerNumero, lerPositivo } from '@/lib/contas/ler';
import { Campo, Quadro } from '../Calculadoras';
import { Acoes, Tabela, VerConta, reais, useCampos, useMedir } from './Base';

const MESES = 36;
function Curva({ v }: { v: number[] }) {
  const L = 600; const A = 180; const min = Math.min(0, ...v); const max = Math.max(0, ...v); const alt = max - min || 1;
  const x = (i: number) => (i / (v.length - 1)) * L; const y = (n: number) => 8 + ((max - n) / alt) * (A - 16);
  const fundo = v.indexOf(Math.min(...v));
  return (
    <figure className="ct-curva">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Caixa acumulado do mês 0 ao ${v.length - 1}. Menor ponto: ${reais(v[fundo]!)} no mês ${fundo}.`} preserveAspectRatio="none">
        <line x1="0" x2={L} y1={y(0)} y2={y(0)} className="ct-curva__zero" />
        <polyline points={v.map((n, i) => `${x(i)},${y(n)}`).join(' ')} className="ct-curva__linha" />
      </svg>
      <figcaption>Caixa acumulado, do mês 0 ao mês {v.length - 1}. O ponto mais baixo é {reais(v[fundo]!)}, no mês {fundo}.</figcaption>
    </figure>
  );
}

export function CalculadoraCaixa() {
  const { v, campo, mexeu } = useCampos({ inicio: '120.000', margem: '25.000', custo: '15.000', atraso: '2', taxa: '12' });
  const inicio = lerPositivo(v.inicio); const margem = lerPositivo(v.margem); const custo = lerPositivo(v.custo); const atraso = Math.round(lerPositivo(v.atraso) ?? 0); const taxa = lerNumero(v.taxa);
  const pronto = inicio !== null && margem !== null && custo !== null;
  const fluxo = pronto ? [-inicio, ...Array.from({ length: MESES }, (_, i) => (i < atraso ? 0 : margem) - custo)] : [0];
  const r = contaCaixa(fluxo, (taxa ?? 0) / 100);
  useMedir('caixa', pronto ? (r.retorno === null ? 'nao_paga' : 'paga') : null, mexeu);
  const resumo = [['Dinheiro que você precisa ter', reais(r.reserva)], ['Mês em que o programa se paga', r.retorno === null ? `Não se paga em ${MESES} meses` : `Mês ${r.retorno}`], [`Soma dos ${MESES} meses`, reais(r.nominal)], ...(r.vpl !== null && taxa ? [[`A mesma soma em dinheiro de hoje, a ${v.taxa}% ao ano`, reais(r.vpl)]] : [])];
  return (
    <Quadro titulo="Calcule o caixa de 36 meses"
      campos={<>
        <Campo rotulo="Gasto antes de começar, em R$" {...campo('inicio')} />
        <Campo rotulo="Margem nova por mês, em R$" {...campo('margem')} />
        <Campo rotulo="Custo por mês, em R$" {...campo('custo')} />
        <Campo rotulo="Meses até a margem aparecer" {...campo('atraso')} />
        <Campo rotulo="Taxa de desconto ao ano, em %" {...campo('taxa')} />
      </>}
      saida={!pronto ? 'Preencha o gasto inicial, a margem e o custo.' : <><strong>{r.retorno === null ? `Não se paga em ${MESES} meses.` : `Se paga no mês ${r.retorno}.`}</strong> Até lá, a empresa precisa ter {reais(r.reserva)} em caixa.</>}
      nota="Margem nova é só a que não existiria sem o programa, já sem o custo dos prêmios usados. Simulação para estudo, sem impostos.">
      {pronto ? <>
        <Curva v={r.acumulado} />
        <VerConta><Tabela rotulo="Resumo" colunas={['Item', 'Valor']} linhas={resumo} /><Tabela rotulo="Caixa acumulado a cada seis meses" colunas={['Mês', 'Caixa acumulado']} linhas={r.acumulado.flatMap((n, i) => (i % 6 === 0 ? [[`Mês ${i}`, reais(n)]] : []))} /></VerConta>
        <Acoes calculo="caixa" copiar={() => resumo.map((l) => l.join(': ')).join('\n')} outras={[{ rotulo: 'Baixar planilha', fazer: () => baixar('caixa.csv', 'text/csv', paraCsv([['Mês', 'Entrada menos saída', 'Caixa acumulado'], ...fluxo.map((n, i) => [i, n, r.acumulado[i]!])])) }]} />
      </> : null}
    </Quadro>
  );
}

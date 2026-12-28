'use client';
// Pontos vencidos de um lote. Conta em lib/contas/quebra.ts.
import { lerPositivo } from '@/lib/contas/ler';
import { contaQuebra } from '@/lib/contas/quebra';
import { Campo, Quadro, inteiro } from '../Calculadoras';
import { Acoes, Tabela, VerConta, porcento, useCampos, useMedir } from './Base';

export function CalculadoraQuebra() {
  const { v, campo, mexeu } = useCampos({ criados: '102.000', estornoCredito: '2.000', usados: '73.000', estornoUso: '3.000', expirados: '20.000', validos: '10.000' });
  const n = (k: keyof typeof v) => lerPositivo(v[k]) ?? 0;
  const origem = n('criados') - n('estornoCredito'); const usados = n('usados') - n('estornoUso');
  const r = contaQuebra({ origem, usados, expirados: n('expirados'), validos: n('validos') });
  useMedir('quebra', r ? (r.fecha ? 'fecha' : 'nao_fecha') : null, mexeu);
  const linhas = [['Pontos criados, sem os cancelados', inteiro(origem)], ['Pontos usados, sem os devolvidos', inteiro(usados)], ['Vencidos', inteiro(n('expirados'))], ['Ainda válidos', inteiro(n('validos'))]];
  return (
    <Quadro titulo="Calcule os pontos vencidos"
      campos={<>
        <Campo rotulo="Pontos criados no lote" {...campo('criados')} />
        <Campo rotulo="Criados e depois cancelados" {...campo('estornoCredito')} />
        <Campo rotulo="Pontos usados" {...campo('usados')} />
        <Campo rotulo="Usados e depois devolvidos" {...campo('estornoUso')} />
        <Campo rotulo="Pontos vencidos" {...campo('expirados')} />
        <Campo rotulo="Pontos ainda válidos" {...campo('validos')} />
      </>}
      saida={!r ? 'Preencha os pontos criados.' : !r.fecha ? <><strong>A conta não fecha.</strong> {r.diferenca > 0 ? `Faltam ${inteiro(r.diferenca)} pontos` : `Sobram ${inteiro(-r.diferenca)} pontos`} nos registros. Ache a diferença antes de calcular a taxa.</> : <>Venceram <strong>{porcento(r.hoje)}</strong> do lote até hoje.{n('validos') ? ` Se ninguém usar o que resta, a taxa chega a ${porcento(r.limite)}.` : ' O lote terminou, e a taxa é final.'}</>}
      nota="Lote é o conjunto de pontos criados no mesmo período. Misturar lotes de meses diferentes muda a taxa sem que nada tenha mudado no uso.">
      {r ? <><VerConta><Tabela rotulo="Conta do lote" colunas={['Item', 'Pontos']} linhas={linhas} /></VerConta><Acoes calculo="quebra" copiar={() => linhas.map((l) => l.join(': ')).join('\n')} /></> : null}
    </Quadro>
  );
}

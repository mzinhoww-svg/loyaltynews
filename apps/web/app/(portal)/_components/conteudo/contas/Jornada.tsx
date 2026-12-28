'use client';
// Compras e dias até o primeiro prêmio. Conta em lib/contas/jornada.ts.
import { primeiraRecompensa } from '@/lib/contas/jornada';
import { lerPositivo } from '@/lib/contas/ler';
import { Campo, Quadro, inteiro } from '../Calculadoras';
import { Acoes, useCampos, useMedir } from './Base';

export function CalculadoraJornada() {
  const { v, campo, mexeu } = useCampos({ meta: '1.000', compra: '100', ponto: '2', intervalo: '14', credito: '2', entrega: '3', validade: '180' });
  const n = (k: keyof typeof v) => lerPositivo(v[k]);
  const ganho = (n('compra') ?? 0) * (n('ponto') ?? 0); const meta = n('meta') ?? 0; const intervalo = n('intervalo') ?? 0; const validade = n('validade');
  const pronto = ganho > 0 && meta > 0 && intervalo > 0;
  const r = pronto ? primeiraRecompensa({ meta, ganho, intervalo, credito: n('credito') ?? 0, entrega: n('entrega') ?? 0, validadeDias: validade }) : null;
  useMedir('jornada', pronto ? (r ? 'alcanca' : 'nunca') : null, mexeu);
  const gasto = r ? r.compras * (n('compra') ?? 0) : 0;
  return (
    <Quadro titulo="Calcule o primeiro prêmio"
      campos={<>
        <Campo rotulo="Pontos do prêmio mais barato" {...campo('meta')} />
        <Campo rotulo="Valor de uma compra, em R$" {...campo('compra')} />
        <Campo rotulo="Pontos por real" {...campo('ponto')} />
        <Campo rotulo="Dias entre as compras" {...campo('intervalo')} />
        <Campo rotulo="Dias até o ponto aparecer" {...campo('credito')} />
        <Campo rotulo="Dias até receber o prêmio" {...campo('entrega')} />
        <Campo rotulo="Validade do ponto, em dias" dica="não vence" {...campo('validade')} />
      </>}
      saida={!pronto ? 'Preencha o prêmio, o valor da compra e o intervalo.' : r ? <><strong>{r.compras} {r.compras === 1 ? 'compra' : 'compras'}, {inteiro(r.dias)} dias.</strong> O cliente gasta R$ {inteiro(gasto)} até o primeiro prêmio.</> : <><strong>O cliente nunca chega nesse ritmo.</strong> Os primeiros pontos vencem antes de o prêmio ficar ao alcance.</>}
      nota="Conta com compras iguais e no mesmo intervalo, a partir da primeira. A validade começa no crédito do ponto.">
      {r ? <Acoes calculo="jornada" copiar={() => `Primeiro prêmio de ${inteiro(meta)} pontos: ${r.compras} compras, ${r.dias} dias, R$ ${inteiro(gasto)} em compras.`} /> : null}
    </Quadro>
  );
}

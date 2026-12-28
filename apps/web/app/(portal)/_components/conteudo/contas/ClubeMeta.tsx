'use client';
// Menor custo para chegar a uma meta de pontos por assinatura. Conta em lib/contas/clube.ts; preços em conteudo/planos-clubes.ts.
import { PLANOS } from '@/conteudo/planos-clubes';
import { custoDaMeta } from '@/lib/contas/clube';
import { lerPositivo } from '@/lib/contas/ler';
import { Campo, Quadro, inteiro } from '../Calculadoras';
import { Acoes, Escolha, Tabela, dataTxt, reais, useCampos, useMedir } from './Base';

const PROGRAMAS = [...new Set(PLANOS.map((p) => p.programa))].map((p) => [p, p] as const);

export function CalculadoraClubeMeta() {
  const { v, campo, mexeu } = useCampos({ programa: 'Smiles', falta: '12.000', prazo: '12', avulso: '' });
  const falta = lerPositivo(v.falta) ?? 0; const prazo = Number(v.prazo); const avulso = lerPositivo(v.avulso);
  const daqui = PLANOS.filter((p) => p.programa === v.programa);
  const alcancam = falta > 0 ? daqui.flatMap((p) => {
    if (p.mensal === null) return [];
    const c = custoDaMeta({ id: p.nome, mensal: p.mensal, entrada: 0, prazoMinimo: p.parcelas, multa: 0, creditos: Array.from({ length: prazo }, (_, i) => ({ mes: i + 1, pontos: p.pontos })) }, falta, prazo);
    return c.alcanca ? [{ nome: p.nome, mes: c.mes!, custo: c.custo!, sobra: c.sobra! }] : [];
  }) : [];
  if (avulso && falta > 0) alcancam.push({ nome: 'Comprar avulso, sem clube', mes: 0, custo: (avulso * falta) / 1000, sobra: 0 });
  alcancam.sort((a, b) => a.custo - b.custo);
  const melhor = alcancam[0];
  useMedir('clube', melhor ? (melhor.mes === 0 ? 'avulso' : 'clube') : 'nenhum', mexeu);
  const linhas = [
    ...alcancam.map((p) => [p.nome, p.mes === 0 ? 'Na hora' : `Mês ${p.mes}`, reais(p.custo, 2), reais((1000 * p.custo) / falta, 2), inteiro(p.sobra)]),
    ['Não contratar', 'Não chega', reais(0, 2), 'Não se aplica', '0'],
    ...daqui.filter((p) => p.mensal !== null && !alcancam.some((a) => a.nome === p.nome)).map((p) => [p.nome, 'Não chega no prazo', 'Não se aplica', 'Não se aplica', '0']),
    ...daqui.filter((p) => p.mensal === null).map((p) => [p.nome, 'Fora da conta', p.motivo ?? 'sem preço confirmado', 'Não se aplica', '0']),
  ];
  const COL = ['Opção', 'Quando chega', 'Total pago', 'Cada mil da meta', 'Sobra em pontos'];
  const lido = daqui.map((p) => p.lidoEm).sort()[0]!;
  return (
    <Quadro titulo="Compare os planos do clube"
      campos={<>
        <Escolha rotulo="Programa" {...campo('programa')} opcoes={PROGRAMAS} />
        <Campo rotulo="Pontos ou milhas que faltam" {...campo('falta')} />
        <Escolha rotulo="Prazo" {...campo('prazo')} opcoes={[['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses']]} />
        <Campo rotulo="Preço de mil na compra avulsa, em R$" dica="opcional" {...campo('avulso')} />
      </>}
      saida={!falta ? 'Diga quantos pontos faltam.' : melhor ? <><strong>{melhor.nome}</strong> chega por menos: {reais(melhor.custo, 2)} no total{melhor.mes ? `, no mês ${melhor.mes}` : ''}.</> : <><strong>Nenhum plano chega a tempo.</strong> Aumente o prazo ou compare com a compra avulsa.</>}
      nota={`Preços lidos em ${dataTxt(lido)}, sem promoção de adesão. No plano anual, a conta soma as 12 parcelas, mesmo que a meta chegue antes. Pontos de programas diferentes não compram a mesma passagem, por isso a comparação é dentro de cada um.`}>
      {falta ? <>
        <Tabela rotulo="Opções, da mais barata para a mais cara" colunas={COL} linhas={linhas} />
        <Acoes calculo="clube" copiar={() => [`${v.programa}: faltam ${inteiro(falta)} em ${prazo} meses`, ...linhas.map((l) => l.join(' | '))].join('\n')} />
      </> : null}
    </Quadro>
  );
}

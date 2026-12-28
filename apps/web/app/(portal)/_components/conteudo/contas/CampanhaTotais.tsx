'use client';
// Campanha com os totais dos dois grupos, em 30 e em 90 dias. Conta em lib/contas/campanha-total.ts.
import { contaTotais } from '@/lib/contas/campanha-total';
import { baixar, paraCsv } from '@/lib/contas/exportar';
import { lerNumero, lerPositivo } from '@/lib/contas/ler';
import { Campo, Quadro } from '../Calculadoras';
import { Acoes, Escolha, Grupo, Tabela, VerConta, porcento, reais, useCampos, useMedir } from './Base';

const FALTA: Record<string, string> = { 'com.pessoas': 'o número de pessoas que receberam', 'sem.pessoas': 'o número de pessoas que não receberam', 'com.custo': 'o custo do grupo que recebeu', 'sem.custo': 'o custo do grupo de comparação', 'com.margem': 'a margem do grupo que recebeu', 'sem.margem': 'a margem do grupo de comparação' };

export function CalculadoraCampanhaTotais() {
  const { v, campo, mexeu } = useCampos({
    comPessoas: '8.000', com30: '88.000', com90: '259.000', comCusto: '6.000',
    semPessoas: '4.000', sem30: '40.000', sem90: '128.000', semCusto: '500',
    fixo: '2.000', reembolso: '0', previsto: '66,7', sorteio: 'sim',
  });
  const previsto = lerPositivo(v.previsto); const reembolso = lerPositivo(v.reembolso) ?? 0;
  const custoCom = lerPositivo(v.comCusto);
  const conta = (com: string, sem: string) => contaTotais({
    com: { pessoas: lerPositivo(v.comPessoas), margem: lerNumero(com), custo: custoCom === null ? null : custoCom - reembolso },
    sem: { pessoas: lerPositivo(v.semPessoas), margem: lerNumero(sem), custo: lerPositivo(v.semCusto) },
    fixo: lerPositivo(v.fixo) ?? 0, proporcaoPrevista: previsto === null ? null : previsto / 100, janelaEncerrada: true,
  });
  const curta = conta(v.com30, v.sem30);
  const longa = v.com90.trim() && v.sem90.trim() ? conta(v.com90, v.sem90) : null;
  const final = longa ?? curta;
  const dias = longa ? 90 : 30;
  const decide = v.sorteio === 'sim';
  useMedir('campanha-totais', final.ok ? (final.resultado > 0 ? 'sobra' : final.resultado < 0 ? 'falta' : 'empate') : null, mexeu);
  const avisos = [
    ...(v.sorteio === 'nao' ? ['Sem sorteio, a diferença pode vir de quem já compraria mais. Não decida só por esta conta.'] : []),
    ...(v.sorteio === 'loja' ? ['O sorteio por loja pede outra conta: compare o resultado loja a loja antes de decidir.'] : []),
    ...(curta.ok && curta.sorteio === 'desvio' ? ['Os grupos fugiram da divisão prevista. Descubra por que antes de ler o resultado.'] : []),
    ...(longa === null ? ['Falta a janela de 90 dias. Ela mostra se a compra foi nova ou só adiantada.'] : []),
  ];
  const linhas = ([['30 dias', curta], ['90 dias', longa]] as const).flatMap(([nome, r]) => (r?.ok ? [[nome, reais(r.margemAdicional), reais(r.investimento), reais(r.resultado), r.retorno === null ? 'Não se aplica' : porcento(r.retorno)]] : []));
  const COL = ['Janela', 'Margem a mais', 'Custo a mais', 'Resultado', 'Retorno'];
  const frase = () => {
    if (!final.ok) return `Falta informar ${final.erros.map((e) => FALTA[e.campo] ?? e.motivo).slice(0, 2).join(' e ')}.`;
    const r = final.resultado;
    return <><strong>{r > 0 ? `Sobraram ${reais(r)}` : r < 0 ? `Faltaram ${reais(-r)}` : 'Deu empate'}</strong> em {dias} dias.{longa?.ok && curta.ok && curta.resultado > 0 && longa.resultado < 0 ? ` Em 30 dias parecia sobrar ${reais(curta.resultado)}: parte da compra só foi adiantada.` : ''}{decide ? '' : ' Leia o aviso abaixo antes de usar este número.'}</>;
  };
  return (
    <Quadro titulo="Com os totais dos dois grupos"
      campos={<>
        <Grupo titulo="Recebeu a campanha">
          <Campo rotulo="Pessoas" {...campo('comPessoas')} />
          <Campo rotulo="Margem em 30 dias, em R$" {...campo('com30')} />
          <Campo rotulo="Margem em 90 dias, em R$" dica="ainda não sei" {...campo('com90')} />
          <Campo rotulo="Custo dos benefícios, em R$" {...campo('comCusto')} />
        </Grupo>
        <Grupo titulo="Não recebeu">
          <Campo rotulo="Pessoas" {...campo('semPessoas')} />
          <Campo rotulo="Margem em 30 dias, em R$" {...campo('sem30')} />
          <Campo rotulo="Margem em 90 dias, em R$" dica="ainda não sei" {...campo('sem90')} />
          <Campo rotulo="Custo dos benefícios, em R$" {...campo('semCusto')} />
        </Grupo>
        <Grupo titulo="A campanha">
          <Campo rotulo="Custo fixo, em R$" {...campo('fixo')} />
          <Campo rotulo="Reembolso do parceiro, em R$" {...campo('reembolso')} />
          <Campo rotulo="Parte prevista para receber, em %" dica="opcional" {...campo('previsto')} />
          <Escolha rotulo="Os grupos foram sorteados?" {...campo('sorteio')} opcoes={[['sim', 'Sim, por pessoa'], ['loja', 'Sim, por loja'], ['nao', 'Não']]} />
        </Grupo>
      </>}
      saida={frase()}
      nota="Use a margem já sem devoluções e antes do benefício. O grupo menor é ampliado para o tamanho do outro antes da conta. O resultado não traz a margem de erro.">
      {avisos.length ? <ul className="ct-avisos">{avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
      {linhas.length ? <>
        <VerConta><Tabela rotulo="Resultado por janela" colunas={COL} linhas={linhas} /></VerConta>
        <Acoes calculo="campanha-totais" copiar={() => [COL.join(' | '), ...linhas.map((l) => l.join(' | ')), ...avisos].join('\n')}
          outras={[{ rotulo: 'Baixar planilha', fazer: () => baixar('campanha.csv', 'text/csv', paraCsv([['Janela (dias)', ...COL.slice(1)], ...([[30, curta], [90, longa]] as const).flatMap(([d, r]) => (r?.ok ? [[d, r.margemAdicional, r.investimento, r.resultado, r.retorno]] : []))])) }]} />
      </> : null}
    </Quadro>
  );
}

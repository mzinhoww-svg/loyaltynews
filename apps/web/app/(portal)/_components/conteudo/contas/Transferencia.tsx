'use client';
// "Suas milhas chegam a tempo?": teto do bônus, crédito em partes e a data da emissão. Conta em lib/contas/transferencia.ts.
import { baixar, paraIcs } from '@/lib/contas/exportar';
import { lerNumero, lerPositivo } from '@/lib/contas/ler';
import { contaTransferencia, type Parte, type Transferencia } from '@/lib/contas/transferencia';
import type { Faixa } from '@/lib/contas/tipos';
import { Campo, Quadro, inteiro } from '../Calculadoras';
import { Acoes, Grupo, Tabela, VerConta, dataTxt, porcento, reais, somarDias, useCampos, useMedir } from './Base';

const faixaTxt = (f: Faixa) => (f.min === f.max ? inteiro(f.min) : `de ${inteiro(f.min)} a ${inteiro(f.max)}`);

export function CalculadoraTransferencia({ hoje }: { hoje: string }) {
  const { v, campo, mexeu } = useCampos({
    pontos: '100.000', razao: '1', bonus: '80', teto: '50.000', usado: '0',
    creditoBase: somarDias(hoje, 2), data1: somarDias(hoje, 20), fracao1: '100', data2: '', fracao2: '',
    saldo: '0', meta: '140.000', emissao: somarDias(hoje, 10), abandonado: '', despesas: '',
  });
  const partes: Parte[] = [[v.data1, v.fracao1], [v.data2, v.fracao2]].filter(([d, f], i) => i === 0 ? d || f : d).map(([d, f]) => { const n = lerPositivo(f!); return { fracao: n === null ? null : n / 100, credito: d || null }; });
  const bonus = lerPositivo(v.bonus);
  const semTeto = v.teto.trim() === '';
  const r = contaTransferencia({
    pontos: lerPositivo(v.pontos) ?? 0, razao: lerPositivo(v.razao) ?? 0, bonus: (bonus ?? 0) / 100, teto: semTeto ? null : lerPositivo(v.teto), usado: lerPositivo(v.usado),
    creditoBase: v.creditoBase || null, partes, saldo: lerPositivo(v.saldo) ?? 0, meta: lerPositivo(v.meta) || null, data: v.emissao || null,
    abandonado: lerNumero(v.abandonado), despesas: lerPositivo(v.despesas), cadastroNoPrazo: true,
  });
  const erroDe = (c: string) => (r.ok ? undefined : r.erros.find((e) => e.campo === c)?.motivo);
  const meta = lerPositivo(v.meta) || 0; const saldo = lerPositivo(v.saldo) ?? 0;
  const quando = v.emissao ? `Em ${dataTxt(v.emissao)}` : 'No fim';
  useMedir('transferencia', r.ok ? r.decisao ?? 'sem_meta' : null, mexeu);

  const frase = (t: Transferencia) => {
    const tem = { min: saldo + t.naData.min, max: saldo + t.naData.max }; const falta = inteiro(t.falta?.max ?? 0);
    switch (t.decisao) {
      case 'guardar': return <><strong>Você já tem milhas para esta emissão.</strong> Não precisa transferir agora.</>;
      case 'transferir': return <><strong>Dá tempo.</strong> {quando}, você terá pelo menos {inteiro(tem.min)} milhas, e a passagem pede {inteiro(meta)}.</>;
      case 'depende': return <><strong>Depende do que você não sabe.</strong> {quando}, você terá entre {inteiro(tem.min)} e {inteiro(tem.max)} milhas. A passagem pede {inteiro(meta)}.</>;
      case 'chega_tarde': return <><strong>O total alcança, mas só depois.</strong> {quando}, faltam {falta} milhas.</>;
      case 'vence_antes': return <><strong>Parte das milhas vence antes.</strong> {quando}, faltam {falta} milhas.</>;
      case 'completar': return <><strong>Mesmo com todo o bônus, faltam milhas.</strong> {quando}, faltam {falta}.</>;
      default: return <>Chegam <strong>{inteiro(t.noFim.max)}</strong> milhas no total: {inteiro(t.base)} da transferência e {faixaTxt(t.bonus)} de bônus.</>;
    }
  };
  const marcos = [
    ...(v.creditoBase ? [{ data: v.creditoBase, nome: 'Entram as milhas da transferência' }] : []),
    ...partes.flatMap((p, i) => (p.credito ? [{ data: p.credito, nome: partes.length > 1 ? `Entra a parte ${i + 1} do bônus` : 'Entra o bônus' }] : [])),
    ...(v.emissao ? [{ data: v.emissao, nome: 'Você quer emitir' }] : []),
  ].sort((a, b) => a.data.localeCompare(b.data));
  const linhas = r.ok ? [
    ['Milhas da transferência', inteiro(r.base)], ['Bônus depois do teto', faixaTxt(r.bonus)], ['Bônus de verdade', porcento(r.bonusEfetivo)],
    ['Total quando tudo entrar', faixaTxt(r.noFim)], ...(v.emissao ? [[`Entram até ${dataTxt(v.emissao)}`, faixaTxt(r.naData)]] : []), ['Saldo que você já tinha', inteiro(saldo)],
    ...(r.custoPorMil !== null ? [['Custo de cada mil milhas que você usa', reais(r.custoPorMil, 2)]] : []),
  ] : [];
  const texto = () => ['Conta de transferência de pontos', `Pontos: ${v.pontos}. Milhas por ponto: ${v.razao}. Bônus: ${v.bonus}%. Teto: ${v.teto || 'sem teto'}.`, ...marcos.map((m) => `${dataTxt(m.data)}: ${m.nome}`), ...linhas.map((l) => `${l[0]}: ${l[1]}`), 'Confira cada data no regulamento da campanha.'].join('\n');

  return (
    <Quadro titulo="Calcule a sua transferência"
      campos={<>
        <Grupo titulo="A transferência">
          <Campo rotulo="Pontos a transferir" {...campo('pontos')} erro={erroDe('pontos')} />
          <Campo rotulo="Milhas que cada ponto vira" {...campo('razao')} erro={erroDe('razao')} />
          <Campo rotulo="Bônus, em %" {...campo('bonus')} />
          <Campo rotulo="Teto do bônus, em milhas" dica="sem teto" {...campo('teto')} />
          <Campo rotulo="Teto que você já usou" dica="não sei" {...campo('usado')} />
        </Grupo>
        <Grupo titulo="As datas do regulamento">
          <Campo rotulo="Crédito da transferência" tipo="date" {...campo('creditoBase')} />
          <Campo rotulo="Crédito do bônus" tipo="date" {...campo('data1')} />
          <Campo rotulo="Parte do bônus nessa data, em %" dica="não sei" {...campo('fracao1')} erro={erroDe('partes')} />
          <Campo rotulo="Segunda data, se houver" tipo="date" {...campo('data2')} />
          <Campo rotulo="Parte na segunda data, em %" dica="não sei" {...campo('fracao2')} />
        </Grupo>
        <Grupo titulo="A viagem">
          <Campo rotulo="Milhas que você já tem" {...campo('saldo')} />
          <Campo rotulo="Milhas que a passagem pede" {...campo('meta')} />
          <Campo rotulo="Quando você quer emitir" tipo="date" {...campo('emissao')} />
          <Campo rotulo="Valor dos pontos na origem, em R$" dica="opcional" {...campo('abandonado')} />
          <Campo rotulo="Outras despesas, em R$" dica="opcional" {...campo('despesas')} />
        </Grupo>
      </>}
      saida={r.ok ? <>{frase(r)}{r.tetoPassou ? ' O teto já foi usado, e esta transferência não ganha bônus.' : r.bonus.max < Math.floor(r.base * ((bonus ?? 0) / 100)) ? ` Com o teto, o bônus de ${v.bonus}% vira ${porcento(r.bonusEfetivo)}.` : ''}</> : 'Confira os campos marcados.'}
      nota="A conta parte do regulamento que você digitou. Datas de crédito são prazos máximos: o bônus pode cair antes. O valor dos pontos na origem é o que você deixa de usar lá.">
      {r.ok ? <>
        {marcos.length > 1 ? <ol className="ct-marcos">{marcos.map((m) => <li key={m.nome}><time dateTime={m.data}>{dataTxt(m.data)}</time><span>{m.nome}</span></li>)}</ol> : null}
        <VerConta><Tabela rotulo="Conta da transferência" colunas={['Item', 'Valor']} linhas={linhas} /></VerConta>
        <Acoes calculo="transferencia" copiar={texto} outras={marcos.length ? [{ rotulo: 'Guardar no calendário', fazer: () => baixar('milhas.ics', 'text/calendar', paraIcs(marcos.map((m) => ({ data: m.data, titulo: m.nome === 'Você quer emitir' ? 'Emitir a passagem' : 'Conferir crédito das milhas', nota: 'Data digitada na calculadora do Loyalty News. Confira no regulamento.' })), new Date().toISOString())) }] : []} />
      </> : null}
    </Quadro>
  );
}

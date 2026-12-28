// Contas das calculadoras de gestão (/calculadoras) e dos guias "Sua campanha se paga?" e "Quanto custa encerrar um programa?".
// Taxas e pesos entram como fração (0,12 = 12%). Mudou a conta aqui, mude também a planilha e os dois guias.

export interface EntradaCampanha { pessoas: number; taxaCom: number; taxaSem: number; margem: number; beneficio: number; custoFixo: number }
export interface ResultadoCampanha {
  comprasNovas: number;
  resultado: number;
  /** null quando o benefício consome a margem inteira: não há volume que empate. */
  paraEmpatar: number | null;
  /** Faixa de 95% do resultado. */
  minimo: number;
  maximo: number;
  decisao: 'ampliar' | 'repetir' | 'encerrar';
}

/** Grupos do mesmo tamanho, uma compra por pessoa; o benefício é pago em todas as compras de quem recebeu. */
export function contaCampanha({ pessoas, taxaCom, taxaSem, margem, beneficio, custoFixo }: EntradaCampanha): ResultadoCampanha | null {
  if (!(pessoas > 0) || !(margem > 0) || taxaCom > 1 || taxaSem > 1) return null;
  const com = Math.round(pessoas * taxaCom);
  const sem = Math.round(pessoas * taxaSem);
  const jaPago = sem * beneficio + custoFixo;
  const sobra = margem - beneficio;
  const lucroCom = (novas: number) => novas * sobra - jaPago;
  const erro = 1.96 * Math.sqrt((taxaCom * (1 - taxaCom) + taxaSem * (1 - taxaSem)) / pessoas);
  const pontas = [-erro, erro].map((e) => lucroCom(Math.round(pessoas * (taxaCom - taxaSem + e))));
  const minimo = Math.min(...pontas);
  const maximo = Math.max(...pontas);
  return {
    comprasNovas: com - sem,
    resultado: lucroCom(com - sem),
    paraEmpatar: sobra > 0 ? Math.ceil(jaPago / sobra) : null,
    minimo,
    maximo,
    decisao: minimo > 0 ? 'ampliar' : maximo < 0 ? 'encerrar' : 'repetir',
  };
}

export interface EntradaEncerramento { receita: number; peso: number; margem: number; economia: number; custoDeEncerrar: number; queda: number }
export interface ResultadoEncerramento { margemEmRisco: number; economiaNoAno: number; limite: number; resultado: number }

/** Quanto a compra dos participantes pode cair antes de a economia do primeiro ano sumir. */
export function contaEncerramento({ receita, peso, margem, economia, custoDeEncerrar, queda }: EntradaEncerramento): ResultadoEncerramento | null {
  if (peso > 1 || margem > 1 || queda > 1) return null;
  const margemEmRisco = receita * peso * margem;
  if (!(margemEmRisco > 0)) return null;
  const economiaNoAno = economia - custoDeEncerrar;
  return { margemEmRisco, economiaNoAno, limite: Math.max(0, economiaNoAno / margemEmRisco), resultado: economiaNoAno - margemEmRisco * queda };
}

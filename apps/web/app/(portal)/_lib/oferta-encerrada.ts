import { diaSP } from './dia-sp';

/**
 * Oferta que já acabou (21/12/2026): a matéria continua no ar como registro, mas o leitor precisa saber que o prazo passou. Lê o prazo no
 * próprio texto; na dúvida (sem data, datas de viagem, texto que não é de oferta) não avisa nada.
 */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const OFERTA = /b[ôo]nus|bonifica|cupo(?:m|ns)|desconto|promo[çc][ãa]o|promocional|oferta|pontos por real|milhas por real|cashback em dobro|upgrade ao clube/i;
/** Prazo de outra coisa (viagem, hospedagem, uso do benefício, crédito dos pontos): a frase não diz quando a oferta acaba. */
const OUTRO_PRAZO = /embarqu|viaja|viagens entre|voos entre|voar|hospedag|estadia|check-?in|per[íi]odo de viagem|creditad|cr[ée]dito dos|ser[ãa]o depositad|validade dos pontos|pontos expiram/i;
const DATA = /(?:at[ée]|termina(?:m)? em|encerra(?:m|-se)? em|acaba(?:m)? em|v[áa]lid[oa]s? (?:somente |apenas )?em|a)\s+(?:o dia\s+|as? \S+ (?:de|do dia)\s+)?(\d{1,2})(?:º)?(?:\s+de\s+([a-zç]+)(?:\s+de\s+(\d{4}))?|\/(\d{1,2})(?:\/(\d{4}))?)/gi;

export interface TextoDaMateria { title: string; subtitle?: string | undefined; summary?: string | undefined; body: ReadonlyArray<{ text: string }>; publishedAt: string }

/** Último dia da oferta (AAAA-MM-DD) quando ele já passou; null quando ainda vale ou quando o texto não permite afirmar. */
export function ofertaEncerradaEm(a: TextoDaMateria, agora: Date = new Date()): string | null {
  if (!OFERTA.test(`${a.title} ${a.subtitle ?? ''}`)) return null;
  const pub = new Date(a.publishedAt);
  if (Number.isNaN(pub.getTime())) return null;
  const achado = { fim: '', noTitulo: false };
  const anota = (ano: number, mes: number, dia: number, titulo: boolean) => {
    const iso = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    if (iso > achado.fim) { achado.fim = iso; achado.noTitulo = titulo; } else if (iso === achado.fim) achado.noTitulo ||= titulo;
  };
  // "até sexta-feira (18)": dia do mês da publicação
  const curto = /at[ée] [a-zç-]+(?: [a-zç-]+)? \((\d{1,2})\)/i.exec(a.title);
  if (curto) anota(pub.getUTCFullYear(), pub.getUTCMonth() + 1, Number(curto[1]), true);
  for (const frase of [a.title, a.subtitle ?? '', a.summary ?? '', ...a.body.map((b) => b.text)].join('\n').split(/(?<=[.!?;])\s+|\n/)) {
    for (const m of frase.matchAll(DATA)) {
      const mes = m[2] ? MESES.indexOf(m[2].toLowerCase()) + 1 : Number(m[4]);
      const dia = Number(m[1]);
      if (mes < 1 || mes > 12 || dia < 1 || dia > 31) continue;
      let ano = Number(m[3] ?? m[5] ?? pub.getUTCFullYear());
      // sem ano escrito: "até 5 de janeiro" numa matéria de dezembro é do ano seguinte
      if (!m[3] && !m[5] && mes < pub.getUTCMonth() + 1 - 6) ano += 1;
      // prazo de outra coisa mais adiante: não dá para afirmar que tudo acabou
      if (OUTRO_PRAZO.test(frase)) continue;
      anota(ano, mes, dia, frase === a.title);
    }
  }
  // prazo anterior à publicação é contexto (campanha passada citada no texto), salvo quando está na própria manchete
  const { fim, noTitulo } = achado;
  return fim && (noTitulo || fim >= diaSP(a.publishedAt)) && fim < diaSP(agora.toISOString()) ? fim : null;
}

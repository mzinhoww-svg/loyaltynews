import { describe, expect, it } from 'vitest';
import { DESCRICAO_MAX, DESCRICAO_MIN, TITULO_MAX, descricaoSeo, primeiroQueCabe, tituloCurtoMateria } from '../app/(portal)/_lib/corte-texto';
import { INFO_DOCS } from '../app/(portal)/_lib/institutional';
import { EDITORIAS } from '../app/(portal)/_lib/editorias';
import { descricaoEvento, tituloEvento } from '../app/(portal)/_lib/events';
import { nomesDoPar, textosDoPar, tituloCampanha } from '../app/(portal)/_lib/seo-textos';
import type { EventItem } from '../app/(portal)/_lib/types';

const FIM_PENDURADO = /(?:[,;:–-]| (?:a|à|ao|aos|às|as|o|os|e|ou|de|do|da|dos|das|em|no|na|nos|nas|com|sem|para|por|que|até|entre|um|uma))$/i;

describe('título curto da matéria', () => {
  it('título que cabe não muda', () => expect(tituloCurtoMateria('Livelo dá até 12 pontos por real')).toBe('Livelo dá até 12 pontos por real'));

  // títulos publicados: abreviam sem perder dado
  it.each([
    ['Pesquisa da Livelo aponta que 87% dos usuários veem pontos como economia', 'Pesquisa da Livelo: 87% dos usuários veem pontos como economia'],
    ['Anac estende até 26 de fevereiro de 2027 consulta sobre slots em Congonhas', 'Anac estende até 26/2/2027 consulta sobre slots em Congonhas'],
    ['Em recuperação judicial, Casas Bahia perde R$ 4,477 bilhões no 3T26', 'Em recuperação judicial, Casas Bahia perde R$ 4,477 bi no 3T26'],
    ['Smiles lista resgates aos Estados Unidos a partir de 43.800 milhas', 'Smiles lista resgates aos EUA a partir de 43.800 milhas'],
  ])('%s', (longo, curto) => expect(tituloCurtoMateria(longo)).toBe(curto));

  // cortar qualquer um destes muda o que a manchete afirma
  it.each([
    'Amazon vende ventilador de coluna Hepta World a R$ 67,82 com cupom de desconto',
    'Comissão da Câmara aprova projeto contra promoção ‘nacional’ que exclui regiões',
    'Cade libera entrada da American Airlines na Azul com acordo de salvaguardas',
    'Club TAP Miles&Go libera até 170 mil milhas em planos anuais, diz blog',
    'Latam Pass e Shopee dão três milhas por real em compras nesta quarta-feira (11)',
  ])('não cabe nem abreviado, sai inteiro: %s', (t) => expect(tituloCurtoMateria(t)).toBe(t));
});

describe('versões do mais completo ao mais curto', () => {
  it('fica a primeira que cabe; se nenhuma couber, a última sai inteira', () => {
    expect(primeiroQueCabe(['a'.repeat(70), 'curto', 'x'])).toBe('curto');
    expect(primeiroQueCabe(['uma frase longa demais', 'frase longa de verdade'], 12)).toBe('frase longa de verdade');
  });
});

describe('descrição', () => {
  const dentro = (t: string) => { expect(t.length, t).toBeGreaterThanOrEqual(DESCRICAO_MIN); expect(t.length, t).toBeLessThanOrEqual(DESCRICAO_MAX); };
  it('fica nas frases inteiras; o ponto do número não termina frase', () => {
    const uma = 'O programa cobra 43.800 milhas por trecho na rota para os Estados Unidos, com taxa à parte.';
    expect(descricaoSeo(`${uma} ${'Outra frase bem longa que passa do limite '.repeat(4)}`)).toBe(uma);
  });
  it('frase única e longa: começo com reticências, em palavra inteira', () => {
    const t = descricaoSeo('A GOL voltou a ligar Belo Horizonte a Maceió sem escalas em operação que começou no fim do ano e segue com voos regulares nos dias de maior procura até 28 de fevereiro de 2027, com horários variáveis.');
    dentro(t);
    expect(t).toMatch(/[\p{L}\d]…$/u);
  });
  it('curta demais recebe outro fato da página', () => {
    const t = descricaoSeo('Bancos e cartões.', 'Matérias da mais recente para a mais antiga, com data e fonte de cada uma.');
    expect(t).toMatch(/^Bancos e cartões\. Matérias/);
    dentro(t);
  });
  it('institucionais e editorias dentro dos limites', () => {
    for (const d of Object.values(INFO_DOCS)) dentro(descricaoSeo(d.descricao ?? d.lead));
    for (const e of EDITORIAS) dentro(descricaoSeo(e.description, 'Matérias da mais recente para a mais antiga.'));
  });
});

describe('título da campanha', () => {
  const c = (titulo: string, inicio: string) => ({ titulo, inicio });
  it('nome comprido encurta a frase, nunca o bônus nem a data', () => {
    const t = tituloCampanha(c('Transferência bonificada ALL Accor com até 22% de bônus', '2026-10-05'));
    expect(t).toBe('Transferência bonificada ALL Accor, até 22% (outubro de 2026)');
  });
  it('mês abreviado e, por fim, sem os parênteses do nome', () => {
    expect(tituloCampanha(c('Pontos Livelo para LATAM Pass com até 30% de bônus', '2026-12-10'))).toBe('Pontos Livelo para LATAM Pass com até 30% de bônus (dez/2026)');
    expect(tituloCampanha(c('Itaú (Pontos Itaú / Iupp) para Azul Fidelidade com até 100% de bônus', '2026-12-10'))).toBe('Itaú para Azul Fidelidade com até 100% de bônus (dez/2026)');
  });
  it('mesma oferta duas vezes no mês: cada uma com o dia de início', () => {
    const [a, b, outroMes] = [c('Resgate com desconto Esfera', '2026-12-19'), c('Resgate com desconto Esfera', '2026-12-21'), c('Resgate com desconto Esfera', '2026-11-21')];
    expect(tituloCampanha(a!, [a!, b!, outroMes!])).toBe('Resgate com desconto Esfera (início em 19/12/2026)');
    expect(tituloCampanha(b!, [a!, b!, outroMes!])).toBe('Resgate com desconto Esfera (início em 21/12/2026)');
    expect(tituloCampanha(outroMes!, [a!, b!, outroMes!])).toBe('Resgate com desconto Esfera (novembro de 2026)');
    const azul = [c('Pontos para Azul Fidelidade com 100% de bônus', '2026-12-10'), c('Pontos para Azul Fidelidade com 100% de bônus', '2026-12-16')];
    const titulos = azul.map((x) => tituloCampanha(x, azul));
    expect(new Set(titulos).size).toBe(2);
    for (const t of titulos) expect(t.length).toBeLessThanOrEqual(TITULO_MAX);
  });
});

describe('evento e par', () => {
  const ev = (o: Partial<EventItem>) => ({ slug: 's', title: 'WTM', startsAt: '2027-04-01', dateOnly: true, status: 'validado', ...o }) as EventItem;
  it('nome longo perde o final antes de perder a cidade; o nome fica', () => {
    const t = tituloEvento(ev({ title: 'Congresso Brasileiro de Agências e Operadoras 2027', city: 'Foz do Iguaçu' }));
    expect(t.length).toBeLessThanOrEqual(TITULO_MAX);
    expect(t).toMatch(/^Congresso Brasileiro de Agências/);
    expect(t).not.toMatch(FIM_PENDURADO);
  });
  it('frase curta ganha o que a página traz; evento on-line não fala em local', () => {
    expect(descricaoEvento(ev({ title: 'MOVE 2027', city: 'Londres' }))).toMatch(/^MOVE 2027 .*Veja data, local e como adicionar ao calendário\.$/);
    expect(descricaoEvento(ev({ title: 'Live', onlineDeclared: true }))).not.toContain('local');
  });
  it('par de nomes longos sem campanha no ar', () => {
    const resumo = { campanhas12m: 12, media12m: 77.5, maximo12m: 100, minimo12m: 60, intervaloDias: 14, diasDesdeUltima: 10, proximoBonus30d: null, veredito: { estado: 'x', frase: 'x', selo: 'x' }, vigenteAte: null };
    const campanha = { vistaEm: '2026-12-01T12:00:00Z', bonus: 80, ate: null, situacao: 'encerrada' as const, nota: null, todosOsParceiros: false, relampago: false, confirmadaPeloPrograma: false, link: 'https://x.test' };
    for (const chave of ['transfer_bonus|esfera|tap', 'transfer_bonus|bb|latampass', 'transfer_bonus|*|smiles']) {
      const d = { chave, slug: 'x', rotulo: 'x', campanhas: [campanha], resumo, proprias: 5 };
      const t = textosDoPar(d, nomesDoPar(d));
      expect(t.descricao.length, t.descricao).toBeGreaterThanOrEqual(DESCRICAO_MIN);
      expect(t.descricao.length, t.descricao).toBeLessThanOrEqual(DESCRICAO_MAX);
    }
  });
});

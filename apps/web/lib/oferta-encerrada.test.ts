import { describe, expect, it } from 'vitest';
import { ofertaEncerradaEm } from '../app/(portal)/_lib/oferta-encerrada';

const agora = new Date('2026-12-21T23:00:00Z');
const m = (title: string, texto: string, publishedAt = '2026-12-16T12:00:00Z') => ({ title, summary: texto, body: [], publishedAt });

describe('oferta encerrada', () => {
  it('prazo vencido no texto da oferta', () => {
    expect(ofertaEncerradaEm(m('Azul Fidelidade dá bônus de 40% a 100% em transferências até 18/12', 'x'), agora)).toBe('2026-12-18');
    expect(ofertaEncerradaEm(m('Smiles dá bônus de até 80%', 'A campanha vale até 20 de dezembro de 2026.'), agora)).toBe('2026-12-20');
    expect(ofertaEncerradaEm(m('Postos acrescentam 50% de bônus até sexta-feira (18)', 'x'), agora)).toBe('2026-12-18');
  });
  it('ainda vale: no último dia e com prazo adiante, inclusive no ano seguinte sem ano escrito', () => {
    expect(ofertaEncerradaEm(m('Cupom de 20%', 'Válido até 21 de dezembro.'), agora)).toBeNull();
    expect(ofertaEncerradaEm(m('Bônus de 50%', 'A primeira fase vai até 18 de dezembro. A segunda vale até 31 de janeiro.'), agora)).toBeNull();
  });
  it('na dúvida não avisa: prazo de viagem, notícia que não é oferta e campanha antiga citada', () => {
    expect(ofertaEncerradaEm(m('Hotéis com 25% de desconto', 'Para check-in até 18 de dezembro.'), agora)).toBeNull();
    expect(ofertaEncerradaEm(m('Comissão aprova projeto', 'Emendas até 18 de dezembro.'), agora)).toBeNull();
    expect(ofertaEncerradaEm(m('Livelo tem novo bônus', 'A campanha anterior foi até 2 de dezembro.'), agora)).toBeNull();
  });
});

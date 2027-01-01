import { describe, expect, it } from 'vitest';
import { identidadeDoPar, type ParPublico } from '../app/api/_lib/campanhas-publicas';
import { transferenciasDoPrograma } from '../app/(portal)/_lib/transferencias-programa';

const p = (o: string | null, d: string, x: Partial<ParPublico> = {}): ParPublico => ({
  ...identidadeDoPar(`transfer_bonus|${o ?? '*'}|${d}`), slug: `${o ?? 'todos'}-${d}`, chave: `transfer_bonus|${o ?? '*'}|${d}`, tipo: 'transfer_bonus', campanhas12m: 5,
  veredito: { estado: 'media', frase: '', selo: '' }, minimoBonus12m: null, intervaloDias: null, diasDesdeUltima: null, mediaBonus12m: 70, maiorBonus12m: null,
  ultima: { bonus: 90, vistaEm: '2026-12-23T12:00:00Z' }, vigente: null, vigenteAte: null, proximoBonus30d: null, ...x,
});
const noAr = (bonus: number | null) => ({ vigente: { bonus, posicao: null, nota: null, todosOsParceiros: false } });

describe('transferências na página do programa', () => {
  it('separa quem chega de quem sai e deixa de fora "todos os parceiros" e outros programas', () => {
    const t = transferenciasDoPrograma('smiles', 'Smiles', [p(null, 'smiles'), p('esfera', 'smiles'), p('livelo', 'smiles', { campanhas12m: 26 }), p('smiles', 'all'), p('itau', 'azul')])!;
    expect(t.recebe.map((l) => l.nome)).toEqual(['Livelo', 'Esfera']);
    expect(t.recebe[0]!.href).toBe('/indicadores/transferencias/livelo-smiles');
    expect(t.envia).toHaveLength(1);
    expect(t.abertura).toBe('Não há bônus para transferir pontos para Smiles registrado no ar agora. O último foi registrado em 23/12/2026, com até 90%.');
  });
  it('com bônus no ar, ele vem primeiro e a frase traz o maior', () => {
    const t = transferenciasDoPrograma('smiles', 'Smiles', [p('livelo', 'smiles', { campanhas12m: 26 }), p('itau', 'smiles', noAr(80)), p('esfera', 'smiles', noAr(null))])!;
    expect(t.recebe.at(-1)!.nome).toBe('Livelo');
    expect(t.abertura).toBe('Há bônus para transferir pontos para Smiles agora, de até 80%.');
  });
  it('dado ausente some da frase', () => {
    expect(transferenciasDoPrograma('smiles', 'Smiles', [p('livelo', 'smiles', { ultima: null })])!.abertura).toBe('Não há bônus para transferir pontos para Smiles registrado no ar agora.');
    expect(transferenciasDoPrograma('smiles', 'Smiles', [p('smiles', 'all')])!.abertura).toBeNull();
  });
  it('sem id ou sem pares, nada', () => {
    expect(transferenciasDoPrograma(null, 'X', [p('livelo', 'smiles')])).toBeNull();
    expect(transferenciasDoPrograma('dotz', 'Dotz', [p('livelo', 'smiles')])).toBeNull();
  });
});

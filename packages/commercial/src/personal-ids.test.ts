// Ids de lead, contato e conta nunca são reaproveitados, mesmo depois de apagar o registro e recarregar o estado do banco (dados MOCK).
import { describe, expect, it } from 'vitest';
import { Crm } from './crm';
import { SNAPSHOT_VERSION, maxSeq } from './snapshot';

const NOW = '2030-01-01T12:00:00Z';
const pessoa = (n: number) => ({ name: `Pessoa ${n}`, company: 'Empresa MOCK', email: `p${n}@example.invalid` });
/** Recarrega como o adaptador do banco: sem o contador (seq: 0), só com as linhas que sobraram. */
const recarregar = (antes: Crm, semId: string): Crm => {
  const s = antes.snapshot();
  const crm = new Crm();
  crm.load({ ...s, version: SNAPSHOT_VERSION, seq: 0, leads: s.leads.filter((l) => l.id !== semId), contacts: (s.contacts ?? []).filter((c) => c.id !== semId) });
  return crm;
};

describe('id de dado pessoal', () => {
  it('apagar o ÚLTIMO lead não devolve o id dele ao próximo', () => {
    const crm = new Crm();
    crm.captureLead(pessoa(1), NOW);
    const apagado = crm.captureLead(pessoa(2), NOW);
    const novo = recarregar(crm, apagado.id).captureLead(pessoa(3), NOW);
    expect(novo.id).not.toBe(apagado.id);
    expect(novo.id).toMatch(/^lead-\d+-r[0-9a-f]{12}$/);
  });
  it('apagar o último contato não devolve o id dele ao próximo', () => {
    const crm = new Crm();
    const conta = crm.createAccount('Conta MOCK', NOW);
    const base = { accountId: conta.id, basis: 'legitimo_interesse' as const };
    const apagado = crm.addContact({ ...base, name: 'A', email: 'a@example.invalid' }, NOW);
    const novo = recarregar(crm, apagado.id).addContact({ ...base, name: 'B', email: 'b@example.invalid' }, NOW);
    expect(novo.id).not.toBe(apagado.id);
  });
  it('apagar a última conta não devolve o id dela à próxima (criada direto ou vinda de um lead)', () => {
    const crm = new Crm();
    const apagada = crm.createAccount('Conta MOCK apagada', NOW);
    const s = crm.snapshot();
    const recarregado = () => { const c = new Crm(); c.load({ ...s, seq: 0, accounts: [] }); return c; };
    const direta = recarregado().createAccount('Conta MOCK nova', NOW);
    expect(direta.id).not.toBe(apagada.id);
    expect(direta.id).toMatch(/^acc-\d+-r[0-9a-f]{12}$/);
    const outro = recarregado();
    expect(outro.convertLead(outro.captureLead(pessoa(1), NOW).id, NOW).account.id).toMatch(/^acc-\d+-r[0-9a-f]{12}$/);
  });
  it('o contador segue crescendo e lê os dois formatos de id; ids antigos continuam válidos', () => {
    expect(maxSeq(['lead-3', 'ctt-9-r0123456789ab', 'acc-7', 'uuid-sem-numero'])).toBe(9);
    expect(maxSeq(['lead-2-r000000000000'])).toBe(2);
    const crm = new Crm();
    crm.load({ version: SNAPSHOT_VERSION, seq: 0, accounts: [], opportunities: [], leads: [{ ...new Crm().captureLead(pessoa(1), NOW), id: 'lead-41' }] });
    expect(crm.captureLead(pessoa(2), NOW).id).toMatch(/^lead-42-r/);
    expect(crm.qualifyLead('lead-41').status).toBe('qualificado');
  });
  it('muitos registros do mesmo contador não repetem id', () => {
    const ids = new Set(Array.from({ length: 500 }, () => new Crm().captureLead(pessoa(1), NOW).id));
    expect(ids.size).toBe(500);
  });
});

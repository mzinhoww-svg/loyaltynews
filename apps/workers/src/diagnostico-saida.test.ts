// Diagnóstico da saída da redação (23/12/2026): diz por que um rascunho virou invalid_model_output, sem mudar nada.
import { describe, expect, it } from 'vitest';
import { parseModelJson } from '@ln/editorial';
import { diagnosticarSaida } from './editorial-factory';

const ok = JSON.stringify({ headline: 'T', body: 'B', claims: [{ id: 'c1', kind: 'fact', text: 'x', evidenceIds: ['e1'] }] });
const rodar = (text: string, task: Parameters<typeof diagnosticarSaida>[0] = 'draft') => {
  const linhas: string[] = [];
  diagnosticarSaida(task, 'claude-haiku-5-5', text, 100, (m) => linhas.push(m));
  return linhas;
};

describe('diagnosticarSaida', () => {
  it('saída válida não gera log, e só a redação é diagnosticada', () => {
    expect(rodar(ok)).toEqual([]);
    expect(rodar('lixo', 'factcheck')).toEqual([]);
  });
  it('JSON que não abre: mostra o fim do texto (corte ou formato)', () => {
    const [l] = rodar('{"headline": "T", "body": "corpo cortado no mei');
    expect(l).toContain('motivo=json_invalido');
    expect(l).toContain('cortado no mei');
  });
  it('campo ausente e claim com tipo fora da lista', () => {
    expect(rodar('{"headline":"T","claims":[]}')[0]).toContain('campos=body');
    const l = rodar(JSON.stringify({ headline: 'T', body: 'B', claims: [{ id: 'c1', kind: 'claim', text: 'x', evidenceIds: [] }] }))[0];
    expect(l).toContain('motivo=claim_invalido');
    expect(l).toContain('kind=claim');
  });
});

describe('parseModelJson repara quebra de linha crua dentro de string', () => {
  it('quebra crua no corpo vira \\n e o objeto abre igual', () => {
    const cru = '{"headline": "T", "body": "Primeiro parágrafo.\n\nSegundo\tparágrafo.", "claims": []}';
    expect(parseModelJson(cru)).toEqual({ headline: 'T', body: 'Primeiro parágrafo.\n\nSegundo\tparágrafo.', claims: [] });
  });
  it('quebras fora de string e escapes já corretos ficam como estão; aspas soltas seguem nulas', () => {
    expect(parseModelJson('{\n  "a": "x\\"y\\n"\n}')).toEqual({ a: 'x"y\n' });
    expect(parseModelJson('{"body": "ele disse "oi" e saiu"}')).toBeNull();
  });
});

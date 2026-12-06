import { describe, expect, it } from 'vitest';
import { MOTIVO_MAX, PAPEIS_RETIRADA, interpretarRetirada, pedidoDeRetirada, type RespostaRetirada } from './retirada-view';
import type { RespostaApi } from './backend';

const okR = (body: RespostaRetirada): RespostaApi<RespostaRetirada> => ({ status: 200, ok: true, body });
const erro = (status: number, code: string, message: string): RespostaApi<RespostaRetirada> => ({ status, ok: false, body: { error: { code, message } } });

describe('retirada: pedido do formulário', () => {
  it('só chefia', () => {
    expect(PAPEIS_RETIRADA).toEqual(['admin', 'editor_chefe']);
  });
  it('simulação: um alvo válido basta; motivo não é pedido', () => {
    expect(pedidoDeRetirada({ tipo: 'fonte', valor: ' mestre-das-milhas ', confirmar: false })).toEqual({ ok: true, corpo: { fonte: 'mestre-das-milhas', confirmar: false } });
    expect(pedidoDeRetirada({ tipo: 'url', valor: 'https://x.example/a', confirmar: false })).toEqual({ ok: true, corpo: { url: 'https://x.example/a', confirmar: false } });
  });
  it('alvo inválido: recusa dizendo que nada foi apagado', () => {
    for (const c of [{ tipo: 'fonte', valor: 'Mestre' }, { tipo: 'fonte', valor: '' }, { tipo: 'url', valor: 'http://x.example' }, { tipo: 'url', valor: 'https://' }, { tipo: 'tudo', valor: 'x' }]) {
      const r = pedidoDeRetirada({ ...c, confirmar: false });
      expect(r.ok, JSON.stringify(c)).toBe(false);
      if (!r.ok) expect(r.erro).toContain('Nada foi apagado');
    }
  });
  it('retirada: exige confirmação marcada e motivo de 5 a 500 caracteres', () => {
    const base = { tipo: 'fonte', valor: 'abemf', confirmar: true };
    expect(pedidoDeRetirada({ ...base, motivo: 'Pedido do site.' }).ok).toBe(false);
    expect(pedidoDeRetirada({ ...base, confirmo: 'sim', motivo: 'ok' }).ok).toBe(false);
    expect(pedidoDeRetirada({ ...base, confirmo: 'sim', motivo: 'x'.repeat(MOTIVO_MAX + 1) }).ok).toBe(false);
    expect(pedidoDeRetirada({ ...base, confirmo: 'sim', motivo: '  Pedido do site.  ' })).toEqual({ ok: true, corpo: { fonte: 'abemf', confirmar: true, motivo: 'Pedido do site.' } });
  });
});

describe('retirada: leitura da resposta', () => {
  it('simulação, retirada e nada casou', () => {
    expect(interpretarRetirada(okR({ alvo: { fonte: 'abemf' }, itens: 2, confirmado: false }))).toEqual({ ok: true, itens: 2, mensagem: expect.stringContaining('Simulação: 2 item(ns) da fonte abemf seriam apagados') });
    expect(interpretarRetirada(okR({ alvo: { url: 'https://x.example/a' }, itens: 1, confirmado: true })).mensagem).toContain('Retirada feita: 1 item(ns) do endereço https://x.example/a');
    expect(interpretarRetirada(okR({ alvo: { fonte: 'abemf' }, itens: 0, confirmado: true })).mensagem).toContain('Nada foi apagado');
  });
  it('recusa (4xx) diz que nada foi apagado; falha (5xx) diz que não dá para confirmar', () => {
    const r403 = interpretarRetirada(erro(403, 'FORBIDDEN', 'Sem permissão para esta ação.'));
    expect(r403).toEqual({ ok: false, mensagem: 'Nada foi apagado: Sem permissão para esta ação.' });
    const r503 = interpretarRetirada(erro(503, 'UNAVAILABLE', 'indisponível'));
    expect(r503.ok).toBe(false);
    expect(r503.mensagem).toContain('Não foi possível confirmar a retirada');
  });
});

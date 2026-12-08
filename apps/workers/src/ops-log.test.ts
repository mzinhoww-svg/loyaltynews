import { describe, expect, it } from 'vitest';
import { opsLines, startOpsLog, OPS_LOG_ACTION } from './ops-log';

describe('ops-log (L-11: linhas operacionais no banco)', () => {
  it('seleciona só linhas operacionais, saneia credenciais de URL e PEM, e corta em 500', () => {
    const out = opsLines([
      '[workers] fábrica autônoma: art_1 fonte=x status=aprovado publicação=published',
      '[workers] ALERTA fábrica: tudo_bloqueado',
      '[workers] social linkedin: art_2 failed motivo=x',
      '[workers] conexão falhou: postgres://user:segredo@host/db',
      `[workers] erro ${'a'.repeat(900)}`,
    ].join('\n'));
    expect(out).toHaveLength(4);
    expect(out[0]).toContain('ALERTA');
    expect(out.join(' ')).not.toContain('segredo');
    expect(out[3]!.length).toBeLessThanOrEqual(500);
  });

  it('grava com teto diário e deixa a saída passar intacta', async () => {
    const rows: Array<{ action: string; detail: string }> = [];
    const written: string[] = [];
    const stream = { write: (c: unknown) => { written.push(String(c)); return true; } };
    const stop = startOpsLog({ appendAudit: async (a) => { rows.push(a); } }, { streams: [stream], maxPerDay: 2, now: () => new Date('2026-12-06T10:00:00Z') });
    for (let i = 0; i < 5; i++) stream.write(`[workers] ALERTA ${i}\n`);
    stream.write('[workers] linha comum\n');
    stop();
    await new Promise((r) => setTimeout(r, 0));
    expect(written).toHaveLength(6);
    expect(rows.map((r) => r.detail)).toEqual(['[workers] ALERTA 0', '[workers] ALERTA 1', expect.stringContaining('teto diário de 2')]);
    expect(rows.every((r) => r.action === OPS_LOG_ACTION)).toBe(true);
  });

  it('falha ao gravar não atrapalha a saída', () => {
    const written: string[] = [];
    const stream = { write: (c: unknown) => { written.push(String(c)); return true; } };
    const stop = startOpsLog({ appendAudit: async () => { throw new Error('banco fora'); } }, { streams: [stream] });
    expect(stream.write('[workers] erro x\n')).toBe(true);
    stop();
    expect(written).toEqual(['[workers] erro x\n']);
  });
});

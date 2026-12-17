import { describe, expect, it } from 'vitest';
import Lista from './page';
import Par from './[par]/page';
import Milheiro from '../milheiro/page';
import Cartoes from '../cartoes/page';
import Programa from '../programas/[programa]/page';
import { GET as planilha } from './[par]/planilha/route';

describe('páginas públicas de transferências (Fase 2)', () => {
  it('desligadas junto com o Market Data: as duas respondem "não encontrada"', async () => {
    await expect(Lista({ searchParams: Promise.resolve({}) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Cartoes()).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Milheiro()).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Par({ params: Promise.resolve({ par: 'transfer_bonus|livelo|smiles' }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Programa({ params: Promise.resolve({ programa: 'livelo' }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    const r = await planilha(new Request('http://x/indicadores/transferencias/livelo-smiles/planilha'), { params: Promise.resolve({ par: 'livelo-smiles' }) });
    expect(r.status).toBe(404);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
});

describe('edição de exemplo da The Loyal', () => {
  it('desligada junto com o Market Data: "não encontrada"', async () => {
    const { default: Exemplo } = await import('../../the-loyal/exemplo/page');
    await expect(Exemplo()).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});

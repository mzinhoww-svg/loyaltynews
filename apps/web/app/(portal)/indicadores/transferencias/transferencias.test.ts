import { describe, expect, it } from 'vitest';
import Lista from './page';
import Par from './[par]/page';

describe('páginas públicas de transferências (Fase 2)', () => {
  it('desligadas junto com o Market Data: as duas respondem "não encontrada"', async () => {
    await expect(Lista()).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Par({ params: Promise.resolve({ par: 'transfer_bonus|livelo|smiles' }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});

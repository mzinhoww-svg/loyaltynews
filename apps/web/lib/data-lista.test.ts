import { expect, it } from 'vitest';
import { maisRecente } from '../app/(portal)/_lib/data-lista';

const AGORA = Date.parse('2026-12-22T12:00:00Z');

it('devolve a maior data como a fonte a escreveu, mesmo com fusos e formatos diferentes', () => {
  expect(maisRecente(['2026-12-20', '2026-12-21T23:30:00-03:00', '2026-12-22T01:00:00Z'], AGORA)).toBe('2026-12-21T23:30:00-03:00');
});
it('data ausente, inválida ou futura não conta', () => {
  expect(maisRecente([null, undefined, '', 'ontem', '2027-01-10', '2026-12-01'], AGORA)).toBe('2026-12-01');
});
it('sem data confiável, nada', () => {
  expect(maisRecente([], AGORA)).toBeUndefined();
  expect(maisRecente([null, '2027-01-10'], AGORA)).toBeUndefined();
});

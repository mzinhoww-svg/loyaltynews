import { describe, expect, it } from 'vitest';
import { contar } from '../app/(portal)/_lib/contagem';
import { ancorasDasPartes } from '../app/(portal)/_lib/indice';

describe('contagem com plural', () => {
  it.each([[0, '0 resultados'], [1, '1 resultado'], [2, '2 resultados'], [1234, '1.234 resultados']] as const)('%i', (n, texto) => {
    expect(contar(n, 'resultado', 'resultados')).toBe(texto);
  });
});

describe('âncoras do índice das páginas institucionais', () => {
  it('usa o id do texto quando existe e cria um a partir do título quando não existe', () => {
    expect(ancorasDasPartes([{ heading: '1. Quem responde pelos seus dados' }, { heading: '8. Cookies e medição', id: 'cookies' }])).toEqual(['quem-responde-pelos-seus-dados', 'cookies']);
  });
  it('não repete âncora', () => {
    expect(ancorasDasPartes([{ heading: 'Anuncie' }, { heading: 'Anuncie' }])).toEqual(['anuncie', 'anuncie-2']);
  });
});

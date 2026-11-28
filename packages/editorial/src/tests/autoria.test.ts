import { test } from 'vitest';
import assert from 'node:assert/strict';
import { autoriaValida, separarAutoria } from '../rules/autoria';

const FONTE = 'Agência Câmara (Câmara dos Deputados)';

test('nomes passam: um ou vários, com partículas, iniciais, hífen e apóstrofo', () => {
  for (const nome of [
    'Ana Lima', 'Maria da Silva e João Souza', 'J. K. Souza', "Ana D'Ávila, Rui Sá-Carneiro e Zé dos Santos", 'Maria-José Ribeiro',
    "Paulo Sant'anna", 'Joana D’Arc', 'Antônio Gonçalves de Araújo Neto', 'Joa\u0303o Souza',
  ]) assert.equal(autoriaValida(nome), true, nome);
});

test('texto livre não passa (casos do parecer 104 e variações)', () => {
  for (const texto of [
    'Ana Lima. O diretor Fulano desviou dinheiro dos clientes',
    'Ana Lima, compre já com 90% de desconto em alfa.com.br',
    'Ana Lima que disse "a empresa é uma fraude"',
    'Ana Lima (11) 91234-5678',
    // frase colada por hífen ou apóstrofo
    'Fulano-roubou-os-clientes', 'Compre-já-com-desconto-em-alfa', 'Ana Fulano-desviou-dinheiro', "Fulano'roubou'os'clientes",
    'Ana Lima.', 'Ana Lima. Leia', 'Ana Lima; Rui Sá', 'Ana Lima - Leia', 'Ana Lima: Leia', 'Ana Lima!', 'Ana Lima/RS', 'Ana Lima 2',
    'Ana Lima ②', '“Ana Lima”', 'ana lima', 'Ana lima', 'Ana Lima e compre já', 'alfa.com.br', 'Alfa.Com', 'ana@alfa.com',
    'Ana Lima <b>', 'Ana  Lima', ' Ana Lima', 'Ana Lima ', 'Ana\u00a0Lima', 'Ana\u200bLima', 'Ana Lima\nOutra', 'A.', 'Ana L.', 'de',
    'da Silva', 'Ana da', 'Um Dois Três Quatro Cinco Seis Sete', `Ana ${'Ab'.repeat(40)}`, '', 'Ana Lima, ', 'Ana Lima e ', 'Ana,Lima',
  ]) assert.equal(autoriaValida(texto), false, JSON.stringify(texto));
});

test('separa fonte e autoria só quando tudo depois do primeiro separador é nome', () => {
  assert.deepEqual(separarAutoria(`${FONTE}, reportagem de Ana Lima`), { fonte: FONTE, autor: 'Ana Lima' });
  for (const rotulo of [
    FONTE, `${FONTE}, reportagem de Ana Lima. O diretor desviou`, `${FONTE}, reportagem de Ana Lima, reportagem de João`,
    `${FONTE}, texto de Ana Lima`, `${FONTE}, Reportagem de Ana Lima`, ', reportagem de Ana Lima',
  ]) assert.deepEqual(separarAutoria(rotulo), { fonte: rotulo, autor: null }, rotulo);
});

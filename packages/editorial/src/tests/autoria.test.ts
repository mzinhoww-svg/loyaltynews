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

// parecer 106, ressalva 1: um teste por exemplo
for (const [nome, autor] of [
  ['letra maiúscula solta', 'Fulano É Ladrão'], ['artigo em maiúscula solto', 'O Banco Alfa Está Falido'], ['frase toda em maiúsculas', 'COMPRE JÁ NA ALFA'],
  ['uma palavra em maiúsculas', 'Ana LIMA'], ['parte entre hífens em maiúsculas', 'Ana-LIMA'], ['frase em título colada por hífens', 'Ana-Lima-Roubou-Os-Clientes-Da-Alfa'],
  ['quatro nomes', 'Ana Lima e Fulano e Corrupto e Ladrão'], ['letras matemáticas', '𝐀𝐧𝐚 𝐋𝐢𝐦𝐚'], ['letra cirílica no meio', '\u0410na Lima'], ['alfabeto grego', 'Άννα Λίμα'],
  ['letras de largura total', 'Ａna Lima'], ['sinais de sobrepor repetidos', 'Ana L\u0335\u0335\u0335ima'], ['um sinal de sobrepor', 'Ana L\u0335ima'],
  ['mesmo acento duas vezes', 'Jos\u00e9\u0301 Lima'], ['três acentos na mesma letra', 'Ana Li\u0301\u0302\u0303ma'],
] as const) {
  test(`parecer 106: recusa ${nome}`, () => assert.equal(autoriaValida(autor), false, autor));
}

test('parecer 106: nomes reais continuam passando, com até três nomes e acentos comuns', () => {
  for (const autor of ['Ana Lima, Rui Souza e Zé Santos', 'Łukasz Šimek', 'Nguyễn Thị Hoa', 'Joa\u0303o Souza', 'É. Silva']) assert.equal(autoriaValida(autor), true, autor);
});

// resíduo declarado e aceito pelo PM: frase em formato de título passa na regra (e a matéria vai a uma pessoa na publicação pelo robô)
for (const autor of ['Compre Já, Ligue Agora, Oferta Alfa', 'Diretor Fulano Desviou Dinheiro']) {
  test(`parecer 106, resíduo aceito: "${autor}" passa na regra`, () => assert.equal(autoriaValida(autor), true));
}

test('separa fonte e autoria só quando tudo depois do primeiro separador é nome', () => {
  assert.deepEqual(separarAutoria(`${FONTE}, reportagem de Ana Lima`), { fonte: FONTE, autor: 'Ana Lima' });
  for (const rotulo of [
    FONTE, `${FONTE}, reportagem de Ana Lima. O diretor desviou`, `${FONTE}, reportagem de Ana Lima, reportagem de João`,
    `${FONTE}, texto de Ana Lima`, `${FONTE}, Reportagem de Ana Lima`, ', reportagem de Ana Lima',
  ]) assert.deepEqual(separarAutoria(rotulo), { fonte: rotulo, autor: null }, rotulo);
});

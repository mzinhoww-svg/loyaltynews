import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CopyRefusal, generateLinkedInCopy, SIGNATURE, validateCopy } from '../copy/engine';
import { generateInstagramCaption } from '../package/instagram';
import { MOCK_ARTICLE } from '../../fixtures/article.mock';
import type { Article } from '../types';

// Todo número do texto final precisa estar vinculado a um FATO COM FONTE; título e deck não são evidência (QA ft-growth-mlabs).

test('número do título sem fato com fonte é recusado', () => {
  const a: Article = { ...MOCK_ARTICLE, title: 'Programa muda regra em 2027', facts: [{ text: 'Regra muda para os associados.', source: 's' }] };
  assert.throws(() => generateLinkedInCopy(a), (e: unknown) => {
    return e instanceof CopyRefusal && e.violations.some((v) => v.rule === 'numero_sem_evidencia' && v.detail.includes('2027'));
  });
});

test('número do deck sem fato com fonte é recusado', () => {
  const a: Article = { ...MOCK_ARTICLE, deck: 'Mudança afeta 3 milhões de clientes.' };
  assert.throws(() => generateLinkedInCopy(a), (e: unknown) => {
    return e instanceof CopyRefusal && e.violations.some((v) => v.rule === 'numero_sem_evidencia' && v.detail.includes('"3"'));
  });
});

test('Instagram: a mesma regra vale na legenda (número do título sem fato)', () => {
  const a: Article = { ...MOCK_ARTICLE, title: 'Programa muda regra em 2027', facts: [{ text: 'Regra muda para os associados.', source: 's' }] };
  assert.throws(() => generateInstagramCaption(a), (e: unknown) => {
    return e instanceof CopyRefusal && e.violations.some((v) => v.rule === 'numero_sem_evidencia');
  });
});

test('número que só aparece em fato SEM fonte não conta como evidência', () => {
  const a: Article = {
    ...MOCK_ARTICLE,
    title: 'Regra em 2027',
    facts: [{ text: 'Regra vale em 2027.', source: '   ' }, { text: 'Outro fato.', source: 's' }],
  };
  const text = `${a.title}\n• Outro fato.\nhttps://x.invalid/a?utm_source=linkedin&utm_campaign=c\nImagem: ${a.approvedImage?.credit}\n${SIGNATURE}`;
  const v = validateCopy(text, a, []);
  assert.ok(v.some((x) => x.rule === 'fato_sem_fonte'));
  assert.ok(v.some((x) => x.rule === 'numero_sem_evidencia' && x.detail.includes('2027')));
});

test('número do título COM fato com fonte correspondente passa (vínculo explícito)', () => {
  const a: Article = { ...MOCK_ARTICLE, title: 'Regra muda em 2027', facts: [{ text: 'A regra vale a partir de 2027.', source: 's' }] };
  assert.equal(generateLinkedInCopy(a).violations.length, 0);
});

test('crédito da imagem com ano não conta como afirmação numérica', () => {
  const a: Article = { ...MOCK_ARTICLE, approvedImage: { ref: 'r', credit: 'Foto: Agência Exemplo 2026' } };
  assert.equal(generateLinkedInCopy(a).violations.length, 0);
});

test('o mesmo número com outra grafia no fato vale como evidência (data, por extenso, mil)', () => {
  const regras = (title: string, fato: string) => {
    const a: Article = { ...MOCK_ARTICLE, title, deck: '', facts: [{ text: fato, source: 's' }] };
    return validateCopy(`${title}\nhttps://x.invalid/a?utm_source=linkedin&utm_campaign=c`, a, []).filter((v) => v.rule === 'numero_sem_evidencia').length;
  };
  assert.equal(regras('Anac ouve o setor até 4/2', 'As contribuições seguem até 4 de fevereiro de 2027.'), 0);
  assert.equal(regras('Rota tem 3 voos por semana', 'A rota terá três voos semanais.'), 0);
  assert.equal(regras('Clube chega a 382.000 pontos', 'O clube dá até 382 mil pontos.'), 0);
  assert.equal(regras('Anac ouve o setor até 4/3', 'As contribuições seguem até 4 de fevereiro de 2027.'), 1);
  assert.equal(regras('Clube chega a 383.000 pontos', 'O clube dá até 382 mil pontos.'), 1);
  const anac = 'Foram 94.273.591 passageiros domésticos e 121.903.151 no total.';
  assert.equal(regras('Aviação registra 94,3 milhões e passa de 121 milhões', anac), 0);
  assert.equal(regras('Aviação registra 94,4 milhões', anac), 1);
  assert.equal(regras('Aviação registra 121 bilhões', anac), 1);
  assert.equal(regras('Aviação cresce 122%', anac), 1);
});

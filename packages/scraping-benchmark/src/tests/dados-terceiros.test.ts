// Parecer 64 da Security (28/11/2026): o repositório é público e a rodada versionada não pode levar título, trecho nem autor destas fontes.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { rejudgeRecord } from '../quality.ts';

const arquivo = (nome: string) => readFileSync(fileURLToPath(new URL(`../../data/runs/run-20261123-01/${nome}`, import.meta.url)), 'utf8');
const FONTES = /(^|\.)(passageirodeprimeira\.com|iata\.org)$/i;
const daFonte = (url: unknown) => typeof url === 'string' && URL.canParse(url) && FONTES.test(new URL(url).hostname);

describe('rodada versionada sem texto das fontes do parecer 64', () => {
  it('attempts.jsonl: linhas dessas fontes sem title, snippet e author, com URL e métricas', () => {
    const recs = arquivo('attempts.jsonl').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    const alvo = recs.filter((r) => daFonte(r.url) || daFonte(r.finalUrl));
    expect(alvo).toHaveLength(109);
    expect(alvo.filter((r) => r.title || r.snippet || r.author).length).toBe(0);
    expect(alvo.every((r) => typeof r.url === 'string' && typeof r.textLength === 'number')).toBe(true);
    expect(alvo.filter((r) => r.textoRemovido === true)).toHaveLength(88);
  });

  it('reanálise: sem o título, vale a nota calculada antes da remoção; sem a nota, o registro não é aprovado', () => {
    const base = { technicalSuccess: true, editorialSuccess: false, textLength: 5000, title: '', errorClass: 'none', textoRemovido: true };
    expect(rejudgeRecord({ ...base, titleMatchV2: 0.9 }, 'Título de referência qualquer')).toMatchObject({ editorialSuccess: true, titleMatch: 0.9 });
    expect(rejudgeRecord(base, 'Título de referência qualquer')).toMatchObject({ editorialSuccess: false, errorClass: 'title_mismatch' });
  });

  it('label-sample.csv: linhas dessas fontes sem títulos nem trecho', () => {
    const [cab, ...linhas] = arquivo('label-sample.csv').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
      .map((l) => (l.match(/"(?:[^"]|"")*"/g) ?? []).map((c) => c.slice(1, -1)));
    const col = (nome: string) => cab!.indexOf(nome);
    const alvo = linhas.filter((c) => daFonte(c[col('url')]));
    expect(alvo).toHaveLength(1);
    for (const c of alvo) for (const nome of ['referenceTitle', 'extractedTitle', 'snippet200']) expect(c[col(nome)]?.length ?? -1).toBe(0);
  });
});

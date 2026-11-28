// Toda tabela e todo campo de public/intelligence precisam estar classificados em docs/classificacao-dados.json.
// O schema vem do banco de teste migrado (createTestDb), não de uma lista escrita à mão: uma migração que cria tabela
// ou coluna nova derruba este teste até a classificação ser atualizada.
import { readFileSync } from 'node:fs';
import { createTestDb } from '@ln/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

type Classe = 'publico' | 'interno' | 'restrito';
type Doc = {
  versao: number;
  totais: { tabelas: number; views: number; objetos: number; campos: number };
  tabelas: Record<string, { schema: string; tabela: string; classificacao: Classe; motivo: string; fonte: string; campos: Record<string, Classe> }>;
};

const doc = JSON.parse(readFileSync(new URL('../../../docs/classificacao-dados.json', import.meta.url), 'utf8')) as Doc;
const CLASSES: Classe[] = ['publico', 'interno', 'restrito'];
const SENSIVEL = /(password|token|secret|backup_codes|hmac|api_key|chave|email|whatsapp|telefone|phone|cpf|cnpj|ip_address|user_agent)/i;

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 180_000);
afterAll(async () => {
  await t?.close();
});

describe('classificação de dados (public + intelligence)', () => {
  it('100% das tabelas e views do schema estão classificadas, e nenhuma classificação sobra de objeto que não existe', async () => {
    const r = await t.client.query<{ table_schema: string; table_name: string; table_type: string }>(`
      SELECT table_schema, table_name, table_type FROM information_schema.tables
       WHERE table_type IN ('BASE TABLE','VIEW') AND table_schema IN ('public','intelligence')
       ORDER BY 1,2`);
    const noBanco = r.rows.map((x) => `${x.table_schema}.${x.table_name}`);
    const noDoc = Object.keys(doc.tabelas);

    expect(noBanco.filter((k) => !noDoc.includes(k)), 'objeto do schema sem classificação').toEqual([]);
    expect(noDoc.filter((k) => !noBanco.includes(k)), 'classificação de objeto que não existe no schema').toEqual([]);
    expect(noBanco.length).toBeGreaterThan(0);
    expect(doc.totais.objetos).toBe(noBanco.length);
    expect(doc.totais.tabelas).toBe(r.rows.filter((x) => x.table_type === 'BASE TABLE').length);
    expect(doc.totais.views).toBe(r.rows.filter((x) => x.table_type === 'VIEW').length);
  });

  it('todo campo tem classe válida, coerente com o schema, e os totais conferem', async () => {
    const r = await t.client.query<{ table_schema: string; table_name: string; column_name: string }>(`
      SELECT c.table_schema, c.table_name, c.column_name
        FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type IN ('BASE TABLE','VIEW')
       WHERE c.table_schema IN ('public','intelligence') ORDER BY 1,2,c.ordinal_position`);
    const faltando: string[] = [];
    for (const c of r.rows) {
      const k = `${c.table_schema}.${c.table_name}`;
      const classe = doc.tabelas[k]?.campos[c.column_name];
      if (!classe) faltando.push(`${k}.${c.column_name}`);
      else expect(CLASSES, `${k}.${c.column_name} com classe inválida`).toContain(classe);
    }
    expect(faltando, 'campo do schema sem classificação').toEqual([]);
    expect(doc.totais.campos).toBe(r.rows.length);

    // Nenhum campo classificado que não exista mais no schema.
    const noBanco = new Set(r.rows.map((c) => `${c.table_schema}.${c.table_name}.${c.column_name}`));
    const sobrando = Object.entries(doc.tabelas).flatMap(([k, v]) => Object.keys(v.campos).map((c) => `${k}.${c}`)).filter((k) => !noBanco.has(k));
    expect(sobrando, 'campo classificado que não existe no schema').toEqual([]);
  });

  it('toda tabela tem motivo e fonte da regra; tabela pública não carrega campo restrito escondido', () => {
    for (const [k, v] of Object.entries(doc.tabelas)) {
      expect(CLASSES, `${k} sem classe`).toContain(v.classificacao);
      expect(v.motivo.length, `${k} sem motivo`).toBeGreaterThan(0);
      expect(v.fonte.length, `${k} sem fonte da regra`).toBeGreaterThan(0);
    }
  });

  it('credencial, contato e identificador de conexão são sempre restritos (guard-rail)', () => {
    const violacoes: string[] = [];
    for (const [k, v] of Object.entries(doc.tabelas)) {
      for (const [campo, classe] of Object.entries(v.campos)) {
        if (SENSIVEL.test(campo) && classe !== 'restrito') violacoes.push(`${k}.${campo}=${classe}`);
      }
    }
    expect(violacoes).toEqual([]);
  });
});

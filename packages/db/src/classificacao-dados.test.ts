// Toda tabela e todo campo de public/intelligence precisam estar classificados em docs/classificacao-dados.json.
// O schema vem do banco de teste migrado (createTestDb), não de uma lista escrita à mão: uma migração que cria tabela
// ou coluna nova derruba este teste até a classificação ser atualizada.
//
// Regras verificadas de fato (achado F2 do QA 6):
//  - tabela `publico` não carrega campo `restrito` escondido;
//  - nome sensível (nome, full_name, endereco, nascimento, documento, contato), credencial e contato só podem ser
//    `restrito`, SALVO exceção explícita e justificada em `regras.excecoesSensiveis` (ex.: nome de empresa).
import { readFileSync } from 'node:fs';
import { createTestDb } from '@ln/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

type Classe = 'publico' | 'interno' | 'restrito';
type Excecao = { tabela: string; campo: string; motivo: string };
type Doc = {
  versao: number;
  totais: { tabelas: number; views?: number; objetos?: number; campos: number };
  regras?: { excecoesSensiveis?: Excecao[] };
  tabelas: Record<string, { schema: string; tabela: string; classificacao: Classe; motivo: string; fonte: string; campos: Record<string, Classe> }>;
};

const doc = JSON.parse(readFileSync(new URL('../../../docs/classificacao-dados.json', import.meta.url), 'utf8')) as Doc;
const CLASSES: Classe[] = ['publico', 'interno', 'restrito'];
// Credencial/segredo, contato, identificador de conexão e nome pessoal. `chave_idem`/`chave_dedupe` NÃO entram aqui:
// são chaves de idempotência (internas), não segredo.
const SENSIVEL = /(password|token|secret|backup_codes|hmac|api_key|chave_privada|chave_secreta|email|whatsapp|telefone|phone|cpf|cnpj|ip_address|user_agent|nome|full_name|endereco|nascimento|documento|contato)/i;
const NOMES_NOVOS = ['nome', 'full_name', 'endereco', 'nascimento', 'documento', 'contato'];

const chave = (tabela: string, campo: string) => `${tabela}.${campo}`;
const excecoesDe = (d: Doc) => new Set((d.regras?.excecoesSensiveis ?? []).map((e) => chave(e.tabela, e.campo)));

/** Campos `restrito` dentro de tabela `publico`: o título do teste antigo prometia isto e não verificava. */
function restritosEmPublicas(d: Doc): string[] {
  return Object.entries(d.tabelas)
    .filter(([, v]) => v.classificacao === 'publico')
    .flatMap(([k, v]) => Object.entries(v.campos).filter(([, c]) => c === 'restrito').map(([c]) => chave(k, c)));
}

/** Nome/credencial/contato que não é `restrito` e não tem exceção explícita. */
function sensiveisSemRestricao(d: Doc, exc = excecoesDe(d)): string[] {
  return Object.entries(d.tabelas).flatMap(([k, v]) =>
    Object.entries(v.campos).filter(([c, cl]) => SENSIVEL.test(c) && cl !== 'restrito' && !exc.has(chave(k, c))).map(([c, cl]) => `${chave(k, c)}=${cl}`),
  );
}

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

    const noBanco = new Set(r.rows.map((c) => `${c.table_schema}.${c.table_name}.${c.column_name}`));
    const sobrando = Object.entries(doc.tabelas).flatMap(([k, v]) => Object.keys(v.campos).map((c) => `${k}.${c}`)).filter((k) => !noBanco.has(k));
    expect(sobrando, 'campo classificado que não existe no schema').toEqual([]);
  });

  it('toda tabela tem motivo e fonte da regra', () => {
    for (const [k, v] of Object.entries(doc.tabelas)) {
      expect(CLASSES, `${k} sem classe`).toContain(v.classificacao);
      expect(v.motivo.length, `${k} sem motivo`).toBeGreaterThan(0);
      expect(v.fonte.length, `${k} sem fonte da regra`).toBeGreaterThan(0);
    }
  });

  it('tabela pública não carrega campo restrito escondido', () => {
    expect(restritosEmPublicas(doc), 'campo restrito em tabela pública').toEqual([]);
  });

  it('nome, credencial e contato só saem do restrito com exceção explícita e justificada', () => {
    expect(sensiveisSemRestricao(doc), 'campo sensível fora de restrito sem exceção').toEqual([]);
    for (const e of doc.regras?.excecoesSensiveis ?? []) {
      expect(doc.tabelas[e.tabela]?.campos[e.campo], `exceção para campo inexistente: ${e.tabela}.${e.campo}`).toBeDefined();
      expect(doc.tabelas[e.tabela]!.campos[e.campo], `exceção redundante (campo já é restrito): ${e.tabela}.${e.campo}`).not.toBe('restrito');
      expect(SENSIVEL.test(e.campo), `exceção que não cobre nome sensível: ${e.tabela}.${e.campo}`).toBe(true);
      expect(e.motivo.trim().length, `exceção sem motivo: ${e.tabela}.${e.campo}`).toBeGreaterThan(0);
    }
  });

  it('controle negativo: restrito em tabela pública e cada nome sensível novo reprovam sem exceção', () => {
    const falso = (campos: Record<string, Classe>): Doc => ({
      versao: 1,
      totais: { tabelas: 1, campos: Object.keys(campos).length },
      regras: { excecoesSensiveis: [] },
      tabelas: { 'public.exemplo': { schema: 'public', tabela: 'exemplo', classificacao: 'publico', motivo: 'teste', fonte: 'teste', campos } },
    });

    // Campo restrito dentro de tabela pública: o verificador acusa.
    expect(restritosEmPublicas(falso({ ok: 'publico', segredo: 'restrito' }))).toEqual(['public.exemplo.segredo']);

    // Cada nome novo, sem exceção, reprova; com exceção justificada, passa.
    for (const nome of NOMES_NOVOS) {
      const sem = falso({ [nome]: 'publico' });
      expect(sensiveisSemRestricao(sem), `"${nome}" deveria reprovar`).toEqual([`public.exemplo.${nome}=publico`]);
      const com = falso({ [nome]: 'publico' });
      com.regras = { excecoesSensiveis: [{ tabela: 'public.exemplo', campo: nome, motivo: 'entidade pública, não é dado pessoal' }] };
      expect(sensiveisSemRestricao(com), `"${nome}" com exceção não deveria reprovar`).toEqual([]);
    }

    // Credencial/contato continuam cobertos pelo guarda.
    expect(sensiveisSemRestricao(falso({ email: 'publico' }))).toEqual(['public.exemplo.email=publico']);
  });
});

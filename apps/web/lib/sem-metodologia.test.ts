import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import InfoPage, { generateMetadata, generateStaticParams } from '../app/(portal)/[doc]/page';
import { SiteFooter } from '../app/(portal)/_components/SiteFooter';
import { INFO_DOCS, INFO_SLUGS, politicaEditorial, SECAO_IA } from '../app/(portal)/_lib/institutional';
import sitemap from '../app/(portal)/sitemap';

/**
 * D09 (governance/decisions.yaml) e critério da R3-10: só a assinatura, sem menção ao uso de IA e sem página de metodologia;
 * nenhuma página, assinatura ou metadado descreve o processo de produção.
 */
const PROCESSO = /intelig[êe]ncia artificial|automa[çc][ãa]o|(?<![\p{L}])IA(?![\p{L}])|metodologia editorial|etapas do processo|processo (editorial|independente|de produ[çc][ãa]o)|\bredigi|checagem|\bchecar\b|pista de pauta|vira(r)? matéria|descobrir assuntos|palavras próprias/iu;
/** "IA" no nome de uma editoria é assunto coberto, não processo. */
const semNomeDeEditoria = (t: string) => t.replace(/LoyaltyTech (e|&|&amp;) IA/g, 'LoyaltyTech');
/**
 * Mantida de propósito: aviso de privacidade (quem pode tratar nomes de pessoas citadas). É informação sobre tratamento de dados
 * pessoais, com ponto jurídico em aberto (J-10); tirar ou trocar depende de decisão do proprietário com apoio jurídico.
 */
const AVISO_DE_DADOS = 'Também será confirmado se nomes de pessoas citadas passam por fornecedores de inteligência artificial na produção das matérias.';
const render = async (no: unknown) => renderToStaticMarkup((await no) as ReactElement);

describe('sem página de metodologia e sem menção ao processo de produção (D09)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('a página /metodologia não existe: fora das rotas, e o endereço dá "não encontrada"', async () => {
    expect(Object.keys(INFO_DOCS)).not.toContain('metodologia');
    expect(generateStaticParams().map((p) => p.doc)).not.toContain('metodologia');
    await expect(InfoPage({ params: Promise.resolve({ doc: 'metodologia' }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  it('rodapé, páginas institucionais e sitemap não levam a ela', async () => {
    expect(await render(SiteFooter())).not.toMatch(/metodologia/i);
    for (const doc of INFO_SLUGS) expect(await render(InfoPage({ params: Promise.resolve({ doc }) })), doc).not.toMatch(/href="\/metodologia/);
    vi.stubEnv('APP_ENV', 'production');
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.endsWith('/sobre')), 'controle: o sitemap tem as institucionais').toBe(true);
    expect(urls.filter((u) => /metodologia/.test(u))).toEqual([]);
  });

  it('nenhum texto ou metadado das páginas institucionais descreve o processo de produção', async () => {
    expect(INFO_SLUGS.length).toBeGreaterThanOrEqual(7);
    for (const doc of INFO_SLUGS) {
      const meta = await generateMetadata({ params: Promise.resolve({ doc }) });
      let tudo = semNomeDeEditoria(`${JSON.stringify(INFO_DOCS[doc])} ${JSON.stringify(meta)}`);
      if (doc === 'privacidade') {
        expect(tudo).toContain(AVISO_DE_DADOS);
        tudo = tudo.replace(AVISO_DE_DADOS, '');
      }
      expect(tudo.match(PROCESSO)?.[0], doc).toBeUndefined();
    }
  });

  it('flag rotulagemIa (DP-115): desligada, a política editorial é a de sempre; ligada, o processo aparece SÓ na seção de IA', () => {
    // desligada: o mesmo documento verificado acima, sem menção ao processo
    expect(politicaEditorial(false)).toBe(INFO_DOCS['politica-editorial']);
    expect(semNomeDeEditoria(JSON.stringify(politicaEditorial(false))).match(PROCESSO)?.[0]).toBeUndefined();
    // ligada: a única diferença é a seção de IA, que explica o processo (é o que a rotulagem exige); nada de página de metodologia
    const ligada = politicaEditorial(true);
    expect(ligada.sections.filter((s) => !INFO_DOCS['politica-editorial']!.sections.includes(s))).toEqual([SECAO_IA]);
    expect(JSON.stringify(SECAO_IA)).toMatch(PROCESSO);
    expect(semNomeDeEditoria(JSON.stringify({ ...ligada, sections: ligada.sections.filter((s) => s !== SECAO_IA) })).match(PROCESSO)?.[0]).toBeUndefined();
    expect(JSON.stringify(ligada)).not.toMatch(/metodologia/i);
  });

  it('nenhum arquivo das páginas do portal aponta para /metodologia ou fala em metodologia editorial', () => {
    const raiz = fileURLToPath(new URL('../app/(portal)', import.meta.url));
    const arquivos = readdirSync(raiz, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f));
    expect(arquivos.length).toBeGreaterThan(40);
    const achados = arquivos.filter((f) => /\/metodologia\b|metodologia editorial/i.test(readFileSync(join(raiz, f), 'utf8')));
    expect(achados).toEqual([]);
  });

  it('a assinatura continua: Redação Loyalty News na política editorial', () => {
    expect(JSON.stringify(INFO_DOCS['politica-editorial'])).toContain('Redação Loyalty News');
  });
});

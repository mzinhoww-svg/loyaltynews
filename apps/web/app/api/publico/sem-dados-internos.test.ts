/* eslint-disable @typescript-eslint/no-explicit-any -- corpos JSON das respostas */
// Classificação de dados (F1): NENHUMA resposta de /api/publico leva identificador interno de fonte (`sourceId`) nem hash de evidência
// (`sha256`/`contentHash`), por nome de chave ou por valor. Cada rota é chamada com dados que CONTÊM esses valores-marcadores, e o teste
// falha se surgir rota pública nova sem caso aqui. O ETag de /midia é o hash do ARQUIVO de imagem (não é evidência) e fica fora da regra.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { addEvidence, addOrgRelation, DEFAULT_CONFIG, ingestBatch, loadExecutiveCards, INGEST_SCHEMA_VERSION, reviewMove, upsertOrganization } from '@ln/intelligence';
import { schema } from '@ln/db';
import { call, makeApp, MemoryBlobStore, type Actor } from '../_lib/testkit';
import { intelDb } from '../_lib/intelligence';
import * as rascunho from '../site/documentos/[tipo]/rascunho/route';
import * as publicar from '../site/documentos/[tipo]/publicar/route';
import * as redirectsStudio from '../site/redirects/route';
import * as agenda from './agenda/route';
import * as campanhas from './campanhas/route';
import * as campanhaPar from './campanhas/[par]/route';
import * as milheiroPub from './milheiro/route';
import * as cartoesPub from './cartoes/route';
import * as programasPub from './programas/route';
import * as programaPub from './programas/[slug]/route';
import * as promocoesPub from './promocoes/route';
import * as promocaoPub from './promocoes/[slug]/route';
import * as promocoesPrograma from './promocoes/programa/[programa]/route';
import * as programasStudio from '../studio/programas/route';
import * as programaFontes from '../studio/programas/[id]/fontes/route';
import * as programaTransicao from '../studio/programas/[id]/transicao/route';
import { intelProductsTask } from '@ln/workers/intel-products';
import { __forcarCampanhasPublicas } from '@/lib/campanhas-publicas';
import * as agendaUm from './agenda/[id]/route';
import * as sugestoes from './agenda/sugestoes/route';
import * as correcoes from './correcoes/route';
import * as theLoyal from './the-loyal/route';
import * as theLoyalCancelar from './the-loyal/cancelar/route';
import * as alertas from './alertas/route';
import * as executivos from './executivos/route';
import * as executivo from './executivos/[id]/route';
import * as alertasCancelar from './alertas/cancelar/route';
import * as conta from './conta/route';
import * as contaEntrar from './conta/entrar/route';
import * as contaSenha from './conta/entrar/senha/route';
import * as contaWhatsapp from './conta/entrar/whatsapp/route';
import * as contaCodigo from './conta/entrar/codigo/route';
import * as contaLink from './conta/link/route';
import * as contaSair from './conta/sair/route';
import * as contaDados from './conta/dados/route';
import * as contaConsent from './conta/consentimentos/route';
import * as contaFavs from './conta/favoritos/route';
import * as contaFav from './conta/favoritos/[programa]/route';
import * as contaProgramas from './conta/programas/route';
import * as contaAlertas from './conta/alertas/route';
import * as contaAlerta from './conta/alertas/[id]/route';
import * as contaDescadastro from './conta/descadastro/route';
import * as estudosPub from './estudos/route';
import * as estudoPub from './estudos/[slug]/route';
import * as estudoBaixar from './estudos/[slug]/baixar/route';
import * as fornecedoresPub from './fornecedores/route';
import * as fornecedorPub from './fornecedores/[slug]/route';
import * as fornecedorApresentacao from './fornecedores/[slug]/apresentacao/route';
import { tokenDescadastro } from '@/lib/ln/conta-segredos';
import * as proInteresse from './pro/interesse/route';
import * as proPlanos from './pro/planos/route';
import * as proPedido from './pro/pedido/route';
import * as programasExportar from './programas/exportar/route';
import * as webinarsPub from './webinars/route';
import * as webinarPub from './webinars/[slug]/route';
import * as webinarInscricao from './webinars/[slug]/inscricao/route';

// A inscrição na The Loyal (DP-132) só existe com portalFormularios ligada; explícita aqui para não depender do ambiente de quem roda.
vi.mock('../../../lib/portal-formularios', () => ({ formulariosAtivos: () => true }));
import * as editorias from './editorias/route';
import * as empresas from './intelligence/empresas/route';
import * as empresa from './intelligence/empresas/[id]/route';
import * as moves from './intelligence/moves/route';
import * as move from './intelligence/moves/[id]/route';
import * as pessoas from './intelligence/pessoas/route';
import * as pessoa from './intelligence/pessoas/[id]/route';
import * as materias from './materias/route';
import * as materia from './materias/[slug]/route';
import * as midia from './midia/[id]/route';
import * as site from './site/route';
import * as redirects from './site/redirects/route';
import * as sitemap from './site/sitemap/route';

const FONTE_INTERNA = 'SENTINELA-fonte-interna';
const HASH_EVIDENCIA = '5e'.repeat(32);
const HASH_INTEL = '7f'.repeat(32);
const SENTINELAS = [FONTE_INTERNA, HASH_EVIDENCIA, HASH_INTEL];
const CHAVE_INTERNA = /^(source_?id|(content_?)?sha_?256|content_?hash)$/i;

/** Caminhos onde a resposta vaza chave interna ou valor-marcador. */
function vazamentos(valor: unknown, caminho = '$'): string[] {
  if (typeof valor === 'string') return SENTINELAS.filter((s) => valor.includes(s)).map((s) => `${caminho} contém ${s.slice(0, 12)}`);
  if (Array.isArray(valor)) return valor.flatMap((v, i) => vazamentos(v, `${caminho}[${i}]`));
  if (valor && typeof valor === 'object') {
    return Object.entries(valor).flatMap(([k, v]) => [...(CHAVE_INTERNA.test(k) ? [`${caminho}.${k}`] : []), ...vazamentos(v, `${caminho}.${k}`)]);
  }
  return [];
}

let app: Awaited<ReturnType<typeof makeApp>>;
let chefe: Actor;
const ids: Record<string, string> = {};
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 1, 2, 3, 4]);
const T = '2026-11-01T00:00:00Z';

beforeAll(async () => {
  app = await makeApp({ intelligencePessoas: true, intelligenceDiretorio: true, lnProgramas: true, lnCampanhas: true, lnConta: true, lnPro: true });
  chefe = await app.actor('editor_chefe');
  const blob = new MemoryBlobStore();
  app.deps.blob = blob;

  // mídia citada pela matéria
  const direitos = { url: 'http://localhost:3000/api/midia/m-1/arquivo', origem: 'propria', credito: 'Loyalty News', baseDeDireito: 'propria', textoAlternativo: 'Ilustração', edicoes: [] };
  await blob.put('midia/m-1', PNG, 'image/png');
  await app.db.insert(schema.media).values({ id: 'm-1', tipo: 'imagem', direitos, sha256: '9a'.repeat(32), blobKey: 'midia/m-1', mime: 'image/png', bytes: PNG.length });
  // matéria publicada, com errata, citando uma evidência com os marcadores
  await app.db.insert(schema.sources).values({ id: FONTE_INTERNA, nome: 'Fonte pública', url: 'https://fonte.example', tipo: 'site' });
  await app.db.insert(schema.evidences).values({ id: 'ev-1', sourceId: FONTE_INTERNA, url: 'https://fonte.example/a', capturadoEm: new Date(T), sha256: HASH_EVIDENCIA });
  await app.db.insert(schema.articles).values({
    id: 'art-1', slug: 'materia-no-ar', titulo: 'Matéria no ar', resumo: 'Resumo', corpo: 'Corpo', editoria: 'pontos', status: 'corrigido', imagem: direitos,
    publicadoEm: new Date('2026-11-20T10:00:00Z'), classeDeDado: 'public',
  } as any);
  await app.db.insert(schema.articleSources).values({ articleId: 'art-1', evidenceId: 'ev-1' });
  await app.db.insert(schema.agendaEvents).values({
    id: 'evt-1', titulo: 'Seminário', inicio: '2099-05-01', fim: '2099-05-02', local: 'São Paulo', fonteUrl: 'https://fonte.example/evento',
    moderacao: 'aprovado', origem: 'interno', criadoEm: new Date(T), moderadoEm: new Date(T),
  });

  // Intelligence: empresa, relação declarada, pessoa e um Move confirmado, tudo com hash de conteúdo marcado
  const db = intelDb(app.db);
  const ev = (nome: string, url: string) => addEvidence(db, { sourceUrl: url, sourceName: nome, retrievedAt: T, isMock: true, excerpt: 'trecho', contentHash: HASH_INTEL } as any);
  ids.alfa = await upsertOrganization(db, { legalName: 'Alfa Programa S.A.', evidenceId: await ev('Alfa RI', 'https://ri.alfa.example.invalid/q'), observedAt: T });
  const beta = await upsertOrganization(db, { legalName: 'Beta Banco S.A.', evidenceId: await ev('Beta RI', 'https://beta.example.invalid/g'), observedAt: T });
  await addOrgRelation(db, { fromOrgId: ids.alfa, toOrgId: beta, type: 'other', validFrom: '2026-01-01', evidenceId: await ev('Relação', 'https://ri.alfa.example.invalid/r'), observedAt: T, validatedAt: T } as any);
  const lote = (title: string, at: string) => ({
    schemaVersion: INGEST_SCHEMA_VERSION,
    evidence: { sourceUrl: `https://ri.alfa.example.invalid/eva-${title}`, sourceName: 'Alfa RI', retrievedAt: at, isMock: true, contentHash: HASH_INTEL },
    observations: [{ personName: 'MOCK Eva', orgName: 'Alfa Programa S.A.', title, kind: 'present' as const, observedAt: at }],
  });
  const ON = { personIngestion: true, extendedPersonalData: false } as any;
  await ingestBatch(db, lote('Gerente', '2026-10-01T00:00:00Z') as any, ON);
  await ingestBatch(db, lote('Diretora', '2026-11-10T00:00:00Z') as any, ON);
  const m = (await db.query<{ id: string; person_id: string }>('SELECT id, person_id FROM intelligence.move')).rows[0]!;
  await reviewMove(db, m.id, 'confirmed');
  ids.move = m.id;
  ids.pessoa = m.person_id;

  // site publicado (home com a matéria e a agenda, SEO indexável) e um redirect
  const doc = async (tipo: string, conteudo: unknown) => {
    expect((await call(rascunho.PUT, 'PUT', { params: { tipo }, body: { conteudo }, as: chefe })).status, `rascunho ${tipo}`).toBe(200);
    expect((await call(publicar.POST, 'POST', { params: { tipo }, body: {}, as: chefe })).status, `publicar ${tipo}`).toBe(200);
  };
  await doc('home', { blocos: [{ tipo: 'destaque', id: 'topo', titulo: 'Destaques', materiaSlugs: ['materia-no-ar'] }, { tipo: 'ultimas', id: 'ultimas', limite: 5 }, { tipo: 'agenda', id: 'agenda', limite: 5 }] });
  await doc('seo_global', {
    tituloPadrao: 'Loyalty News', descricaoPadrao: 'Notícias de fidelidade.', indexacao: 'indexar', sitemap: { incluirMaterias: true },
    dadosEstruturados: { organizacao: { nome: 'Loyalty News', url: 'https://loyaltynews.example', logoUrl: 'https://loyaltynews.example/logo.png', sameAs: [] } },
  });
  expect((await call(redirectsStudio.POST, 'POST', { body: { origem: '/velho', destino: '/novo' }, as: chefe })).status).toBe(201);

  // campanhas do Intelligence (Fase 2): campanha consolidada cuja primeira fonte é o identificador interno marcado
  __forcarCampanhasPublicas(true);
  await app.db.insert(schema.loyaltyCampaigns).values({
    id: 'camp-1', pairKey: 'transfer_bonus|livelo|smiles', kind: 'transfer_bonus', origin: 'livelo', destination: 'smiles', beneficiary: 'gol', bonusPct: 100,
    allPartners: false, flash: false, firstSeenAt: new Date('2026-10-20T12:00:00Z'), firstSeenPrecision: 'day', lastSeenAt: new Date('2026-10-20T12:00:00Z'),
    officialConfirmed: false, retroactive: false, label: 'Livelo → Smiles', signalCount: 1, firstSourceId: FONTE_INTERNA, firstUrl: 'https://fonte.example/c',
    status: 'encerrada', score: 70, updatedAt: new Date(T),
  });
  for (let i = 0; i < 5; i++) {
    await app.db.insert(schema.milePriceQuotes).values({ id: `mq-${i}`, program: 'smiles', priceBrl: 16 + i, kind: 'citado', sourceId: FONTE_INTERNA, url: `https://fonte.example/m${i}`, title: 'Smiles milheiro', observedAt: new Date('2026-10-25T12:00:00Z'), extractedAt: new Date(T) });
  }
  await app.db.insert(schema.cardBenchmarks).values({ id: 'banco-x', issuer: 'Banco X', name: 'Infinite', program: 'livelo', pointsPerUsd: 2.5, annualFeeBrl: 1200, minIncomeBrl: null, perks: null, sourceUrl: 'https://banco.example/cartao', verifiedAt: new Date(T) });
  await intelProductsTask(app.db, new Date(T));
  // card de executivo (DP-138): a evidência leva hash de conteúdo; a rota pública não pode devolvê-lo
  await loadExecutiveCards(db, {
    schemaVersion: 'executive-cards/1', datasetId: 'teste', collectedAt: T, collectedVia: FONTE_INTERNA, decision: 'DP-138',
    people: [{ personName: 'Ana Executiva', orgName: 'Alfa Programa S.A.', title: 'Head de Loyalty', segment: 'Programa de fidelidade',
      publicProfileUrl: 'https://www.linkedin.com/in/ana-executiva', photo: null, career: [{ org: 'Alfa Programa S.A.', title: 'Head de Loyalty', from: '2024-01', to: null }] }],
  } as any, { ...DEFAULT_CONFIG, personIngestion: true });
  ids.executivo = (await db.query<{ id: string }>(`SELECT id FROM intelligence.person WHERE public_profile_url = 'https://www.linkedin.com/in/ana-executiva'`)).rows[0]!.id;

  // LN 2027, Fase 1: um programa publicado, com fonte (o site só lê a foto publicada)
  const prog = await call(programasStudio.POST, 'POST', { body: { nome: 'Programa Público', slug: 'programa-publico', tipo: 'aerea' }, as: chefe });
  expect(prog.status).toBe(201);
  const pid = prog.body.data.id as string;
  expect((await call(programaFontes.POST, 'POST', { params: { id: pid }, body: { bloco: 'geral', url: 'https://programa.example/regulamento', titulo: 'Regulamento' }, as: chefe })).status).toBe(201);
  expect((await call(programaTransicao.POST, 'POST', { params: { id: pid }, body: { para: 'em_revisao' }, as: chefe })).status).toBe(200);
  expect((await call(programaTransicao.POST, 'POST', { params: { id: pid }, body: { para: 'publicado' }, as: chefe })).status).toBe(200);

  // LN 2027, Fase 5: um fornecedor publicado no diretório (ligado a uma marca)
  await app.db.insert(schema.lnBrands).values({ id: 'marca-fornecedor', slug: 'fornecedor-publico', officialName: 'Fornecedor Público', status: 'pendente', createdAt: new Date(T), updatedAt: new Date(T) });
  await app.db.insert(schema.lnFornecedores).values({
    id: 'forn-1', slug: 'fornecedor-publico', brandId: 'marca-fornecedor', descricao: 'Plataforma de fidelidade.', solucoes: ['cashback'], cases: [{ titulo: 'Case', resumo: 'Resumo.' }],
    status: 'publicado', criadoPor: 'teste', criadoEm: new Date(T), atualizadoEm: new Date(T),
  });
}, 180_000);
// LN 2027, Fase 5 (flag lnPro): um estudo publicado com o PDF (o hash do arquivo nunca sai em rota pública)
beforeAll(async () => {
  app.deps.flags.lnPro = true;
  const agora = new Date(T);
  await app.db.insert(schema.lnEstudos).values({ id: 'est-1', slug: 'estudo-publico', titulo: 'Estudo público', resumo: 'Resumo do estudo de exemplo.', acesso: 'aberto_com_cadastro', status: 'publicado', publicadoEm: agora, criadoPor: 'u-1', criadoEm: agora, atualizadoEm: agora });
  await app.db.insert(schema.lnEstudoArquivos).values({ estudoId: 'est-1', nomeArquivo: 'estudo.pdf', tipo: 'application/pdf', tamanho: 9, sha256: HASH_EVIDENCIA, conteudo: Buffer.from('%PDF-1.7\n'), enviadoEm: agora });
});
afterAll(async () => {
  __forcarCampanhasPublicas(null);
  await app?.close();
});

type Resposta = { status: number; body: any; headers: Headers };
// LN 2027, Fase 3: um leitor com sessão para as rotas da Conta LN (a conta só devolve dados do próprio leitor)
process.env.LN_CONTA_SEGREDO ??= 'segredo-de-teste-da-conta-ln-com-32-ou-mais';
let sessaoLeitor: Promise<{ cookie: string; id: string }> | null = null;
const leitorDeTeste = () => (sessaoLeitor ??= (async () => {
  const r = await call(contaEntrar.POST, 'POST', { path: '/api/publico/conta/entrar', body: { email: 'conta@example.org' } });
  const token = new URL(r.body.link_de_teste, 'http://x').searchParams.get('t')!;
  const u = await call(contaLink.POST, 'POST', { path: '/api/publico/conta/link', body: { token } });
  const [l] = await app.db.select().from(schema.lnLeitores);
  return { cookie: (u.headers.get('set-cookie') ?? '').split(';')[0]!, id: l!.id };
})());
const comoLeitor = async () => ({ cookie: (await leitorDeTeste()).cookie }) as unknown as Actor;
// LN 2027, Fase 5 (flag lnPro): liga a flag (e, no pedido, a cobrança) só para estes casos, com um plano ativo e com preço
const comPro = async (cobranca = false) => {
  app.deps.flags.lnPro = true;
  app.deps.flags.planosPagos = cobranca;
  const plano = { nome: 'LN Pro', descricao: 'Plano', beneficios: ['Estudos'], precoCentavos: 1000, periodicidade: 'mensal', ativo: true, atualizadoEm: new Date(T) };
  await app.db.insert(schema.lnPlanos).values({ slug: 'pro', ...plano }).onConflictDoUpdate({ target: schema.lnPlanos.slug, set: plano });
};
const get = (h: any, path: string, extra: { params?: Record<string, string> } = {}) => call(h.GET, 'GET', { path: `/api/publico/${path}`, ...extra });
/** Um caso por arquivo de rota: chama e devolve a resposta mais a prova de que ela veio com conteúdo (senão o teste não provaria nada). */
// LN 2027, Fase 4 (flag lnPatrocinio): um webinar agendado com patrocinador; o link da transmissão só volta na inscrição
let webinarPronto: Promise<void> | null = null;
const webinarDeTeste = () => (webinarPronto ??= (async () => {
  app.deps.flags = { ...app.deps.flags, lnPatrocinio: true };
  await app.db.insert(schema.lnWebinars).values({
    id: 'web-1', slug: 'webinar-publico', titulo: 'Webinar público', descricao: 'Conversa sobre fidelidade.', inicio: new Date('2099-01-10T17:00:00Z'), duracaoMin: 60,
    status: 'agendado', urlTransmissao: 'https://transmissao.example/sala', criadoPor: 'teste', criadoEm: new Date(T), atualizadoEm: new Date(T),
  });
})());
const ROTAS: Record<string, { chamar: () => Promise<Resposta>; prova: (b: any) => unknown }> = {
  'webinars': { chamar: async () => { await webinarDeTeste(); return get(webinarsPub, 'webinars'); }, prova: (b) => b.data.proximos[0] },
  'webinars/[slug]': { chamar: async () => { await webinarDeTeste(); return get(webinarPub, 'webinars/webinar-publico', { params: { slug: 'webinar-publico' } }); }, prova: (b) => b.data },
  'webinars/[slug]/inscricao': {
    chamar: async () => { await webinarDeTeste(); return call(webinarInscricao.POST, 'POST', { path: '/api/publico/webinars/webinar-publico/inscricao', params: { slug: 'webinar-publico' }, body: { nome: 'Pessoa Teste', email: 'pessoa@example.org' } }); },
    prova: (b) => b.status,
  },
  'agenda': { chamar: () => get(agenda, 'agenda'), prova: (b) => b.data[0]?.fontes[0] },
  'agenda/[id]': { chamar: () => get(agendaUm, 'agenda/evt-1', { params: { id: 'evt-1' } }), prova: (b) => b.data.fontes[0] },
  'agenda/sugestoes': {
    chamar: () => call(sugestoes.POST, 'POST', { path: '/api/publico/agenda/sugestoes', body: { titulo: 'Congresso sugerido', inicio: '2026-12-10', fim: '2026-12-11', local: 'Rio', fonteUrl: 'https://fonte.example/s' } }),
    prova: (b) => b,
  },
  'campanhas': { chamar: () => get(campanhas, 'campanhas'), prova: (b) => b.data.pares[0] },
  'campanhas/[par]': {
    chamar: () => get(campanhaPar, 'campanhas/x', { params: { par: 'transfer_bonus|livelo|smiles' } }),
    prova: (b) => b.data.campanhas[0],
  },
  'milheiro': { chamar: () => get(milheiroPub, 'milheiro'), prova: (b) => b.data.programas[0] },
  'cartoes': { chamar: () => get(cartoesPub, 'cartoes'), prova: (b) => b.data.cartoes[0] },
  'programas': { chamar: () => get(programasPub, 'programas'), prova: (b) => b.data.programas[0] },
  // LN 2027, Fase 2: a campanha do motor cuja primeira fonte é o identificador interno marcado (camp-1) não pode vazar
  'promocoes': { chamar: () => get(promocoesPub, 'promocoes'), prova: (b) => b.data.campanhas[0] },
  'promocoes/[slug]': {
    chamar: () => get(promocaoPub, 'promocoes/livelo-smiles-transferencia-2026-10-20', { params: { slug: 'livelo-smiles-transferencia-2026-10-20' } }),
    prova: (b) => b.data.campanha,
  },
  'promocoes/programa/[programa]': { chamar: () => get(promocoesPrograma, 'promocoes/programa/smiles', { params: { programa: 'smiles' } }), prova: (b) => Array.isArray(b.data.ativas) },
  'programas/[slug]': { chamar: () => get(programaPub, 'programas/programa-publico', { params: { slug: 'programa-publico' } }), prova: (b) => b.data },
  'the-loyal': {
    chamar: () => call(theLoyal.POST, 'POST', { path: '/api/publico/the-loyal', body: { email: 'leitor@example.org', consentimento: true } }),
    prova: (b) => b,
  },
  'the-loyal/cancelar': {
    chamar: () => call(theLoyalCancelar.POST, 'POST', { path: '/api/publico/the-loyal/cancelar', body: { email: 'leitor@example.org' } }),
    prova: (b) => b,
  },
  'alertas': {
    chamar: () => call(alertas.POST, 'POST', { path: '/api/publico/alertas', body: { email: 'leitor@example.org', par: 'livelo-smiles', consentimento: true } }),
    prova: (b) => b,
  },
  'alertas/cancelar': {
    chamar: () => call(alertasCancelar.POST, 'POST', { path: '/api/publico/alertas/cancelar', body: { email: 'leitor@example.org' } }),
    prova: (b) => b,
  },
  'conta': { chamar: async () => call(conta.GET, 'GET', { path: '/api/publico/conta', as: await comoLeitor() }), prova: (b) => b.perfil },
  'conta/entrar': { chamar: () => call(contaEntrar.POST, 'POST', { path: '/api/publico/conta/entrar', body: { email: 'outra@example.org' } }), prova: (b) => b.status },
  'conta/entrar/senha': {
    chamar: async () => {
      await call(conta.PATCH, 'PATCH', { path: '/api/publico/conta', as: await comoLeitor(), body: { senha: 'senha longa de teste' } });
      return call(contaSenha.POST, 'POST', { path: '/api/publico/conta/entrar/senha', body: { email: 'conta@example.org', senha: 'senha longa de teste' } });
    },
    prova: (b) => b.destino,
  },
  'conta/entrar/whatsapp': { chamar: () => call(contaWhatsapp.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', body: { telefone: '(11) 9 9999-8888' } }), prova: (b) => b.status },
  'conta/entrar/codigo': {
    chamar: async () => {
      const r = await call(contaWhatsapp.POST, 'POST', { path: '/api/publico/conta/entrar/whatsapp', body: { telefone: '(21) 9 8888-7777' } });
      return call(contaCodigo.POST, 'POST', { path: '/api/publico/conta/entrar/codigo', body: { telefone: '(21) 9 8888-7777', codigo: r.body.codigo_de_teste } });
    },
    prova: (b) => b.destino,
  },
  'conta/link': {
    chamar: async () => {
      const r = await call(contaEntrar.POST, 'POST', { path: '/api/publico/conta/entrar', body: { email: 'conta@example.org' } });
      return call(contaLink.POST, 'POST', { path: '/api/publico/conta/link', body: { token: new URL(r.body.link_de_teste, 'http://x').searchParams.get('t') } });
    },
    prova: (b) => b.destino,
  },
  'conta/sair': {
    chamar: async () => {
      const r = await call(contaEntrar.POST, 'POST', { path: '/api/publico/conta/entrar', body: { email: 'sair@example.org' } });
      const u = await call(contaLink.POST, 'POST', { path: '/api/publico/conta/link', body: { token: new URL(r.body.link_de_teste, 'http://x').searchParams.get('t') } });
      return call(contaSair.POST, 'POST', { path: '/api/publico/conta/sair', body: {}, as: { cookie: (u.headers.get('set-cookie') ?? '').split(';')[0] } as unknown as Actor });
    },
    prova: (b) => b.status,
  },
  'conta/dados': {
    chamar: async () => {
      const r = await contaDados.GET(new Request('http://localhost:3000/api/publico/conta/dados', { headers: { cookie: (await leitorDeTeste()).cookie } }), { params: Promise.resolve({}) });
      return { status: r.status, body: await r.json(), headers: r.headers };
    },
    prova: (b) => b.conta,
  },
  'conta/consentimentos': {
    chamar: async () => call(contaConsent.POST, 'POST', { path: '/api/publico/conta/consentimentos', as: await comoLeitor(), body: { finalidade: 'newsletter_the_loyal', aceito: true } }),
    prova: (b) => b,
  },
  'conta/favoritos': { chamar: async () => call(contaFavs.PUT, 'PUT', { path: '/api/publico/conta/favoritos', as: await comoLeitor(), body: { programas: ['programa-publico'] } }), prova: (b) => b.programas[0] },
  'conta/favoritos/[programa]': {
    chamar: async () => call(contaFav.PUT, 'PUT', { path: '/api/publico/conta/favoritos/programa-publico', as: await comoLeitor(), params: { programa: 'programa-publico' } }),
    prova: (b) => b.seguindo,
  },
  'conta/programas': { chamar: () => get(contaProgramas, 'conta/programas'), prova: (b) => b.programas[0] },
  'conta/alertas': { chamar: async () => call(contaAlertas.POST, 'POST', { path: '/api/publico/conta/alertas', as: await comoLeitor(), body: { tipo: 'transfer_bonus' } }), prova: (b) => b.id },
  'conta/alertas/[id]': {
    chamar: async () => {
      const a = await call(contaAlertas.POST, 'POST', { path: '/api/publico/conta/alertas', as: await comoLeitor(), body: { programa: 'programa-publico' } });
      return call(contaAlerta.PATCH, 'PATCH', { path: '/x', as: await comoLeitor(), params: { id: a.body.id }, body: { ativo: false } });
    },
    prova: (b) => b.id,
  },
  'conta/descadastro': {
    chamar: async () => {
      const t = tokenDescadastro((await leitorDeTeste()).id, 'the_loyal');
      const r = await contaDescadastro.POST(new Request(`http://localhost:3000/api/publico/conta/descadastro?t=${t}`, { method: 'POST', headers: { 'x-forwarded-for': '10.9.0.3' } }), { params: Promise.resolve({}) });
      return { status: r.status, body: await r.json(), headers: r.headers };
    },
    prova: (b) => b.status,
  },
  'pro/interesse': {
    chamar: async () => { await comPro(); return call(proInteresse.POST, 'POST', { path: '/api/publico/pro/interesse', body: { nome: 'Leitor Pro', email: 'pro@example.org', interesses: ['estudos'] } }); },
    prova: (b) => b.status,
  },
  'pro/planos': { chamar: async () => { await comPro(); return get(proPlanos, 'pro/planos'); }, prova: (b) => b.data.planos[0] },
  'pro/pedido': {
    chamar: async () => {
      await comPro(true);
      try { return await call(proPedido.POST, 'POST', { path: '/api/publico/pro/pedido', as: await comoLeitor(), body: { plano: 'pro' } }); } finally { app.deps.flags.planosPagos = false; }
    },
    prova: (b) => b.data.id,
  },
  'programas/exportar': {
    chamar: async () => {
      await comPro();
      const r = await programasExportar.GET(new Request('http://localhost:3000/api/publico/programas/exportar', { headers: { cookie: (await leitorDeTeste()).cookie, 'x-forwarded-for': '10.9.0.4' } }), { params: Promise.resolve({}) });
      return { status: r.status, body: await r.text(), headers: r.headers };
    },
    prova: (b) => (b as string).includes('programa-publico'),
  },
  'estudos': { chamar: () => get(estudosPub, 'estudos'), prova: (b) => b.data.estudos[0] },
  'estudos/[slug]': { chamar: () => get(estudoPub, 'estudos/estudo-publico', { params: { slug: 'estudo-publico' } }), prova: (b) => b.data },
  'estudos/[slug]/baixar': {
    chamar: async () => {
      const r = await estudoBaixar.POST(new Request('http://localhost:3000/api/publico/estudos/estudo-publico/baixar', {
        method: 'POST', body: JSON.stringify({ nome: 'Leitor Exemplo', email: 'leitor@example.org' }),
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', host: 'localhost:3000', 'x-forwarded-for': '10.9.0.4' },
      }), { params: Promise.resolve({ slug: 'estudo-publico' }) });
      return { status: r.status, body: Buffer.from(await r.arrayBuffer()).toString('latin1'), headers: r.headers };
    },
    prova: (b) => (b as string).startsWith('%PDF-'),
  },
  'fornecedores': { chamar: () => get(fornecedoresPub, 'fornecedores'), prova: (b) => b.data.fornecedores[0] },
  'fornecedores/[slug]': { chamar: () => get(fornecedorPub, 'fornecedores/fornecedor-publico', { params: { slug: 'fornecedor-publico' } }), prova: (b) => b.data.cases[0] },
  'fornecedores/[slug]/apresentacao': {
    chamar: () => call(fornecedorApresentacao.POST, 'POST', { path: '/api/publico/fornecedores/fornecedor-publico/apresentacao', params: { slug: 'fornecedor-publico' }, body: { nome: 'Pessoa Exemplo', email: 'pessoa@example.org', mensagem: 'Quero uma apresentação.' } }),
    prova: (b) => b.status,
  },
  'correcoes': {
    chamar: () => call(correcoes.POST, 'POST', { path: '/api/publico/correcoes', body: { nome: 'Maria Titular', contato: 'titular@example.org', url: 'https://loyaltynews.example/noticia/materia-no-ar', tipo: 'correcao', texto: 'Meu cargo atual está desatualizado desde março.' } }),
    prova: (b) => b,
  },
  'executivos': { chamar: () => get(executivos, 'executivos'), prova: (b) => b.data.items[0]?.trajetoria[0] },
  'executivos/[id]': { chamar: () => get(executivo, `executivos/${ids.executivo}`, { params: { id: ids.executivo! } }), prova: (b) => b.data.noticias[0] ?? b.data.trajetoria[0] },
  'editorias': { chamar: () => get(editorias, 'editorias'), prova: (b) => b.data[0] },
  'intelligence/empresas': { chamar: () => get(empresas, 'intelligence/empresas'), prova: (b) => b.data[0] },
  'intelligence/empresas/[id]': { chamar: () => get(empresa, `intelligence/empresas/${ids.alfa}`, { params: { id: ids.alfa! } }), prova: (b) => b.data.relacoes[0] },
  'intelligence/pessoas': { chamar: () => get(pessoas, 'intelligence/pessoas'), prova: (b) => b.data[0]?.cargos[0] },
  'intelligence/pessoas/[id]': { chamar: () => get(pessoa, `intelligence/pessoas/${ids.pessoa}`, { params: { id: ids.pessoa! } }), prova: (b) => b.data.moves[0] },
  'intelligence/moves': { chamar: () => get(moves, 'intelligence/moves'), prova: (b) => b.data[0] },
  'intelligence/moves/[id]': { chamar: () => get(move, `intelligence/moves/${ids.move}`, { params: { id: ids.move! } }), prova: (b) => b.data },
  'materias': { chamar: () => get(materias, 'materias'), prova: (b) => b.data[0]?.fontes[0] },
  'materias/[slug]': { chamar: () => get(materia, 'materias/materia-no-ar', { params: { slug: 'materia-no-ar' } }), prova: (b) => b.data.fontes[0] },
  'midia/[id]': {
    chamar: async () => {
      const r = await midia.GET(new Request('http://localhost:3000/api/publico/midia/m-1', { headers: { 'x-forwarded-for': '10.9.0.2' } }), { params: Promise.resolve({ id: 'm-1' }) });
      return { status: r.status, body: Buffer.from(await r.arrayBuffer()).toString('latin1'), headers: r.headers };
    },
    prova: (b) => (b as string).length === PNG.length,
  },
  'site': { chamar: () => get(site, 'site'), prova: (b) => b.data.home?.blocos[0]?.materias?.[0] ?? b.data.home?.blocos[0] },
  'site/redirects': { chamar: () => get(redirects, 'site/redirects'), prova: (b) => b.data[0] },
  'site/sitemap': { chamar: () => get(sitemap, 'site/sitemap'), prova: (b) => b.data.urls[0] },
};

describe('/api/publico sem dados internos de evidência', () => {
  it('todo arquivo de rota pública tem um caso aqui (rota nova sem caso reprova)', () => {
    const base = fileURLToPath(new URL('.', import.meta.url));
    const arquivos = (readdirSync(base, { recursive: true }) as string[])
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => /(^|\/)route\.tsx?$/.test(f))
      .map((f) => f.replace(/\/route\.tsx?$/, ''))
      .sort();
    expect(arquivos).toEqual(Object.keys(ROTAS).sort());
  });

  it.each(Object.keys(ROTAS))('%s: 0 sourceId e 0 hash de evidência no corpo e nos cabeçalhos', async (nome) => {
    const { chamar, prova } = ROTAS[nome]!;
    const r = await chamar();
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeGreaterThanOrEqual(200);
    expect(r.status).toBeLessThan(300);
    expect(prova(r.body), `${nome} respondeu sem conteúdo`).toBeTruthy();
    expect(vazamentos(r.body)).toEqual([]);
    expect(vazamentos(Object.fromEntries(r.headers.entries()), 'cabeçalhos')).toEqual([]);
  });

  it('controle negativo: o verificador acusa cada chave interna e cada valor-marcador', () => {
    for (const chave of ['sourceId', 'source_id', 'sha256', 'SHA256', 'contentSha256', 'content_sha256', 'contentHash', 'content_hash']) {
      expect(vazamentos({ data: [{ fontes: [{ [chave]: 'x' }] }] }), chave).toEqual([`$.data[0].fontes[0].${chave}`]);
    }
    for (const s of SENTINELAS) expect(vazamentos({ qualquer: `prefixo ${s}` })).toHaveLength(1);
    expect(vazamentos({ fontes: [{ nome: 'F', url: 'https://f.example', capturadoEm: 'x' }] })).toEqual([]);
  });
});

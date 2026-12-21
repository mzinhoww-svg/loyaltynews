import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ASSINATURA, ILLUSTRATION_LABEL } from '@ln/contracts';
import { AUTORAL_LABEL } from '@ln/editorial';
import { INFO_DOCS } from '../app/(portal)/_lib/institutional';
import { EMPRESA } from '../app/(portal)/_lib/contato';
import { POLITICA_COOKIES_VERSAO } from '../app/(portal)/_consentimento/regras';

// Conteúdo institucional do lançamento (www.loyaltynews.com.br): o que o texto afirma tem de ser o que o produto faz, e o que ainda não está definido
// (endereço, nome do encarregado, e-mails, redes) continua sem ser inventado. Privacidade: texto aprovado na DP-68 (v0.5, 7C5F07D0); empresa: DP-68.
const texto = (slug: string) => JSON.stringify(INFO_DOCS[slug]);
const ler = (caminho: string) => readFileSync(fileURLToPath(new URL(caminho, import.meta.url)), 'utf8');
const titulos = (slug: string) => INFO_DOCS[slug]!.sections.map((s) => s.heading);

describe('institucional do lançamento', () => {
  it('as seis páginas pedidas existem com as seções esperadas', () => {
    expect(INFO_DOCS['sobre']!.title).toBe('Quem somos');
    expect(titulos('sobre')).toEqual(expect.arrayContaining(['O que cobrimos', 'Assinatura', 'De onde vem a informação', 'Independência']));
    expect(titulos('politica-editorial')).toEqual(expect.arrayContaining(['Princípios', 'Fontes e atribuição', 'Autoria', 'Formatos', 'Imagens e ilustrações', 'Conteúdo patrocinado', 'Erros e correções']));
    expect(titulos('correcoes')).toEqual(expect.arrayContaining(['Correções', 'Direito de resposta e pedidos de remoção', 'Créditos e direitos autorais', 'Pedidos de titulares de dados']));
    expect(titulos('privacidade')).toEqual([
      '1. Quem responde pelos seus dados', '2. Quais dados tratamos', '3. Pedidos comerciais', '4. Correção e remoção de dados', '5. Direito de resposta', '6. Seus direitos',
      '7. Painel interno', '8. Cookies e medição de audiência', '9. Segurança e endereço IP', '10. Quem mais processa os dados', '11. Alterações',
    ]);
    expect(INFO_DOCS['privacidade']!.sections.filter((s) => s.id === 'cookies').map((s) => s.heading)).toEqual(['8. Cookies e medição de audiência']);
    expect(titulos('termos')).toEqual(expect.arrayContaining(['Uso do conteúdo', 'Natureza das informações', 'Responsabilidade', 'Alterações']));
    expect(titulos('contato')).toEqual(expect.arrayContaining(['Pedidos que já têm canal', 'Demais canais', 'Assuntos']));
  });

  it('o que o texto promete bate com o produto: assinatura, rótulo de ilustração, aviso autoral e campos do formulário de pedidos', () => {
    expect(texto('politica-editorial')).toContain(ASSINATURA); expect(ASSINATURA).toBe('Redação Loyalty News');
    expect(texto('politica-editorial')).toContain(ILLUSTRATION_LABEL);
    expect(AUTORAL_LABEL).toMatch(/^Conteúdo autoral da Redação Loyalty News/); // o aviso que a política descreve
    expect(texto('politica-editorial')).toMatch(/Conteúdo autoral[^]*aviso no início[^]*não traz falas/);
    const form = readFileSync(fileURLToPath(new URL('../app/(portal)/_titular/PedidoTitularForm.tsx', import.meta.url)), 'utf8');
    for (const campo of ['name="nome"', 'name="contato"', 'name="url"', 'name="tipo"', 'name="texto"']) expect(form, campo).toContain(campo);
    expect(texto('correcoes')).toMatch(/seu nome, um e-mail para resposta, o endereço da página, o tipo do pedido e a descrição/);
    expect(texto('privacidade')).toMatch(/nome, e-mail para resposta, endereço da página, tipo e descrição do pedido/);
    for (const slug of ['correcoes', 'privacidade', 'contato']) expect(texto(slug), slug).toContain('/correcoes#pedido');
  });

  it('não inventa: só o e-mail da DP-54 e a empresa da DP-68, sem rede social, outro CNPJ, prazo não decidido nem promessa de revisão humana de toda matéria; minutas mantêm o aviso', () => {
    const tudo = JSON.stringify(INFO_DOCS);
    expect(tudo.replace(/contato@loyaltynews\.com\.br/g, '')).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i); expect(tudo).not.toMatch(/linkedin\.com|instagram\.com|wa\.me/i);
    // razão social e CNPJ: só os informados pelo proprietário (DP-68); nenhum outro número, pessoa física, endereço ou parecer
    const semEmpresa = tudo.replace(/REINERS MEDIA LTDA/g, '').replace(/CNPJ:? 66\.084\.338\/0001-87/g, '');
    expect(semEmpresa).not.toMatch(/CNPJ|razão social: [^.]|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|LTDA/i);
    expect(tudo).not.toMatch(/Aurimar|pessoa física|CEP \d|parecer jurídico|revisad[oa] por advogad/i);
    expect(tudo).not.toMatch(/(toda|cada) matéria (é|foi) (lida|revisada|aprovada) por (uma )?pessoa/i);
    // o único prazo de resposta prometido é o de 15 dias corridos (já no produto: PRAZO_DIAS; texto aprovado na DP-68); nenhum outro "em até N dias/horas"
    expect(tudo.replace(/em até 15 dias corridos/g, '')).not.toMatch(/em até \d+ (dias|horas)|prazo de \d+/i);
    expect(tudo).not.toMatch(/(?<!até )\b(?!15 )\d+ dias corridos/);
    expect(texto('contato')).toMatch(/demais e-mails e as redes sociais oficiais ainda não foram confirmados/);
    for (const s of ['privacidade', 'termos', 'publicidade']) expect(INFO_DOCS[s]?.draftNotice, s).toMatch(/validação jurídica/);
  });

  it('privacidade: empresa como controlador, contato, encarregado não informado, e só promessas que valem hoje', () => {
    const p = texto('privacidade');
    expect(p).toContain('O controlador dos dados pessoais tratados neste portal é a REINERS MEDIA LTDA, CNPJ 66.084.338/0001-87.');
    expect(p).toMatch(/canal para falar sobre privacidade é contato@loyaltynews\.com\.br[^]*nome da pessoa encarregada ainda não foi informado/);
    for (const campo of ['nome, empresa, e-mail, WhatsApp', 'objetivo, mensagem', 'marcação sobre a newsletter', 'trecho contestado', 'Contatos comerciais registrados', 'Newsletter The Loyal: e-mail, nome (opcional), data e versão do consentimento']) expect(p, campo).toContain(campo);
    expect(p).not.toMatch(/formatos de interesse/);
    expect(p).toMatch(/art\. 7º, V\)/); expect(p).toMatch(/consentimento separado \(art\. 7º, I\)/); expect(p).toMatch(/legítimo interesse \(art\. 7º, IX\)/);
    expect(p).toMatch(/Não vendemos esses dados/);
    // DP-76, janela A: limpeza automática, exclusão e limite por IP. Cada promessa é conferida no código em outro teste.
    expect(p).toContain('depois de 12 meses sem alteração no pedido ou na oportunidade ligada a ele, ou, se foi descartado, 30 dias depois do descarte');
    expect(p).toMatch(/depois a cada 6 horas[^]*marcou como convertido, ou ligou a uma conta de empresa, não é apagado automaticamente, mesmo que depois seja descartado/);
    expect(p).toMatch(/Para pedir a exclusão antes desses prazos, escreva para contato@loyaltynews\.com\.br[^]*quem excluiu, o papel, a data e a origem/);
    // o registro por pedido só existe na exclusão manual: o sujeito faz parte da afirmação (PM, DP-69; QA 6, F1 e F3)
    expect(p).toContain('Quando alguém da administração ou da equipe comercial exclui um pedido pela função de exclusão do sistema, o registro guarda um código do identificador do pedido, quem excluiu, o papel, a data e a origem.');
    expect(p.match(/quem excluiu/g)).toHaveLength(1);
    expect(p).not.toMatch(/exclusão é feita pelo sistema/);
    expect(p).not.toMatch(/pode excluir o pedido/);
    expect(p).toContain('Os contatos comerciais registrados pela equipe não têm prazo de exclusão nem rotina de apagamento.');
    expect(p).toMatch(/por conta e por endereço IP[^]*proposta, direito de resposta, pedido de correção ou remoção e sugestão de evento[^]*limitado também por contato/);
    expect(p).toMatch(/iniciadas há mais de 24 horas[^]*de hora em hora/); expect(p).toMatch(/código do endereço IP, nunca o número: esse código é apagado depois de 12 meses, e a linha permanece/);
    expect(p).not.toMatch(/não há apagamento automático|ainda não está ativa|não usa o seu endereço IP|nem opção no painel|botão|descadastro|parecer/i);
    expect(p).not.toMatch(/sem dado pessoal|IP anonimizado|por até 2 anos/i);
    // login: a auditoria grava um código no lugar do e-mail (PR #74); linhas antigas são declaradas
    expect(p).toMatch(/grava na auditoria um código no lugar do e-mail digitado[^]*pseudônimo e continua sendo dado pessoal[^]*anteriores a essa mudança guardam o e-mail digitado; eles não são apagados/);
    expect(p).not.toMatch(/grava na auditoria o e-mail digitado|e-mail digitado em texto legível/);
    expect(p).toMatch(/Cloudflare[^]*Vertra/);
    expect(p).not.toMatch(/DP-\d|HMAC/);
    expect(INFO_DOCS['privacidade']?.draftNotice).toBe('Minuta v0.7, sujeita à validação jurídica.');
    expect(INFO_DOCS['privacidade']!.sections.at(-1)!.paragraphs).toEqual(['Versão 0.7, de 21/12/2026: inclui a Conta do leitor, a entrada por WhatsApp e os pedidos de aviso de campanha.']);
    // item 7 mudou depois da aprovação do texto 7C5F07D0 (PM, DP-69; achado do QA 6): a sessão é a que o código configura
    expect(p).toContain('A sessão vale por até 30 dias, contados da entrada ou da última renovação feita durante o uso. Não há limpeza periódica das sessões vencidas: uma sessão vencida é apagada se o sistema voltar a consultá-la.');
    expect(p).not.toMatch(/12 horas|30 dias sem uso|sessões vencidas não são apagadas/);
    expect(ler('../../../packages/auth/src/server.ts')).toMatch(/SESSAO_SEGUNDOS = 30 \* 86_400;[^]*expiresIn: opts\.sessionSeconds \?\? SESSAO_SEGUNDOS,\s+updateAge: SESSAO_RENOVA_SEGUNDOS,/);
    expect(p).not.toMatch(/quando o texto for aprovado|Esta política é uma minuta/);
  });

  it('o código sustenta o que a privacidade diz sobre limpeza, exclusão e limite por IP', () => {
    const lead = ler('../../workers/src/lead-retention.ts');
    expect(lead).toMatch(/NAO_CONVERTIDO_MESES = 12;[^]*DESCARTADO_DIAS = 30;/);
    expect(lead).toContain("WHERE conta_id IS NULL AND status <> 'convertido'"); expect(lead).toContain('o.intervalMs ?? 6 * 3_600_000');
    expect(lead).toContain('UPDATE crm_opportunities SET lead_id = NULL'); expect(lead).toContain('detalhe: { ...out }');
    expect(ler('../../../packages/auth/src/attempts.ts')).toMatch(/ATTEMPT_RETENTION_MS = 24 \* 3_600_000;/);
    expect(ler('../../workers/src/attempt-retention.ts')).toContain('o.intervalMs ?? 3_600_000');
    expect(ler('../../workers/src/audit-ip-retention.ts')).toMatch(/AUDIT_IP_MESES = 12;[^]*UPDATE audit_log SET ip = NULL/);
    const main = ler('../../workers/src/main.ts');
    for (const f of ['startAttemptRetention({', 'startLeadRetention({', 'startAuditIpRetention({']) expect(main, f).toContain(f);
    const login = ler('../../../packages/auth/src/handler.ts');
    expect(login).toContain("acquireAttempt(db, 'conta', email, t)"); expect(login).toContain("acquireAttempt(db, 'ip', ip, t)");
    expect(ler('../app/api/_lib/commercial/index.ts')).toMatch(/limitedForm: \(r\) => r\.path === LEADS_PATH/);
    expect(ler('../app/api/_lib/editorial/index.ts')).toMatch(/limitedForm: \(r\) => r\.path === `\$\{PUB\}\/right-of-reply`/);
    expect(ler('../app/api/_lib/titular.ts')).toMatch(/titular:\$\{c\.ip\}[^]*titular-contato:/);
    expect(ler('../app/api/_lib/agenda.ts')).toContain('`agenda:${c.ip}`');
    // registro por pedido: só a função de exclusão, restrita a quem gerencia o comercial; a limpeza automática grava só quantidades
    const rota = ler('../app/api/_lib/commercial/index.ts');
    expect(rota).toContain('if (!actor?.canManageCommercial) return { status: 403');
    expect(rota).toContain("deleteLeadById(db, leadId, { at: now, actorId: actor.id, actorRole: c.session?.role ?? null, origin: 'studio' }, salt)");
    expect(ler('../../../packages/commercial/src/lead-deletion.ts')).toContain('values({ id: randomUUID(), leadRefHash: hash, at: meta.at, actorId: meta.actorId, actorRole: meta.actorRole, origin: meta.origin })');
    for (const [nome, fonte] of [['lead-retention.ts', lead], ['main.ts', main]] as const) expect(fonte, nome).not.toMatch(/commercialLeadDeletions|commercial_lead_deletions|deleteLeadById|retainDiscardedLeads|leadAuditSalt/);
  });

  it('o código sustenta o que a privacidade diz sobre o login: o e-mail digitado não vai à auditoria', () => {
    const handler = ler('../../../packages/auth/src/handler.ts');
    expect(handler).toMatch(/const emailRef = auditEmail\(email\)/);
    expect(handler).not.toMatch(/detalhe: \{ email\b/);
  });

  it('correções: não afirma que o portal não publicou matérias nem quantas correções existem; diz onde cada uma aparece', () => {
    expect(texto('correcoes')).not.toMatch(/não publicou|não há correções|nenhuma correção/i);
    expect(texto('correcoes')).toContain('Cada correção aparece na própria matéria, com data e descrição, em “Histórico de correções”. Esta página ainda não reúne as correções numa lista.');
    // A frase só vale enquanto a matéria mostrar o histórico com esse título.
    expect(ler('../app/(portal)/noticia/[slug]/page.tsx')).toContain('Histórico de correções');
  });

  it('as outras páginas não contradizem o texto: correções, contato, The Loyal, aviso de cookies, formulário, rodapé e termos', () => {
    expect(texto('correcoes')).toMatch(/Correção e remoção são pedidas pelo formulário desta página; o direito de resposta, por contato@loyaltynews\.com\.br/);
    expect(texto('correcoes')).not.toMatch(/canal do encarregado/);
    expect(texto('contato')).toMatch(/Notificação de direitos autorais, direito de resposta e demais pedidos de titulares de dados: escreva para contato@loyaltynews\.com\.br/);
    // notificação autoral vai por e-mail (o formulário só cobre dado pessoal), sem prazo novo (DP-69)
    expect(texto('correcoes')).toContain('podem enviar notificação para contato@loyaltynews.com.br; analisamos, retiramos quando cabível e mantemos registro do prazo e da decisão.');
    expect(texto('correcoes') + texto('contato')).not.toMatch(/formulário abaixo|notificação de direitos autorais[^.\]]*formulário/i);
    expect(texto('contato')).not.toMatch(/direito de resposta, notificação|e pedidos de titulares de dados: use o formulário|canal do encarregado/);
    for (const slug of ['termos', 'contato']) expect(texto(slug), slug).toContain('Razão social: REINERS MEDIA LTDA. CNPJ: 66.084.338/0001-87.');
    // DP-132: inscrição aberta sem envio; o formulário diz o que é guardado e que a primeira mensagem será a confirmação, como a política
    const loyal = ler('../app/(portal)/the-loyal/page.tsx') + ler('../app/(portal)/the-loyal/TheLoyalForm.tsx');
    expect(loyal).not.toMatch(/Nenhum e-mail é coletado/);
    expect(loyal).toMatch(/Nada é enviado por enquanto; a primeira mensagem será um pedido de confirmação/);
    const banner = ler('../app/(portal)/_consentimento/Consentimento.tsx').replace(/\s+/g, ' ');
    expect(banner).not.toMatch(/sem dados pessoais/); expect(banner).toMatch(/identificadores, que são dados pessoais/);
    expect(POLITICA_COOKIES_VERSAO).toBe('2026-11-27'); // o texto mudou: o consentimento anterior deixa de valer
    expect(ler('../app/(portal)/_titular/PedidoTitularForm.tsx')).not.toMatch(/canal do encarregado/);
    expect(ler('../app/(portal)/_components/SiteFooter.tsx')).toMatch(/\{EMPRESA\.razaoSocial\} · CNPJ \{EMPRESA\.cnpj\}/);
    expect(EMPRESA).toEqual({ razaoSocial: 'REINERS MEDIA LTDA', cnpj: '66.084.338/0001-87' });
  });

  it('a política não contradiz o produto: fonte primária priorizada, número e citação só com fonte (o processo não é descrito: D09)', () => {
    const pe = texto('politica-editorial');
    expect(texto('sobre')).toMatch(/Priorizamos fontes primárias e públicas/);
    expect(pe).toMatch(/Números, datas, valores e citações só entram no texto quando constam na fonte/);
    expect(pe).toContain('A equipe editorial responde pelo que é publicado.');
  });
});

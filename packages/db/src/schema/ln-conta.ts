// LN 2027, Fase 3 (DP-139, flags lnConta e lnNewsletterPro): Conta LN do leitor, favoritos, alertas, consentimentos e edições das newsletters.
// O leitor é SEPARADO dos usuários do Studio: tabelas, sessão e cookie próprios (nada em auth_user/auth_session), então uma sessão de
// leitor nunca abre o Studio. DADO PESSOAL (e-mail, nome, cargo, empresa): classe restrita, nunca sai em rota pública nem em log.
// Consentimento é IMUTÁVEL (trigger ln_reject_mutation): revogar grava um registro novo com aceito=false. Excluir a conta anonimiza o
// leitor (e-mail e perfil apagados, excluido_em preenchido) e mantém os consentimentos como prova, ligados só ao id.
// Nada é enviado: o envio de e-mail segue desligado; ln_email_saida guarda só o que SERIA enviado (modelo e destinatário, sem token).
import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { lnPrograms } from './ln-programas';
import { loyaltyCampaigns } from './loyalty-campaigns';

export const lnLeitores = pgTable(
  'ln_leitores',
  {
    id: text('id').primaryKey(),
    /** minúsculo; null depois da exclusão (anonimizado). */
    email: text('email'),
    /** Celular em E.164 (+55DDD9XXXXXXXX), confirmado por código no WhatsApp. Entrada da conta (dono, 17/12). null depois da exclusão. */
    telefone: text('telefone'),
    nome: text('nome'),
    /** consumidor | profissional; null até a etapa 2. */
    perfil: text('perfil'),
    cargo: text('cargo'),
    empresa: text('empresa'),
    area: text('area'),
    /** scrypt (sal + derivação); null = entra só por link. */
    senhaHash: text('senha_hash'),
    /** 1 a 4 enquanto o cadastro está em andamento; 5 = concluído. */
    etapa: integer('etapa').notNull().default(1),
    confirmadoEm: timestamp('confirmado_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
    excluidoEm: timestamp('excluido_em', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('ln_leitores_email_uq').on(t.email),
    uniqueIndex('ln_leitores_telefone_uq').on(t.telefone),
    check('ln_leitores_telefone', sql`${t.telefone} IS NULL OR ${t.telefone} ~ '^\\+55[1-9][0-9]9[0-9]{8}$'`),
    check('ln_leitores_perfil', sql`${t.perfil} IS NULL OR ${t.perfil} IN ('consumidor', 'profissional')`),
    check('ln_leitores_area', sql`${t.area} IS NULL OR ${t.area} IN ('programa_fidelidade', 'banco_emissor', 'varejo', 'viagem', 'tecnologia', 'agencia', 'consultoria', 'outro')`),
    check('ln_leitores_etapa', sql`${t.etapa} BETWEEN 1 AND 5`),
    check('ln_leitores_excluido', sql`${t.excluidoEm} IS NULL OR (${t.email} IS NULL AND ${t.telefone} IS NULL AND ${t.nome} IS NULL AND ${t.cargo} IS NULL AND ${t.empresa} IS NULL AND ${t.senhaHash} IS NULL)`),
    check('ln_leitores_ativo_com_contato', sql`${t.excluidoEm} IS NOT NULL OR ${t.email} IS NOT NULL OR ${t.telefone} IS NOT NULL`),
    check('ln_leitores_textos', sql`coalesce(char_length(${t.nome}), 0) <= 120 AND coalesce(char_length(${t.cargo}), 0) <= 120 AND coalesce(char_length(${t.empresa}), 0) <= 120 AND coalesce(char_length(${t.email}), 0) <= 320`),
  ],
);

/** Sessão do leitor: só o hash do token fica no banco; o token vai no cookie ln_leitor (httpOnly). */
export const lnLeitorSessoes = pgTable(
  'ln_leitor_sessoes',
  {
    id: text('id').primaryKey(),
    leitorId: text('leitor_id').notNull().references(() => lnLeitores.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    criadaEm: timestamp('criada_em', { withTimezone: true }).notNull(),
    expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
    revogadaEm: timestamp('revogada_em', { withTimezone: true }),
  },
  (t) => [uniqueIndex('ln_leitor_sessoes_token_uq').on(t.tokenHash), index('ln_leitor_sessoes_leitor_idx').on(t.leitorId)],
);

/** Link mágico: 15 minutos, uso único. Só o hash fica no banco. */
export const lnLeitorLinks = pgTable(
  'ln_leitor_links',
  {
    tokenHash: text('token_hash').primaryKey(),
    leitorId: text('leitor_id').notNull().references(() => lnLeitores.id, { onDelete: 'cascade' }),
    /** Para onde ir depois de entrar (caminho do próprio site). */
    destino: text('destino'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
    usadoEm: timestamp('usado_em', { withTimezone: true }),
  },
  (t) => [
    index('ln_leitor_links_leitor_idx').on(t.leitorId),
    check('ln_leitor_links_destino', sql`${t.destino} IS NULL OR (${t.destino} LIKE '/%' AND ${t.destino} NOT LIKE '//%' AND char_length(${t.destino}) <= 300)`),
  ],
);

export const lnFavoritos = pgTable(
  'ln_favoritos',
  {
    leitorId: text('leitor_id').notNull().references(() => lnLeitores.id, { onDelete: 'cascade' }),
    programId: text('program_id').notNull().references(() => lnPrograms.id, { onDelete: 'cascade' }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.leitorId, t.programId] })],
);

export const lnAlertas = pgTable(
  'ln_alertas',
  {
    id: text('id').primaryKey(),
    leitorId: text('leitor_id').notNull().references(() => lnLeitores.id, { onDelete: 'cascade' }),
    programId: text('program_id').references(() => lnPrograms.id, { onDelete: 'cascade' }),
    /** tipo de campanha (transferencia, compra_pontos...), opcional. */
    tipo: text('tipo'),
    ativo: boolean('ativo').notNull().default(true),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_alertas_leitor_idx').on(t.leitorId),
    check('ln_alertas_alvo', sql`${t.programId} IS NOT NULL OR ${t.tipo} IS NOT NULL`),
    check('ln_alertas_tipo', sql`${t.tipo} IS NULL OR ${t.tipo} ~ '^[a-z_]{3,40}$'`),
  ],
);

/** Um registro por finalidade; imutável. O estado vigente é o registro mais recente de (leitor, finalidade, contexto). */
export const lnConsentimentos = pgTable(
  'ln_consentimentos',
  {
    id: text('id').primaryKey(),
    leitorId: text('leitor_id').notNull().references(() => lnLeitores.id, { onDelete: 'restrict' }),
    finalidade: text('finalidade').notNull(),
    /** ex.: id do webinar, para compartilhar_com_patrocinador. '' quando não se aplica. */
    contextoId: text('contexto_id').notNull().default(''),
    aceito: boolean('aceito').notNull(),
    textoVersao: text('texto_versao').notNull(),
    textoExibido: text('texto_exibido').notNull(),
    origem: text('origem').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_consentimentos_leitor_idx').on(t.leitorId, t.finalidade, t.contextoId, t.criadoEm),
    check('ln_consentimentos_finalidade', sql`${t.finalidade} IN ('newsletter_the_loyal', 'newsletter_the_loyal_pro', 'alertas_campanhas', 'compartilhar_com_patrocinador')`),
    check('ln_consentimentos_origem', sql`${t.origem} IN ('cadastro', 'conta', 'webinar', 'bloco_newsletter', 'descadastro', 'exclusao', 'migracao')`),
    check('ln_consentimentos_patrocinador', sql`${t.finalidade} <> 'compartilhar_com_patrocinador' OR ${t.contextoId} <> ''`),
    check('ln_consentimentos_texto', sql`char_length(${t.textoExibido}) BETWEEN 1 AND 4000 AND char_length(${t.textoVersao}) BETWEEN 1 AND 80`),
  ],
);

/** Fila de alertas: uma linha por leitor e campanha (dedupe: a mesma campanha nunca vai duas vezes). Agrupada por dia no envio. */
export const lnAlertaEnvios = pgTable(
  'ln_alerta_envios',
  {
    leitorId: text('leitor_id').notNull().references(() => lnLeitores.id, { onDelete: 'cascade' }),
    campaignId: text('campaign_id').notNull().references(() => loyaltyCampaigns.id, { onDelete: 'cascade' }),
    /** dia (America/Sao_Paulo, AAAA-MM-DD) do e-mail agrupado. */
    dia: text('dia').notNull(),
    /** retido (envio desligado), enviado, cancelado. */
    estado: text('estado').notNull().default('retido'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.leitorId, t.campaignId] }),
    index('ln_alerta_envios_dia_idx').on(t.dia, t.estado),
    check('ln_alerta_envios_estado', sql`${t.estado} IN ('retido', 'enviado', 'cancelado')`),
    check('ln_alerta_envios_dia', sql`${t.dia} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
  ],
);

/** O que SERIA enviado (envio desligado): modelo e destinatário, sem token nem corpo. */
export const lnEmailSaida = pgTable(
  'ln_email_saida',
  {
    id: text('id').primaryKey(),
    leitorId: text('leitor_id').references(() => lnLeitores.id, { onDelete: 'set null' }),
    modelo: text('modelo').notNull(),
    /** retido (envio desligado) ou enviado. */
    estado: text('estado').notNull().default('retido'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_email_saida_criado_idx').on(t.criadoEm),
    check('ln_email_saida_modelo', sql`${t.modelo} IN ('link_magico', 'boas_vindas', 'confirmacao', 'alerta_campanhas', 'the_loyal', 'the_loyal_pro', 'teste_edicao')`),
    check('ln_email_saida_estado', sql`${t.estado} IN ('retido', 'enviado')`),
  ],
);

/** Edição da The Loyal (diária) ou da The Loyal Pro (semanal), montada no Studio > Newsletter. */
export const lnNewsletterEdicoes = pgTable(
  'ln_newsletter_edicoes',
  {
    id: text('id').primaryKey(),
    newsletter: text('newsletter').notNull(),
    assunto: text('assunto').notNull(),
    preCabecalho: text('pre_cabecalho').notNull().default(''),
    blocos: jsonb('blocos').$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    status: text('status').notNull().default('rascunho'),
    agendadaPara: timestamp('agendada_para', { withTimezone: true }),
    enviadaEm: timestamp('enviada_em', { withTimezone: true }),
    criadaPor: text('criada_por').notNull(),
    criadaEm: timestamp('criada_em', { withTimezone: true }).notNull(),
    atualizadaPor: text('atualizada_por').notNull(),
    atualizadaEm: timestamp('atualizada_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_newsletter_edicoes_idx').on(t.newsletter, t.criadaEm),
    check('ln_newsletter_edicoes_newsletter', sql`${t.newsletter} IN ('the_loyal', 'the_loyal_pro')`),
    check('ln_newsletter_edicoes_status', sql`${t.status} IN ('rascunho', 'agendada', 'enviada', 'cancelada')`),
    check('ln_newsletter_edicoes_agendada', sql`${t.status} <> 'agendada' OR ${t.agendadaPara} IS NOT NULL`),
    check('ln_newsletter_edicoes_textos', sql`char_length(${t.assunto}) BETWEEN 1 AND 150 AND char_length(${t.preCabecalho}) <= 200`),
  ],
);

/** Código de entrada de 6 dígitos pelo WhatsApp: 10 minutos, uso único, até 5 tentativas. Só o hash (HMAC com o telefone) fica no banco. */
export const lnLeitorCodigos = pgTable(
  'ln_leitor_codigos',
  {
    id: text('id').primaryKey(),
    telefone: text('telefone').notNull(),
    codigoHash: text('codigo_hash').notNull(),
    destino: text('destino'),
    tentativas: integer('tentativas').notNull().default(0),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
    usadoEm: timestamp('usado_em', { withTimezone: true }),
  },
  (t) => [index('ln_leitor_codigos_telefone_idx').on(t.telefone, t.criadoEm), check('ln_leitor_codigos_tentativas', sql`${t.tentativas} BETWEEN 0 AND 5`)],
);

/** Saída de WhatsApp: o que SERIA enviado enquanto não há serviço de envio (nem o código nem o telefone ficam aqui). */
export const lnWhatsappSaida = pgTable(
  'ln_whatsapp_saida',
  {
    id: text('id').primaryKey(),
    leitorId: text('leitor_id').references(() => lnLeitores.id, { onDelete: 'set null' }),
    modelo: text('modelo').notNull(),
    estado: text('estado').notNull().default('retido'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_whatsapp_saida_criado_idx').on(t.criadoEm),
    check('ln_whatsapp_saida_modelo', sql`${t.modelo} IN ('codigo_entrada', 'alerta_campanhas')`),
    check('ln_whatsapp_saida_estado', sql`${t.estado} IN ('retido', 'enviado')`),
  ],
);

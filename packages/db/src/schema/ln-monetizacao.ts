// LN 2027, Fases 4 e 5 (flags lnPatrocinio e lnPro): webinars, estudos, fornecedores, lista de interesse do Pro e acesso Pro.
// Decisão do dono (17/12): por ora só COLETAR DADOS. Nada aqui tem preço, checkout ou cobrança; o acesso Pro é concedido à mão
// no Studio. DADO PESSOAL (nome, e-mail, empresa, cargo, telefone): classe restrita, nunca sai em rota pública nem em log.
// Exportação para patrocinador: só leads com consentimento_patrocinador = true, e toda exportação fica registrada.
import { sql } from 'drizzle-orm';
import { boolean, check, customType, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { lnBrands } from './ln-programas';
import { lnLeitores } from './ln-conta';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

/** Webinar (LN-4.06). Patrocinador opcional (marca do módulo Marcas). */
export const lnWebinars = pgTable(
  'ln_webinars',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    titulo: text('titulo').notNull(),
    descricao: text('descricao').notNull(),
    inicio: timestamp('inicio', { withTimezone: true }).notNull(),
    duracaoMin: integer('duracao_min').notNull(),
    patrocinadorBrandId: text('patrocinador_brand_id').references(() => lnBrands.id, { onDelete: 'set null' }),
    /** Link da transmissão (só mostrado a inscritos). */
    urlTransmissao: text('url_transmissao'),
    urlGravacao: text('url_gravacao'),
    /** rascunho | agendado | ao_vivo | gravado | cancelado. Só os quatro últimos aparecem no portal. */
    status: text('status').notNull().default('rascunho'),
    criadoPor: text('criado_por').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('ln_webinars_slug_uq').on(t.slug),
    index('ln_webinars_inicio_idx').on(t.inicio),
    check('ln_webinars_status', sql`${t.status} IN ('rascunho', 'agendado', 'ao_vivo', 'gravado', 'cancelado')`),
    check('ln_webinars_slug', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('ln_webinars_duracao', sql`${t.duracaoMin} BETWEEN 5 AND 600`),
    check('ln_webinars_urls', sql`(${t.urlTransmissao} IS NULL OR ${t.urlTransmissao} ~ '^https://') AND (${t.urlGravacao} IS NULL OR ${t.urlGravacao} ~ '^https://')`),
  ],
);

/** Estudo (LN-5.03): PDF guardado no banco (rota protegida entrega; nunca URL pública). */
export const lnEstudos = pgTable(
  'ln_estudos',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    titulo: text('titulo').notNull(),
    resumo: text('resumo').notNull(),
    /** aberto_com_cadastro | pro */
    acesso: text('acesso').notNull().default('aberto_com_cadastro'),
    patrocinadorBrandId: text('patrocinador_brand_id').references(() => lnBrands.id, { onDelete: 'set null' }),
    /** rascunho | publicado | despublicado */
    status: text('status').notNull().default('rascunho'),
    publicadoEm: timestamp('publicado_em', { withTimezone: true }),
    criadoPor: text('criado_por').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('ln_estudos_slug_uq').on(t.slug),
    check('ln_estudos_acesso', sql`${t.acesso} IN ('aberto_com_cadastro', 'pro')`),
    check('ln_estudos_status', sql`${t.status} IN ('rascunho', 'publicado', 'despublicado')`),
    check('ln_estudos_slug', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

/** Arquivo do estudo (PDF até 20 MB). Separado para a listagem não carregar os bytes. */
export const lnEstudoArquivos = pgTable(
  'ln_estudo_arquivos',
  {
    estudoId: text('estudo_id').primaryKey().references(() => lnEstudos.id, { onDelete: 'cascade' }),
    nomeArquivo: text('nome_arquivo').notNull(),
    tipo: text('tipo').notNull(),
    tamanho: integer('tamanho').notNull(),
    sha256: text('sha256').notNull(),
    conteudo: bytea('conteudo').notNull(),
    enviadoEm: timestamp('enviado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('ln_estudo_arquivos_tipo', sql`${t.tipo} = 'application/pdf'`),
    check('ln_estudo_arquivos_tamanho', sql`${t.tamanho} BETWEEN 1 AND 20971520`),
  ],
);

/** Fornecedor do diretório (LN-5.04), sempre ligado a uma marca. Ordem editorial ou alfabética; destaque pago só sinalizado. */
export const lnFornecedores = pgTable(
  'ln_fornecedores',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    brandId: text('brand_id').notNull().references(() => lnBrands.id, { onDelete: 'restrict' }),
    descricao: text('descricao').notNull(),
    /** Tipos de solução (lista fechada no código). */
    solucoes: jsonb('solucoes').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** [{ titulo, resumo, url? }] */
    cases: jsonb('cases').$type<{ titulo: string; resumo: string; url?: string }[]>().notNull().default(sql`'[]'::jsonb`),
    site: text('site'),
    /** Destaque comercial: se true, o portal mostra o selo "Patrocinado". Nunca muda a ordem. */
    destaquePago: boolean('destaque_pago').notNull().default(false),
    /** rascunho | publicado | despublicado */
    status: text('status').notNull().default('rascunho'),
    criadoPor: text('criado_por').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('ln_fornecedores_slug_uq').on(t.slug),
    check('ln_fornecedores_status', sql`${t.status} IN ('rascunho', 'publicado', 'despublicado')`),
    check('ln_fornecedores_slug', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('ln_fornecedores_site', sql`${t.site} IS NULL OR ${t.site} ~ '^https://'`),
  ],
);

/**
 * Lead único para webinar (inscrição), estudo (download), fornecedor (pedido de apresentação) e Pro (lista de interesse).
 * Funciona sem a Conta LN (formulário simples); se o leitor estiver logado, leva o leitor_id. Um registro por origem + alvo + e-mail
 * (repetir atualiza e soma vezes). O consentimento ao patrocinador guarda o texto e a versão vistos.
 */
export const lnLeads = pgTable(
  'ln_leads',
  {
    id: text('id').primaryKey(),
    /** webinar | estudo | fornecedor | pro_interesse */
    origem: text('origem').notNull(),
    /** id do webinar, estudo ou fornecedor; '' para pro_interesse. */
    alvoId: text('alvo_id').notNull().default(''),
    leitorId: text('leitor_id').references(() => lnLeitores.id, { onDelete: 'set null' }),
    nome: text('nome').notNull(),
    email: text('email').notNull(),
    empresa: text('empresa'),
    cargo: text('cargo'),
    telefone: text('telefone'),
    mensagem: text('mensagem'),
    /** Pro: o que mais interessa (lista fechada no código). */
    interesses: jsonb('interesses').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    patrocinadorBrandId: text('patrocinador_brand_id').references(() => lnBrands.id, { onDelete: 'set null' }),
    consentimentoPatrocinador: boolean('consentimento_patrocinador').notNull().default(false),
    consentimentoTexto: text('consentimento_texto'),
    consentimentoVersao: text('consentimento_versao'),
    vezes: integer('vezes').notNull().default(1),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
    /** Anonimizado a pedido do titular (dados apagados, fica a contagem). */
    excluidoEm: timestamp('excluido_em', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('ln_leads_origem_alvo_email_uq').on(t.origem, t.alvoId, t.email),
    index('ln_leads_origem_alvo_idx').on(t.origem, t.alvoId, t.criadoEm),
    check('ln_leads_origem', sql`${t.origem} IN ('webinar', 'estudo', 'fornecedor', 'pro_interesse')`),
    check('ln_leads_alvo', sql`(${t.origem} = 'pro_interesse') = (${t.alvoId} = '')`),
    check('ln_leads_consentimento', sql`NOT ${t.consentimentoPatrocinador} OR (${t.patrocinadorBrandId} IS NOT NULL AND ${t.consentimentoTexto} IS NOT NULL AND ${t.consentimentoVersao} IS NOT NULL)`),
    check('ln_leads_textos', sql`char_length(${t.nome}) <= 120 AND char_length(${t.email}) <= 320 AND coalesce(char_length(${t.empresa}), 0) <= 120 AND coalesce(char_length(${t.cargo}), 0) <= 120 AND coalesce(char_length(${t.mensagem}), 0) <= 2000`),
  ],
);

/** Registro de toda exportação de leads (quem, quando, quantos, se foi para patrocinador). Só cresce. */
export const lnLeadExportacoes = pgTable(
  'ln_lead_exportacoes',
  {
    id: text('id').primaryKey(),
    origem: text('origem').notNull(),
    alvoId: text('alvo_id').notNull().default(''),
    atorId: text('ator_id').notNull(),
    paraPatrocinador: boolean('para_patrocinador').notNull(),
    quantidade: integer('quantidade').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [index('ln_lead_exportacoes_alvo_idx').on(t.origem, t.alvoId, t.criadoEm)],
);

/**
 * Acesso Pro (LN-5.01) concedido à mão no Studio: sem preço, sem cobrança. Liga por leitor (Conta LN) ou por e-mail
 * (vale quando a pessoa criar a conta com esse e-mail). Verificação sempre no servidor.
 */
export const lnAssinaturas = pgTable(
  'ln_assinaturas',
  {
    id: text('id').primaryKey(),
    leitorId: text('leitor_id').references(() => lnLeitores.id, { onDelete: 'cascade' }),
    email: text('email'),
    empresa: text('empresa'),
    /** pro | fornecedor_essencial | fornecedor_parceiro | fornecedor_fundador */
    plano: text('plano').notNull(),
    inicio: timestamp('inicio', { withTimezone: true }).notNull(),
    fim: timestamp('fim', { withTimezone: true }),
    /** ativa | suspensa | cancelada */
    status: text('status').notNull().default('ativa'),
    concedidaPor: text('concedida_por').notNull(),
    observacao: text('observacao'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_assinaturas_leitor_idx').on(t.leitorId),
    index('ln_assinaturas_email_idx').on(t.email),
    check('ln_assinaturas_alvo', sql`${t.leitorId} IS NOT NULL OR ${t.email} IS NOT NULL`),
    check('ln_assinaturas_plano', sql`${t.plano} IN ('pro', 'fornecedor_essencial', 'fornecedor_parceiro', 'fornecedor_fundador')`),
    check('ln_assinaturas_status', sql`${t.status} IN ('ativa', 'suspensa', 'cancelada')`),
  ],
);

/**
 * Planos (LN-5.01/5.07). O código de cobrança existe, mas fica desligado (flag planosPagos): por decisão do dono (17/12)
 * tudo é grátis por enquanto. preco_centavos null = sem preço definido (nunca inventar; o comercial preenche no Studio).
 */
export const lnPlanos = pgTable(
  'ln_planos',
  {
    slug: text('slug').primaryKey(),
    nome: text('nome').notNull(),
    descricao: text('descricao').notNull().default(''),
    beneficios: jsonb('beneficios').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    precoCentavos: integer('preco_centavos'),
    /** mensal | anual */
    periodicidade: text('periodicidade'),
    ativo: boolean('ativo').notNull().default(false),
    ordem: integer('ordem').notNull().default(0),
    atualizadoPor: text('atualizado_por'),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('ln_planos_slug', sql`${t.slug} IN ('pro', 'fornecedor_essencial', 'fornecedor_parceiro', 'fornecedor_fundador')`),
    check('ln_planos_preco', sql`${t.precoCentavos} IS NULL OR ${t.precoCentavos} >= 0`),
    check('ln_planos_periodicidade', sql`${t.periodicidade} IS NULL OR ${t.periodicidade} IN ('mensal', 'anual')`),
  ],
);

/** Pedido de cobrança. Só nasce com planosPagos ligada; o provedor padrão é 'manual' (nota e baixa no Studio). */
export const lnPedidos = pgTable(
  'ln_pedidos',
  {
    id: text('id').primaryKey(),
    leitorId: text('leitor_id').references(() => lnLeitores.id, { onDelete: 'set null' }),
    email: text('email').notNull(),
    empresa: text('empresa'),
    documento: text('documento'),
    planoSlug: text('plano_slug').notNull().references(() => lnPlanos.slug, { onDelete: 'restrict' }),
    valorCentavos: integer('valor_centavos').notNull(),
    periodicidade: text('periodicidade').notNull(),
    /** manual | (outro provedor, quando o dono escolher) */
    provedor: text('provedor').notNull().default('manual'),
    referenciaExterna: text('referencia_externa'),
    /** aberto | pago | cancelado | expirado */
    estado: text('estado').notNull().default('aberto'),
    assinaturaId: text('assinatura_id').references(() => lnAssinaturas.id, { onDelete: 'set null' }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
    pagoEm: timestamp('pago_em', { withTimezone: true }),
  },
  (t) => [
    index('ln_pedidos_estado_idx').on(t.estado, t.criadoEm),
    check('ln_pedidos_estado', sql`${t.estado} IN ('aberto', 'pago', 'cancelado', 'expirado')`),
    check('ln_pedidos_valor', sql`${t.valorCentavos} >= 0`),
    check('ln_pedidos_periodicidade', sql`${t.periodicidade} IN ('mensal', 'anual')`),
  ],
);

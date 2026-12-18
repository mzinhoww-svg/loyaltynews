/**
 * Feature flags do produto. TODAS desligadas por padrão (fast-track, regra 3).
 * Ligar uma flag é decisão registrada (gate, ato do proprietário ou mudança protegida), nunca default de código.
 */
export const FLAG_DEFAULTS = {
  /** Instagram construído e desligado (D05; ligar = P-02). */
  instagram: false,
  /** The Loyal (newsletter) construída e desligada (D05; ligar = P-01). */
  theLoyal: false,
  /** Publicação autônoma no portal, só após gates de R6 (D06). */
  publicacaoAutonoma: false,
  /** Registro de publicação no portal disparado pelo CMS/Studio (sessão autenticada com MFA), após os gates automáticos (ADR-017). */
  publicacaoPortal: false,
  /** Publicação no LinkedIn via mLabs (R5-02). */
  linkedinPublicacao: false,
  /** Auto-post autônomo da Fábrica na página LinkedIn "Loyalty News" via mLabs (DP-115; canal social escolhido pelo Founder em 05/12/2026). Só o canal `linkedin`. */
  linkedin: false,
  /** Ingestão de pessoas no Intelligence (J-01: parecer, controlador, processador). */
  intelligencePessoas: false,
  /**
   * Diretório do Intelligence visível: Empresas, Pessoas e Moves no portal, na API pública e no Studio (Entity intelligence, Organogramas,
   * Watchlists). Desligado em produção por decisão do dono (07/12/2026: "deixe apenas o radar por enquanto"). Não apaga dados nem para a coleta
   * do Intelligence (essa segue `intelligencePessoas`); o radar de campanhas e a fila de pedidos do titular não dependem desta flag.
   */
  intelligenceDiretorio: false,
  /** Venda no ad server / formatos disponíveis (CP-12). */
  adServerVendas: false,
  /** Checkout de planos pagos (R5-14: PJ e meio de pagamento). */
  planosPagos: false,
  /**
   * Área do assinante do Intelligence: o cliente B2B lê o próprio briefing semanal e o painel trimestral no portal, por link pessoal de acesso
   * gerado e revogado no Studio. Desligada, o link responde 404. Não cobra nada (cobrança segue `planosPagos`); ligar é decisão do dono.
   */
  intelligenceAssinantes: false,
  /** Chamadas de modelo em produção (model.policy production_enabled=false). */
  modelosHabilitados: false,
  /** Rótulo de conteúdo gerado por IA, pronto e desligado (D09). */
  rotulagemIa: false,
  /** Retargeting e tracking que exige consentimento. */
  retargeting: false,
  /** Rituais da organização agêntica (ativam após o gate R4). */
  rituais: false,
  /** Coleta de analytics (J-15: política publicada e consentimento por finalidade). */
  analytics: false,
  /** Portal: Market Data (estado de disponibilidade, Blueprint §1). */
  portalMarketData: false,
  /** Portal: Podcast / Loyalty Talks. */
  portalPodcast: false,
  /** Portal: formulários públicos (contato, mídia kit, newsletter). */
  portalFormularios: false,
  /** LN 2027 Fase 1: base comparativa de programas no portal (/programas) e no menu. Studio Programas e Marcas não dependem dela. */
  lnProgramas: false,
  /** LN 2027 Fase 2: calendário de campanhas no portal (/campanhas), blocos na home e na página do programa. */
  lnCampanhas: false,
  /** LN 2027: Market Data (/indicadores) no visual novo, variação C "Decisão primeiro" escolhida pelo dono em 17/12/2026. */
  lnMarketData: false,
  /** LN 2027 Fase 3: Conta LN do leitor (cadastro, favoritos, alertas, consentimentos). Sem envio de e-mail. */
  lnConta: false,
  /**
   * LN 2027: acesso à Conta LN no CABEÇALHO do portal ("Entrar" com ícone de pessoa para /conta/entrar; "Minha conta" com sessão do leitor).
   * Alternativa pedida pelo dono em 17/12/2026 para comparar com a decisão de 16/12 ("Entrar" só no rodapé, que segue indo ao Studio).
   * Só tem efeito com `lnConta` ligada. Staging apenas; produção depende de decisão do dono depois de ver as telas.
   */
  lnContaCabecalho: false,
  /** LN 2027 Fase 3: The Loyal Pro (semanal, profissionais): inscrição e montagem no Studio. Envio segue desligado. */
  lnNewsletterPro: false,
  /** LN 2027 Fase 4: espaços patrocinados, links de afiliado e webinars no portal. */
  lnPatrocinio: false,
  /**
   * LN 2027 Fase 5: LN Pro. Hoje liga a vitrine /pro (produtos Pro explicados, abertos) e o item "Pro" no menu do portal; depois, estudos,
   * fornecedores e base completa para membros. Sem preço nem cobrança (o corte premium segue desligado em acesso-premium.ts).
   */
  lnPro: false,
  /** Fábrica editorial: coletor determinístico de fontes (ADR-007). */
  editorialCollector: false,
  /** Agenda de eventos: semente curada + Panrotas (página de cada evento), gravada aprovada pelo serviço com fonte (DP-126). */
  agendaColetor: false,
  /** Fábrica editorial: pipeline de redação e checagem (WF01/WF02). */
  editorialPipeline: false,
  /** Despacho de tarefas ao OpenBot pelo adaptador `@ln/openbot` (ADR-003, R2-10; protocolo em packages/openbot/docs/PROTOCOL.md). */
  openbotDispatch: false,
  /** Leitores externos por provedor (DP-32; DP-36: Bright Data com uma conta). Liga o createReader do @ln/intelligence só pelo resolvedor (ADR-022, adendo 2). */
  leitorViaProvedor: false,
} as const satisfies Record<string, false>;

export type FlagName = keyof typeof FLAG_DEFAULTS;
export type FlagState = Record<FlagName, boolean>;

/** Resolve uma flag. Sem override explícito, vale o default (desligado). */
export function isEnabled(name: FlagName, overrides: Partial<FlagState> = {}): boolean {
  return overrides[name] ?? FLAG_DEFAULTS[name];
}

// ── ADR-022: flags de produto ligadas por ambiente e por decisão registrada (condições N1–N9 do Security, doc 18) ──

/** Formato de id de decisão aceito no registro (N5). Placeholder não passa. */
export const DECISION_ID = /^DP-\d{2,3}$/;

export type FlagRelease = { staging: string | null; production: string | null };

/**
 * Registro de liberação. Uma flag só liga num ambiente com o id da decisão aqui.
 * Produção: só por commit revisado que preencha `production` E ponha a flag em PRODUCTION_FLAGS_ON; o id tem de existir em
 * governance/decisions.yaml (N6, teste do contrato).
 */
export const FLAG_RELEASES = {
  // DP-139, LN 2027 (16/12/2026): o dono aprovou as fases 0 a 5 e libera a produção depois de ver as telas; até lá, só staging.
  lnProgramas: { staging: 'DP-139', production: 'DP-141' }, // DP-141 (17/12/2026): o Founder ligou /programas em produção
  lnCampanhas: { staging: 'DP-139', production: 'DP-141' }, // DP-141 (17/12/2026): o Founder ligou /campanhas em produção
  lnMarketData: { staging: 'DP-139', production: 'DP-140' }, // DP-140 (17/12/2026): o Founder escolheu a variação C e liberou a produção
  lnConta: { staging: 'DP-139', production: 'DP-144' }, // DP-144 (17/12/2026): o Founder ligou a Conta LN (entrada por WhatsApp, número do Revela)
  lnNewsletterPro: { staging: 'DP-139', production: null },
  lnContaCabecalho: { staging: 'DP-139', production: 'DP-145' }, // DP-145 (18/12/2026): o Founder aprovou o "Entrar" da Conta LN no cabeçalho em produção
  lnPatrocinio: { staging: 'DP-139', production: 'DP-143' }, // DP-143 (17/12/2026): o Founder mandou publicar as Fases 4 e 5 sem cobrança; webinars no ar
  lnPro: { staging: 'DP-139', production: 'DP-142' }, // DP-142 (17/12/2026): o Founder pediu a vitrine Pro no menu, aberta, sem cobrança
  intelligencePessoas: { staging: 'DP-38', production: 'DP-118' },
  intelligenceDiretorio: { staging: 'DP-118', production: null }, // 07/12/2026: o dono tira Empresas, Pessoas e Moves de produção e deixa só o radar // DP-118 (06/12/2026): o Founder liga pessoas em produção (só dado público e declarado; nada inferido)
  openbotDispatch: { staging: 'DP-41', production: null },
  leitorViaProvedor: { staging: 'DP-32', production: null }, // ADR-022 adendo 2: provedores de desbloqueio em páginas públicas, só staging // piloto só no staging, só assinaturas, sem API tarifada nem publicação
  adServerVendas: { staging: 'DP-43', production: 'DP-118' }, // DP-118 (06/12/2026): o Founder liga a venda de anúncios e o comercial em produção
  portalFormularios: { staging: 'DP-57', production: 'DP-57' }, // formulário de proposta (DP-57): produção por commit (PRODUCTION_FLAGS_ON); staging por LN_FLAGS_ON, para ensaiar antes
  publicacaoPortal: { staging: 'DP-76', production: 'DP-76' }, // publicação pelo CMS/Studio (DP-76): produção por commit; MFA, materias:publish e recibo continuam obrigatórios
  // DP-115 (05/12/2026): fábrica editorial, ilustrações e Instagram autônomos em produção; regras determinísticas, checagem, recibo, tetos diários,
  // kill switches (LN_FACTORY_PAUSED, LN_SOCIAL_PAUSED) e o teto de US$ 50/mês continuam obrigatórios. rotulagemIa fica desligada: o Founder decidiu em 05/12/2026 que não há rótulo de IA ao leitor.
  editorialCollector: { staging: 'DP-115', production: 'DP-115' },
  agendaColetor: { staging: 'DP-126', production: 'DP-126' },
  portalMarketData: { staging: 'DP-132', production: 'DP-132' }, // DP-132 (08/12/2026): o Founder liga o Market Data (transferências, milheiro, cartões); o índice segue com portão próprio // DP-126 (07/12/2026): o Founder pede a agenda preenchida; só fatos com fonte, sem modelo
  editorialPipeline: { staging: 'DP-115', production: 'DP-115' },
  modelosHabilitados: { staging: 'DP-115', production: 'DP-115' },
  publicacaoAutonoma: { staging: 'DP-115', production: 'DP-115' },
  instagram: { staging: 'DP-115', production: 'DP-115' },
  // DP-115 (nota de 05/12/2026): o canal social é o LinkedIn (página Loyalty News), por decisão do Founder; só channels: ['linkedin'].
  linkedin: { staging: 'DP-115', production: 'DP-115' },
  // DP-136 (08/12/2026): o Founder aprova a área do assinante por link com token (PR 181); cobrança e envio seguem desligados
  intelligenceAssinantes: { staging: 'DP-136', production: 'DP-136' },
  // DP-137 (15/12/2026): o dono liga a medição própria do portal (contagem agregada sem cookie) e a tela Analytics do Studio
  analytics: { staging: 'DP-137', production: 'DP-137' },
} as const satisfies Partial<Record<FlagName, FlagRelease>>;

/**
 * ADR-022, ligação em PRODUÇÃO por commit revisado (DP-57). As flags desta lista ligam em APP_ENV=production SEM variável de ambiente:
 * o conjunto é código, entra por PR revisado e vale para o commit implantado (o /api/health mostra o resultado).
 * Regras (falha fechada no resolveFlags): cada nome precisa de FLAG_RELEASES[nome].production com id DP-NN(N) válido; sem ele, a subida
 * em produção é recusada. LN_FLAGS_ON continua proibida em produção (guard-env e resolvedor). Não vale fora de production (local, CI, staging).
 * DP-76 acrescenta publicacaoPortal. DP-118 (06/12/2026) acrescenta intelligencePessoas e adServerVendas, por decisão do Founder.
 */
export const PRODUCTION_FLAGS_ON = [
  'portalFormularios',
  'publicacaoPortal',
  // DP-115: autonomia editorial, ilustrações, Instagram e LinkedIn (canal social do Founder, 05/12/2026)
  'editorialCollector',
  'editorialPipeline',
  'modelosHabilitados',
  'publicacaoAutonoma',
  'instagram',
  'linkedin',
  // DP-118: Intelligence com pessoas e venda de anúncios (comercial) em produção
  'intelligencePessoas',
  'adServerVendas',
  // DP-126: agenda de eventos coletada (semente curada + Panrotas)
  'agendaColetor',
  // DP-132: Market Data do portal (campanhas do Intelligence: transferências, milheiro, cartões)
  'portalMarketData',
  // DP-136: área do assinante do Intelligence (leitura por link com token; sem cobrança nem envio)
  'intelligenceAssinantes',
  // DP-137: medição própria do portal, agregada e sem cookie (Studio > Analytics)
  'analytics',
  // DP-140: Market Data no visual LN 2027 (variação C), liberado pelo Founder em 17/12/2026
  'lnMarketData',
  // DP-141: /programas (Fase 1) e /campanhas (Fase 2) do LN 2027, ligados pelo Founder em 17/12/2026
  'lnProgramas',
  'lnCampanhas',
  // DP-142: vitrine /pro e item "Pro" no menu, abertos e sem cobrança (corte premium desligado), pedido do Founder em 17/12/2026
  'lnPro',
  // DP-143: webinars da Fase 4 (inscrição sem conta, patrocinador com consentimento separado), sem cobrança
  'lnPatrocinio',
  // DP-144: Conta LN com entrada por celular e código no WhatsApp (wa-gateway, número do Revela)
  'lnConta',
  // DP-145: "Entrar" / "Minha conta" da Conta LN no cabeçalho do portal
  'lnContaCabecalho',
] as const satisfies readonly FlagName[];

/**
 * Hosts públicos da produção (N7): o staging RECUSA subir com NEXT_PUBLIC_SITE_URL de qualquer um deles (staging não pode ser a produção mal configurada).
 * DP-54 (24/11/2026): domínio da marca (www é o canônico; o apex redireciona para o www) e o host da Vertra do `ln-prod-web`.
 */
export const PRODUCTION_HOSTS: readonly string[] = ['www.loyaltynews.com.br', 'loyaltynews.com.br', 'loyaltynews.vertraweb.app'];

export type FlagEnv = 'staging' | 'production';

export interface ResolvedFlags {
  /** Ambiente efetivo; null = local/ci/ausente (nada liga). */
  ambiente: FlagEnv | null;
  state: FlagState;
  /** Nomes ligados (para /api/health): em produção, os de PRODUCTION_FLAGS_ON; no staging, na ordem de LN_FLAGS_ON. */
  on: FlagName[];
  /** Linha de log da subida, ex.: "flags ligadas: intelligencePessoas (DP-38, staging)". */
  logLine: string;
  /** Avisos (ex.: LN_FLAGS_ON preenchida fora de staging/produção). */
  warnings: string[];
}

const MAX_FLAGS_INPUT = 512;
const SAFE_NAME = /^[A-Za-z]{1,40}$/;

/** APP_ENV → ambiente de flags (N3): trim + lower; `staging`; `production`/`producao`; outro valor = null. */
export function flagEnvFrom(appEnv: string | undefined): FlagEnv | null {
  const v = (appEnv ?? '').trim().toLowerCase();
  if (v === 'staging') return 'staging';
  if (v === 'production' || v === 'producao') return 'production';
  return null;
}

function isFlagName(n: string): n is FlagName {
  return Object.prototype.hasOwnProperty.call(FLAG_DEFAULTS, n);
}

function releaseOf(name: FlagName, amb: FlagEnv): string | null {
  const r = (FLAG_RELEASES as Partial<Record<FlagName, FlagRelease>>)[name];
  const id = r ? r[amb] : null;
  return typeof id === 'string' && DECISION_ID.test(id) ? id : null;
}

/**
 * Valida uma lista de ligação por commit em produção (pura; resolveFlags usa PRODUCTION_FLAGS_ON). Falha fechada: nome desconhecido
 * ou sem FLAG_RELEASES[nome].production válido lança Error citando só o nome. Repetidos contam uma vez. Exportada para teste.
 */
export function productionFlagsByCommit(lista: readonly string[]): { nome: FlagName; decisao: string }[] {
  const out: { nome: FlagName; decisao: string }[] = [];
  for (const n of lista) {
    if (!isFlagName(n)) throw new Error(`Subida recusada: PRODUCTION_FLAGS_ON com flag desconhecida ${SAFE_NAME.test(n) ? n : 'nome inválido'} (ADR-022)`);
    const decisao = releaseOf(n, 'production');
    if (!decisao) throw new Error(`Subida recusada: flag ${n} em PRODUCTION_FLAGS_ON sem decisão para production (ADR-022)`);
    if (out.some((x) => x.nome === n)) continue;
    out.push({ nome: n, decisao });
  }
  return out;
}

function hostOf(url: string | undefined): string | null {
  if (!url || !url.trim()) return null;
  try {
    return new URL(url.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Resolve as flags de produto a partir do ambiente (função pura, ADR-022). Falha fechada: lança Error com mensagem
 * que cita só o nome da flag (ou "nome inválido") e o ambiente, nunca o valor bruto de LN_FLAGS_ON (N4).
 */
export function resolveFlags(env: Record<string, string | undefined>): ResolvedFlags {
  const state: FlagState = { ...FLAG_DEFAULTS };
  const raw = env.LN_FLAGS_ON ?? '';
  const ambiente = flagEnvFrom(env.APP_ENV);
  const warnings: string[] = [];
  const empty = (logLine = 'flags ligadas: nenhuma'): ResolvedFlags => ({ ambiente, state, on: [], logLine, warnings });

  if (ambiente === 'staging') {
    // N7: staging não pode ser a produção mal configurada.
    if (env.PORTAL_INDEXAVEL !== undefined) throw new Error('Subida recusada: modo staging com PORTAL_INDEXAVEL definida (ADR-022)');
    const h = hostOf(env.NEXT_PUBLIC_SITE_URL);
    if (h && PRODUCTION_HOSTS.map((x) => x.toLowerCase()).includes(h)) throw new Error('Subida recusada: modo staging com NEXT_PUBLIC_SITE_URL de produção (ADR-022)');
  }

  const on: FlagName[] = [];
  const parts: string[] = [];

  if (ambiente === 'production') {
    // DP-57: em produção a flag liga por commit (PRODUCTION_FLAGS_ON), nunca por variável. Cada nome precisa da decisão de produção.
    for (const { nome, decisao } of productionFlagsByCommit(PRODUCTION_FLAGS_ON)) {
      state[nome] = true;
      on.push(nome);
      parts.push(`${nome} (${decisao}, production, por commit)`);
    }
  }

  const resultado = (): ResolvedFlags => ({ ambiente, state, on, logLine: on.length ? `flags ligadas: ${parts.join(', ')}` : 'flags ligadas: nenhuma', warnings });

  if (!raw.trim()) return resultado();
  if (ambiente === null) {
    warnings.push('LN_FLAGS_ON ignorada: APP_ENV não é staging nem production (ADR-022)');
    return empty();
  }
  if (raw.length > MAX_FLAGS_INPUT) throw new Error(`Subida recusada: LN_FLAGS_ON acima de ${MAX_FLAGS_INPUT} caracteres (ADR-022)`);

  for (const item of raw.split(',')) {
    const n = item.trim();
    if (!n) continue;
    if (!isFlagName(n)) throw new Error(`Subida recusada: flag desconhecida ${SAFE_NAME.test(n) ? n : 'nome inválido'} em LN_FLAGS_ON (ADR-022)`);
    const decisao = releaseOf(n, ambiente);
    if (!decisao) throw new Error(`Subida recusada: flag ${n} sem decisão para ${ambiente} (ADR-022)`);
    // Produção: mesmo com decisão, a variável não liga nada (DP-57: só por commit, PRODUCTION_FLAGS_ON). O guard-env já recusa antes.
    if (ambiente === 'production') throw new Error(`Subida recusada: flag ${n} por LN_FLAGS_ON em production; em produção a flag liga só por commit (PRODUCTION_FLAGS_ON) (ADR-022)`);
    if (state[n]) continue;
    state[n] = true;
    on.push(n);
    parts.push(`${n} (${decisao}, ${ambiente})`);
  }
  return resultado();
}

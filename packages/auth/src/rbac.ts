// RBAC do LN Studio. PROPOSTA de papéis (não há lista de papéis nos documentos lidos); o
// Chief Architect/PM pode ajustar. Negação por padrão: ação não listada é proibida.

export const ROLES = ['admin', 'editor_chefe', 'editor', 'revisor', 'comercial', 'leitor'] as const;
export type Role = (typeof ROLES)[number];

export const RESOURCES = [
  'editorias', 'materias', 'fontes', 'midia', 'agenda', 'entidades', 'inventario', 'campanhas', 'social', 'site', 'orcamento', 'usuarios', 'auditoria',
  /** Fila de pedidos do titular (DP-38): contém dado pessoal; só editor-chefe e admin. */
  'titular',
  /** LN 2027 (DP-139): base de programas de fidelidade (conteúdo editorial) e marcas/logos. Comercial não edita programas. */
  'programas', 'marcas',
  /** LN 2027, Fase 2: curadoria das campanhas dos programas ("Promoções dos programas"); patrocínio: comercial marca, chefia aprova. */
  'promocoes',
  /** LN 2027, Fase 3: Studio > Newsletter (edições da The Loyal e da Pro). Patrocínio: só o comercial edita o bloco. */
  'newsletter',
  /** LN 2027, Fases 4 e 5 (só coleta de dados, sem cobrança): webinars, estudos, fornecedores, acesso Pro manual e leads
   *  (inscritos, downloads, pedidos, lista de interesse). Leads têm dado pessoal: exportar é update em 'leads' e fica registrado. */
  'webinars', 'estudos', 'fornecedores', 'assinaturas', 'leads',
] as const;
export type Resource = (typeof RESOURCES)[number];

export const ACTIONS = ['read', 'create', 'update', 'delete', 'transition', 'publish'] as const;
export type Action = (typeof ACTIONS)[number];

type Grant = Partial<Record<Resource, readonly Action[]>>;
const CRUD = ['read', 'create', 'update', 'delete'] as const;

const MATRIX: Record<Role, Grant> = {
  admin: Object.fromEntries(RESOURCES.map((r) => [r, [...ACTIONS]])) as Grant,
  editor_chefe: {
    editorias: CRUD, materias: [...CRUD, 'transition', 'publish'], fontes: CRUD, midia: CRUD, agenda: [...CRUD, 'transition'],
    entidades: CRUD, inventario: ['read'], campanhas: ['read'], social: ['read', 'create', 'publish'], site: ['read', 'create', 'update', 'transition', 'publish'], orcamento: ['read'], auditoria: ['read'],
    titular: ['read', 'update', 'transition'],
    programas: [...CRUD, 'transition', 'publish'], marcas: [...CRUD, 'publish'], promocoes: [...CRUD, 'transition', 'publish'],
    newsletter: [...CRUD, 'transition', 'publish'],
    webinars: [...CRUD, 'publish'], estudos: [...CRUD, 'publish'], fornecedores: [...CRUD, 'publish'], assinaturas: CRUD, leads: ['read', 'update'],
  },
  editor: {
    editorias: ['read'], materias: ['read', 'create', 'update', 'transition'], fontes: ['read', 'create', 'update'],
    midia: ['read', 'create', 'update'], agenda: ['read', 'create', 'update'], entidades: ['read', 'create', 'update'],
    social: ['read', 'create'], site: ['read', 'create', 'update'],
    // Redator do fluxo LN 2027: cria e edita rascunho e envia para revisão (transition); publicar é do editor-chefe.
    programas: ['read', 'create', 'update', 'transition'], marcas: ['read', 'create', 'update'],
    // Confere ou descarta campanha e registra a que o motor não leu; aprovar patrocínio é da chefia.
    promocoes: ['read', 'create', 'update', 'transition'],
    // Monta, pré-visualiza, envia teste e agenda a edição; o bloco de patrocínio é do comercial (conferido na API).
    newsletter: ['read', 'create', 'update', 'transition'],
    // Rascunhos de webinar, estudo e fornecedor; publicar é da chefia. Não vê leads nem acesso Pro.
    webinars: ['read', 'create', 'update'], estudos: ['read', 'create', 'update'], fornecedores: ['read', 'create', 'update'],
  },
  revisor: {
    editorias: ['read'], materias: ['read', 'transition'], fontes: ['read'], midia: ['read'], agenda: ['read'], entidades: ['read'], social: ['read'], site: ['read'],
    programas: ['read'], marcas: ['read'], promocoes: ['read'], newsletter: ['read'],
  },
  comercial: {
    midia: ['read'], agenda: ['read'], inventario: CRUD, campanhas: [...CRUD, 'transition'], entidades: ['read'],
    // Comercial cadastra marca/logo como pendente (anunciantes), mas não aprova e não edita programas.
    programas: ['read'], marcas: ['read', 'create', 'update'],
    // Comercial só marca o patrocínio (a API limita os campos); a chefia aprova o selo.
    promocoes: ['read', 'update'],
    // Edita só o bloco de patrocínio da edição (a API recusa o resto).
    newsletter: ['read', 'update'],
    // Comercial cuida dos webinars e fornecedores (rascunho; a chefia publica), concede acesso Pro e exporta leads.
    webinars: ['read', 'create', 'update'], estudos: ['read'], fornecedores: ['read', 'create', 'update'], assinaturas: CRUD, leads: ['read', 'update'],
  },
  leitor: {
    editorias: ['read'], materias: ['read'], fontes: ['read'], midia: ['read'], agenda: ['read'], entidades: ['read'],
    inventario: ['read'], campanhas: ['read'], programas: ['read'], marcas: ['read'], promocoes: ['read'],
  },
};

export function can(role: string | null | undefined, resource: Resource, action: Action): boolean {
  if (!role || !(ROLES as readonly string[]).includes(role)) return false;
  return MATRIX[role as Role][resource]?.includes(action) ?? false;
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Matriz completa, para o teste negativo por papel (ADR-011) e para documentação. */
export function matrix(): Record<Role, Grant> {
  return MATRIX;
}

// Registro dos módulos do LN Studio (Blueprint v2.0 §5 e §9, rotas /admin/*). Fonte única da navegação, do controle de acesso e dos estados vazios.
import type { FlagName } from '@ln/contracts';
import type { Role, Session } from '@ln/auth';

export type GrupoId = 'editorial' | 'distribuicao' | 'intelligence' | 'comercial' | 'organizacao' | 'tecnologia' | 'administracao';

export const GRUPOS: Record<GrupoId, string> = {
  editorial: 'Editorial',
  distribuicao: 'Distribuição e Growth',
  intelligence: 'Intelligence',
  comercial: 'Comercial',
  organizacao: 'Organização agêntica',
  tecnologia: 'Tecnologia e custos',
  administracao: 'Administração',
};

export interface StudioModule {
  slug: string;
  nome: string;
  grupo: GrupoId;
  descricao: string;
  /** Funções essenciais (Blueprint §5): listadas no estado vazio como escopo previsto. */
  funcoes: readonly string[];
  /** Papéis com acesso. Negar por padrão: papel fora da lista não entra. */
  roles: readonly Role[];
  /** Flag do contrato que libera o backend do módulo, quando existir. Desligada por padrão. */
  flag?: FlagName;
  /** true: tela com funcionamento próprio (hoje só o CMS editorial). false: tela funcional com estado vazio. */
  implementado: boolean;
  /** Rota(s) /admin do Blueprint §9 que este módulo cobre. */
  rotasBlueprint?: readonly string[];
  /** Flag que, desligada, TIRA o módulo do Studio (some da navegação e a tela responde 404). Código e dados ficam. */
  ocultoSem?: FlagName;
  /**
   * Fora do Studio (fechamento de 11/12/2026, pedido do proprietário): tela sem uso ou só com estado vazio. Some da navegação e a rota
   * responde 404; código e dados ficam, e voltar é tirar esta marca.
   */
  retirado?: true;
}

const EDITORIAL: readonly Role[] = ['admin', 'editor_chefe', 'editor', 'revisor'];
const EDITORIAL_LEITURA: readonly Role[] = [...EDITORIAL, 'leitor'];
const COMERCIAL: readonly Role[] = ['admin', 'comercial'];
const CHEFIA: readonly Role[] = ['admin', 'editor_chefe'];
const ADMIN: readonly Role[] = ['admin'];
const TODOS: readonly Role[] = ['admin', 'editor_chefe', 'editor', 'revisor', 'comercial', 'leitor'];

export const MODULES: readonly StudioModule[] = [
  { slug: 'cms', nome: 'CMS editorial', grupo: 'editorial', descricao: 'Fila editorial, editor com fontes, imagem e base de direito, versões, revisão e fila de checagem.', funcoes: ['Fila por estado, editoria e busca', 'Editor com fontes e claims', 'Imagem e base de direito', 'Versões (edição gera nova versão)', 'Fila de checagem e aprovação ligada à versão'], roles: EDITORIAL_LEITURA, implementado: true },
  { slug: 'fontes', nome: 'Banco de fontes', grupo: 'editorial', descricao: 'Cadastro de fontes públicas, conectores, permissão e cooldown.', funcoes: ['CRUD de fontes', 'Conectores e teste de fetch permitido', 'Status, permissão e licença', 'Cooldown e logs'], roles: EDITORIAL, implementado: true },
  { slug: 'publicacoes', nome: 'Publicações', grupo: 'editorial', descricao: 'Matérias que foram ao ar (Fábrica e manuais), despublicação com motivo e histórico de recibos, correções e despublicações.', funcoes: ['Publicações por estado e origem', 'Despublicação com motivo (chefia)', 'Histórico de recibos, correções e despublicações'], roles: EDITORIAL, flag: 'publicacaoAutonoma', implementado: true },
  { slug: 'agenda', nome: 'Agenda e eventos', grupo: 'editorial', descricao: 'Calendário editorial e eventos moderados com fonte oficial.', funcoes: ['CRUD de eventos e moderação', 'Datas, links e cobertura', 'Calendário editorial multicanal'], roles: EDITORIAL, implementado: true },
  { slug: 'programas', nome: 'Programas', grupo: 'editorial', descricao: 'Base de programas de fidelidade (LN 2027): dados por bloco, sempre com fonte oficial, revisão da chefia, histórico de mudanças e notícias ligadas.', funcoes: ['Lista com indicadores e abas', 'Edição por seções com fontes por bloco', 'Revisão, publicação e histórico com diff', 'Mudanças de programa e notícias ligadas'], roles: TODOS, implementado: true, ocultoSem: 'lnProgramas' },
  { slug: 'marcas', nome: 'Marcas e logos', grupo: 'editorial', descricao: 'Logos oficiais dos programas com origem registrada: envio validado, pré-visualização clara e escura, aprovação da chefia e lista de pendências.', funcoes: ['Grade de selos com status', 'Envio de SVG/PNG validado', 'Origem e data do download', 'Aprovar e retirar'], roles: TODOS, implementado: true, ocultoSem: 'lnProgramas' },
  { slug: 'promocoes', nome: 'Promoções dos programas', grupo: 'editorial', descricao: 'Campanhas dos programas lidas pelo motor do Intelligence (a mesma base de /indicadores): conferência da redação, descarte de leitura errada, condições, patrocínio e registro do que o motor não leu.', funcoes: ['Ativas, próximas e para verificar', 'Conferir ou descartar com motivo', 'Condições, link de participação e segmentos', 'Patrocínio: comercial marca, chefia aprova'], roles: TODOS, implementado: true, ocultoSem: 'lnCampanhas' },
  { slug: 'newsletter', nome: 'Newsletter', grupo: 'editorial', descricao: 'Edições da The Loyal (diária) e da The Loyal Pro (semanal) montadas com campanhas, mudanças, notícias e agenda da base; prévia, teste e agendamento. Funil do cadastro da Conta LN e fila de alertas. Nada é enviado até ligar o serviço de e-mail.', funcoes: ['Edição com blocos puxados da base', 'Prévia do e-mail e versão texto', 'Teste e agendamento (envio desligado)', 'Funil do cadastro, inscritos e fila de alertas'], roles: [...EDITORIAL, 'comercial'], implementado: true, ocultoSem: 'lnConta' },
  { slug: 'estudos', nome: 'Estudos', grupo: 'editorial', descricao: 'Estudos em PDF (LN 2027, Pro): cadastro com o arquivo, publicação pela chefia, downloads com formulário, consentimentos ao patrocinador e exportação dos leads.', funcoes: ['Cadastro com o PDF (até 20 MB)', 'Publicar e despublicar (chefia)', 'Downloads e consentimentos por estudo', 'Exportação interna e para o patrocinador'], roles: ['admin', 'editor_chefe', 'editor', 'comercial'], implementado: true, ocultoSem: 'lnPro' },
  { slug: 'webinars', nome: 'Webinars', grupo: 'comercial', descricao: 'Webinars gratuitos com inscrição sem a Conta LN e patrocinador opcional: rascunho, publicação pela chefia, inscritos, consentimentos e exportação em CSV (interna e para o patrocinador, só com quem consentiu).', funcoes: ['Lista com inscritos e consentimentos', 'Rascunho, publicação e status', 'Patrocinador do módulo Marcas', 'Exportação interna e para o patrocinador'], roles: ['admin', 'editor_chefe', 'editor', 'comercial'], implementado: true, ocultoSem: 'lnPatrocinio' },
  { slug: 'editorias', nome: 'Editorias', grupo: 'editorial', descricao: 'As dez editorias, tags e redações especializadas.', funcoes: ['Dez editorias', 'Tags', 'Redações (desks): editor, redator, cobertura'], roles: EDITORIAL, implementado: false, rotasBlueprint: ['/admin/editorial/desks'], retirado: true },
  { slug: 'home-menus', nome: 'Home e menus', grupo: 'editorial', descricao: 'Ordem dos blocos da home, menus, rodapé e espaços publicitários.', funcoes: ['Ordenação e pin', 'Agendamento', 'Preview e rollback', 'Posições com dimensão reservada'], roles: CHEFIA, implementado: true },
  { slug: 'seo', nome: 'SEO', grupo: 'editorial', descricao: 'Canônica, redirecionamentos, indexação, sitemap e RSS.', funcoes: ['Redirects', 'Indexação e sitemap', 'Dados estruturados', 'Links internos'], roles: EDITORIAL, implementado: true },
  { slug: 'piloto', nome: 'Leitura do piloto', grupo: 'editorial', descricao: 'Leitura rápida das 10 matérias do piloto: texto, fontes, checagem, revisão e tom lado a lado, com o registro de fatos não suportados. Sem publicar.', funcoes: ['10 matérias do piloto', 'Texto e evidências lado a lado', 'Registro da leitura por gravidade', 'Resultado do critério do PM'], roles: CHEFIA, implementado: true, ocultoSem: 'openbotDispatch' },
  { slug: 'midia', nome: 'Biblioteca de mídia', grupo: 'editorial', descricao: 'Upload com metadados, evidência de licença, expiração e texto alternativo.', funcoes: ['Upload e metadados', 'Evidência de licença e expiração', 'Texto alternativo', 'Deduplicação'], roles: EDITORIAL, implementado: true },
  { slug: 'social', nome: 'Redes sociais', grupo: 'distribuicao', descricao: 'Posts automáticos no LinkedIn depois de cada publicação da Fábrica; pacotes manuais por canal, aprovação e status.', funcoes: ['Cópias por canal e preview', 'Aprovação', 'Fallback export/manual', 'Status e deduplicação'], roles: EDITORIAL, flag: 'linkedin', implementado: true },
  { slug: 'creative', nome: 'Cards sociais', grupo: 'distribuicao', descricao: 'Cards sociais por template (matéria e análise autoral), prévia, revisão e download do PNG. Nada publica.', funcoes: ['Templates de peça', 'Composição determinística', 'Aprovação de criativo'], roles: EDITORIAL, flag: 'instagram', implementado: true },
  { slug: 'entidades', nome: 'Entidades', grupo: 'intelligence', descricao: 'Cadastro de entidades com evidência por campo.', funcoes: ['Identidade e aliases', 'Evidências e conflitos', 'Revisão e histórico'], roles: EDITORIAL, flag: 'intelligencePessoas', implementado: true, ocultoSem: 'intelligenceDiretorio', rotasBlueprint: ['/admin/intelligence', '/admin/intelligence/entities/{id}', '/admin/intelligence/moves', '/admin/intelligence/graph'] },
  { slug: 'organogramas', nome: 'Organogramas', grupo: 'intelligence', descricao: 'Organograma temporal com evidência por vínculo.', funcoes: ['Árvore expansível', 'Timeline e versões', 'Evidência por vínculo', 'Snapshot'], roles: EDITORIAL, flag: 'intelligencePessoas', implementado: true, ocultoSem: 'intelligenceDiretorio', rotasBlueprint: ['/admin/intelligence/orgchart/{id}'] },
  { slug: 'executivos', nome: 'Executivos', grupo: 'intelligence', descricao: 'Card de cada executivo do setor de fidelidade: foto padronizada, cargo, trajetória, notícias do portal e sinais mensais de troca de empresa (DP-138).', funcoes: ['Cards por segmento e empresa', 'Trajetória profissional', 'Notícias ligadas', 'Sinais de troca de empresa com revisão'], roles: EDITORIAL, flag: 'intelligencePessoas', implementado: true }, // visível sem o diretório (decisão do dono 16/12): só cards, sem Moves/Empresas
  { slug: 'radar', nome: 'Radar de campanhas', grupo: 'intelligence', descricao: 'Campanhas de fidelidade do mês, contra-ataques táticos entre programas, previsões e desempenho do motor.', funcoes: ['Agenda do mês por programa', 'Contra-ataques com rótulo do editor', 'Previsão de respostas e próximos movimentos', 'Cobertura 12 origens × 3 programas', 'Métricas de desempenho'], roles: EDITORIAL_LEITURA, implementado: true },
  { slug: 'watchlists', nome: 'Acompanhamento', grupo: 'intelligence', descricao: 'Acompanhamento de entidades e movimentações.', funcoes: ['Entidades acompanhadas', 'Alertas de movimentação'], roles: TODOS, flag: 'intelligencePessoas', implementado: true, ocultoSem: 'intelligenceDiretorio' },
  { slug: 'correcoes-titular', nome: 'Pedidos do titular', grupo: 'intelligence', descricao: 'Fila de pedidos de correção ou remoção de pessoas, cargos e Moves, com prazo interno, responsável e decisão auditada.', funcoes: ['Fila por prazo e estado', 'Atribuir responsável', 'Corrigir, remover cargo ou pessoa, negar com motivo', 'Trilha de auditoria'], roles: CHEFIA, implementado: true },
  { slug: 'crm', nome: 'CRM', grupo: 'comercial', descricao: 'Leads, pipeline, propostas e histórico.', funcoes: ['Leads e pipeline', 'Proposta versionada', 'Tarefas e histórico'], roles: COMERCIAL, implementado: true },
  { slug: 'inventario', nome: 'Inventário', grupo: 'comercial', descricao: 'Slots, capacidade e reserva. Nenhum formato sem capacidade fica à venda.', funcoes: ['Calendário por slot', 'Capacidade e reserva', 'Exclusividade e preview'], roles: COMERCIAL, flag: 'adServerVendas', implementado: true },
  { slug: 'campanhas', nome: 'Campanhas', grupo: 'comercial', descricao: 'Flights, criativos, UTM, entrega e relatório.', funcoes: ['Flight e anunciante', 'Criativos e pesos', 'UTM e relatório'], roles: COMERCIAL, flag: 'adServerVendas', implementado: true },
  { slug: 'pro', nome: 'Planos e acesso Pro', grupo: 'comercial', descricao: 'LN Pro (LN 2027): planos sem preço enquanto tudo é grátis, acesso concedido à mão por e-mail, lista de interesse com exportação e pedidos com baixa manual (só com a cobrança ligada).', funcoes: ['Planos: nome, benefícios, preço e periodicidade', 'Conceder, suspender e cancelar acesso', 'Lista de interesse e exportação CSV', 'Pedidos com baixa manual'], roles: ['admin', 'editor_chefe', 'comercial'], implementado: true, ocultoSem: 'lnPro' },
  { slug: 'fornecedores', nome: 'Fornecedores', grupo: 'comercial', descricao: 'Diretório de fornecedores do mercado de fidelidade (LN Pro): cadastro ligado a uma marca, soluções, cases, destaque pago com selo, publicação pela chefia e pedidos de apresentação.', funcoes: ['Lista com status e pedidos', 'Cadastro e edição ligados a uma marca', 'Publicar e despublicar (chefia)', 'Pedidos de apresentação e exportação'], roles: ['admin', 'editor_chefe', 'editor', 'comercial'], implementado: true, ocultoSem: 'lnPro' },
  { slug: 'analytics', nome: 'Analytics', grupo: 'comercial', descricao: 'Audiência do portal pela medição própria, sem cookie: visualizações por dia, páginas mais lidas, origem e dispositivo.', funcoes: ['Visualizações por dia', 'Páginas mais lidas', 'Origem e dispositivo'], roles: [...COMERCIAL, 'editor_chefe'], flag: 'analytics', implementado: true, ocultoSem: 'analytics' },
  { slug: 'organizacao', nome: 'Organização agêntica', grupo: 'organizacao', descricao: 'Command center, organograma de agentes, diretorias e redações.', funcoes: ['Command center', 'Organograma de agentes', 'Agentes e diretorias'], roles: CHEFIA, flag: 'rituais', implementado: true, rotasBlueprint: ['/admin/command', '/admin/organization', '/admin/agents/{id}', '/admin/departments/{id}'], ocultoSem: 'rituais' },
  { slug: 'reunioes', nome: 'Calendário de reuniões', grupo: 'organizacao', descricao: 'Reuniões e rituais por dia, semana e mês.', funcoes: ['Calendário dia/semana/mês', 'Convocação', 'Sala e ata'], roles: CHEFIA, flag: 'rituais', implementado: true, rotasBlueprint: ['/admin/meetings', '/admin/meetings/{id}'], ocultoSem: 'rituais' },
  { slug: 'decisoes', nome: 'Decisões e atas', grupo: 'organizacao', descricao: 'Action tracker auditável.', funcoes: ['Decisões e ações', 'Prazo, SLA e evidência', 'Reabrir e escalar'], roles: CHEFIA, flag: 'rituais', implementado: true, rotasBlueprint: ['/admin/actions'], ocultoSem: 'rituais' },
  { slug: 'modelops', nome: 'ModelOps', grupo: 'tecnologia', descricao: 'Catálogo de modelos, roteamento e evals.', funcoes: ['Catálogo e health', 'Regras de roteamento (dry run)', 'Evals e promoção humana'], roles: ADMIN, flag: 'modelosHabilitados', implementado: true, rotasBlueprint: ['/admin/modelops', '/admin/modelops/routing', '/admin/modelops/evals', '/admin/workflows'] },
  { slug: 'finops', nome: 'FinOps', grupo: 'tecnologia', descricao: 'Orçamento, consumo, forecast e kill switch.', funcoes: ['Reservado × real', 'Forecast e alertas', 'Kill switch'], roles: ADMIN, flag: 'modelosHabilitados', implementado: true, rotasBlueprint: ['/admin/finops'] },
  { slug: 'catalogo', nome: 'Catálogo de componentes', grupo: 'tecnologia', descricao: 'Componentes do estilo LN (formato Mongarde com as cores da LN) em todos os estados, nos temas claro e escuro, com o código de uso.', funcoes: ['Componentes e estados', 'Temas claro e escuro', 'Código de uso'], roles: TODOS, implementado: true },
  { slug: 'auditoria', nome: 'Auditoria', grupo: 'tecnologia', descricao: 'Trilha de ações, trust e integrações.', funcoes: ['Trilha de ações por identidade', 'Fact check, licenças e LGPD', 'Integrações e credenciais mascaradas'], roles: ADMIN, implementado: true, rotasBlueprint: ['/admin/trust', '/admin/integrations'] },
  { slug: 'configuracoes', nome: 'Configurações', grupo: 'administracao', descricao: 'Domínio, identidade, segredos por referência, retenção e políticas.', funcoes: ['Domínio e identidade', 'Segredos por referência', 'Retenção e backup'], roles: ADMIN, implementado: false, retirado: true },
  { slug: 'permissoes', nome: 'Permissões', grupo: 'administracao', descricao: 'Papéis, MFA e matriz de acesso.', funcoes: ['Papéis e usuários', 'MFA', 'Matriz de acesso por módulo'], roles: ADMIN, implementado: false, retirado: true },
];

export function findModule(slug: string): StudioModule | undefined {
  return MODULES.find((m) => m.slug === slug);
}

export type AccessResult = { ok: true } | { ok: false; reason: 'NO_SESSION' | 'NO_MFA' | 'FORBIDDEN' };

/** Negar por padrão: sem sessão, sem MFA ou sem papel listado, o acesso é recusado. */
export function checkAccess(session: Session | null, allowed: readonly Role[]): AccessResult {
  if (!session) return { ok: false, reason: 'NO_SESSION' };
  if (!session.mfa) return { ok: false, reason: 'NO_MFA' };
  if (!session.roles.some((r) => allowed.includes(r))) return { ok: false, reason: 'FORBIDDEN' };
  return { ok: true };
}

export function canAccessModule(session: Session | null, mod: StudioModule): boolean {
  return checkAccess(session, mod.roles).ok;
}

/** Módulos visíveis para a sessão. `flagLigada` decide os módulos com `ocultoSem` (sem ela, eles ficam de fora). */
export function visibleModules(session: Session | null, flagLigada: (nome: FlagName) => boolean = () => false): StudioModule[] {
  return MODULES.filter((m) => canAccessModule(session, m) && moduloExposto(m, flagLigada));
}

/** false quando o módulo está retirado, ou tem `ocultoSem` e essa flag está desligada. */
export function moduloExposto(mod: StudioModule, flagLigada: (nome: FlagName) => boolean): boolean {
  if (mod.retirado) return false;
  return !mod.ocultoSem || flagLigada(mod.ocultoSem);
}

// LN 2027, Fase 3 (DP-139, flag lnConta): regras puras da Conta LN do leitor. Sem banco, sem rede.
// Sem node:crypto aqui: o arquivo entra nos componentes de cliente. Tokens, senha e descadastro ficam em conta-segredos.ts.
// Tokens: 32 bytes aleatórios em base64url; no banco só o SHA-256. Senha: scrypt com sal. Descadastro: HMAC do leitor e da newsletter.
// TEXTOS DE CONSENTIMENTO: vêm do pacote (02-design/microcopy.md) e AINDA NÃO têm revisão do jurídico. A versão leva "pendente-juridico"
// até o jurídico aprovar; trocar o texto exige versão nova (o registro guarda a cópia exibida).

export const COOKIE_LEITOR = 'ln_leitor';
export const SESSAO_DIAS = 30;
export const LINK_MINUTOS = 15;

export const PERFIS = ['consumidor', 'profissional'] as const;
export type Perfil = (typeof PERFIS)[number];
export const AREAS = ['programa_fidelidade', 'banco_emissor', 'varejo', 'viagem', 'tecnologia', 'agencia', 'consultoria', 'outro'] as const;
export type Area = (typeof AREAS)[number];
export const NOMES_AREA: Record<Area, string> = {
  programa_fidelidade: 'Programa de fidelidade', banco_emissor: 'Banco ou emissor de cartão', varejo: 'Varejo', viagem: 'Viagem e turismo',
  tecnologia: 'Tecnologia', agencia: 'Agência', consultoria: 'Consultoria', outro: 'Outra',
};

export const FINALIDADES = ['newsletter_the_loyal', 'newsletter_the_loyal_pro', 'alertas_campanhas', 'compartilhar_com_patrocinador'] as const;
export type Finalidade = (typeof FINALIDADES)[number];
export const ORIGENS = ['cadastro', 'conta', 'webinar', 'bloco_newsletter', 'descadastro', 'exclusao', 'migracao'] as const;
export type OrigemConsentimento = (typeof ORIGENS)[number];

export const NEWSLETTERS = ['the_loyal', 'the_loyal_pro'] as const;
export type Newsletter = (typeof NEWSLETTERS)[number];
export const FINALIDADE_DA_NEWSLETTER: Record<Newsletter, 'newsletter_the_loyal' | 'newsletter_the_loyal_pro'> = { the_loyal: 'newsletter_the_loyal', the_loyal_pro: 'newsletter_the_loyal_pro' };
export const NOMES_NEWSLETTER: Record<Newsletter, string> = { the_loyal: 'The Loyal', the_loyal_pro: 'The Loyal Pro' };
export const RITMO_NEWSLETTER: Record<Newsletter, string> = {
  the_loyal: 'Todo dia às 7h. Campanhas ativas, agenda e o que mudou nos programas.',
  the_loyal_pro: 'Toda segunda. O que mudou no mercado de fidelidade, com dados e agenda profissional.',
};

/** Texto exibido e versão de cada finalidade. Pendente de revisão do jurídico (pacote, 04-dados/lgpd-consentimentos.md). */
export const TEXTOS_CONSENTIMENTO: Record<Exclude<Finalidade, 'compartilhar_com_patrocinador'>, { versao: string; texto: string }> = {
  newsletter_the_loyal: { versao: 'consent-the-loyal-v1-pendente-juridico', texto: 'Quero receber a newsletter The Loyal (diária).' },
  newsletter_the_loyal_pro: { versao: 'consent-the-loyal-pro-v1-pendente-juridico', texto: 'Quero receber a newsletter The Loyal Pro (semanal, para profissionais).' },
  alertas_campanhas: { versao: 'consent-alertas-v2-pendente-juridico', texto: 'Quero receber pelo WhatsApp alertas de campanhas dos programas que sigo.' },
};

/** Texto do consentimento ao patrocinador (webinars, estudos e fornecedores). Neutro quanto ao tipo de conteúdo; segue pendente de revisão jurídica. */
export function textoPatrocinador(patrocinador: string): { versao: string; texto: string } {
  return {
    versao: 'consent-patrocinador-v2-pendente-juridico',
    texto: `Autorizo compartilhar meu nome, e-mail, cargo e empresa com ${patrocinador}.`,
  };
}

export const NOMES_FINALIDADE: Record<Finalidade, string> = {
  newsletter_the_loyal: 'Newsletter The Loyal', newsletter_the_loyal_pro: 'Newsletter The Loyal Pro', alertas_campanhas: 'Alertas de campanhas',
  compartilhar_com_patrocinador: 'Compartilhar dados com patrocinador',
};

/** Caminho do próprio site para depois de entrar. Qualquer outra coisa vira /conta. */
export function destinoSeguro(d: unknown): string | null {
  if (typeof d !== 'string' || d.length > 300) return null;
  if (!d.startsWith('/') || d.startsWith('//') || d.includes('\\') || [...d].some((ch) => ch.charCodeAt(0) < 32)) return null;
  return d;
}


export interface RegistroConsentimento { finalidade: string; contextoId: string; aceito: boolean; criadoEm: Date }
/** Estado vigente: o registro mais recente de cada (finalidade, contexto). */
export function consentimentosVigentes<T extends RegistroConsentimento>(registros: readonly T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of [...registros].sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime())) out.set(`${r.finalidade}|${r.contextoId}`, r);
  return out;
}
export function aceitou(registros: readonly RegistroConsentimento[], finalidade: Finalidade, contextoId = ''): boolean {
  return consentimentosVigentes(registros).get(`${finalidade}|${contextoId}`)?.aceito === true;
}

/** Próxima etapa do cadastro: consumidor pula a 3 (dados de trabalho). 5 = concluído. */
export function proximaEtapa(atual: number, perfil: Perfil | null): number {
  if (atual === 2 && perfil === 'consumidor') return 4;
  return Math.min(5, atual + 1);
}
export function etapaAnterior(atual: number, perfil: Perfil | null): number {
  if (atual === 4 && perfil === 'consumidor') return 2;
  return Math.max(1, atual - 1);
}

/** Dia em São Paulo (AAAA-MM-DD), para agrupar alertas em um e-mail por pessoa por dia. */
export function diaSaoPaulo(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

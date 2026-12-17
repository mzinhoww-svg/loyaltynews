// Ponto de corte dos recursos premium do portal (LN Pro). Decisão do dono (17/12/2026): os recursos Pro ficam prontos e no ar, mas
// ABERTOS para todos por enquanto, sem cobrança. O corte é uma chave de código (CORTE_PREMIUM_LIGADO), desligada; ligá-la exige
// commit revisado e a decisão do dono (Fase 5, cobrança). A verificação acontece sempre no servidor: as telas chamam acessoPremium()
// e só mostram o conteúdo quando `liberado` for verdadeiro.

/** Nível mínimo de cada recurso, quando o corte estiver ligado. */
export type NivelAcesso = 'aberto' | 'cadastro' | 'pro';

/** Produto do LN Pro a que o recurso pertence (agrupa a vitrine /pro). */
export type ProdutoPro = 'market_data' | 'campanhas' | 'newsletter' | 'estudos' | 'fornecedores';

export const RECURSOS_PREMIUM = {
  campanhas: { rotulo: 'Calendário de campanhas', produto: 'campanhas', nivel: 'pro' },
  campanhas_pro: { rotulo: 'Campanhas Pro: histórico desde 2022', produto: 'campanhas', nivel: 'pro' },
  md_historico: { rotulo: 'Histórico completo do par, com fonte', produto: 'market_data', nivel: 'pro' },
  md_previsao: { rotulo: 'Próximo bônus provável', produto: 'market_data', nivel: 'pro' },
  md_exportacao: { rotulo: 'Exportação dos dados em planilha', produto: 'market_data', nivel: 'pro' },
  md_milheiro: { rotulo: 'Termômetro do milheiro', produto: 'market_data', nivel: 'pro' },
  md_programa: { rotulo: 'Painel por programa', produto: 'market_data', nivel: 'pro' },
} as const satisfies Record<string, { rotulo: string; produto: ProdutoPro; nivel: NivelAcesso }>;

export type RecursoPremium = keyof typeof RECURSOS_PREMIUM;

/** Chave do corte. Desligada: tudo liberado, com o selo "Premium · aberto por enquanto". */
export const CORTE_PREMIUM_LIGADO = false;

/** Quem está pedindo. Hoje ninguém tem plano; o campo existe para o corte futuro. */
export interface ContextoAcesso {
  nivel?: NivelAcesso;
}

export interface AcessoPremium {
  recurso: RecursoPremium;
  premium: true;
  liberado: boolean;
  /** 'aberto': corte desligado, liberado para todos. 'plano': o nível de quem pede cobre o recurso. 'bloqueado': falta nível. */
  motivo: 'aberto' | 'plano' | 'bloqueado';
  nivelExigido: NivelAcesso;
}

const ORDEM: Record<NivelAcesso, number> = { aberto: 0, cadastro: 1, pro: 2 };

export function acessoPremium(recurso: RecursoPremium, ctx: ContextoAcesso = {}, corteLigado: boolean = CORTE_PREMIUM_LIGADO): AcessoPremium {
  const nivelExigido = RECURSOS_PREMIUM[recurso].nivel;
  if (!corteLigado) return { recurso, premium: true, liberado: true, motivo: 'aberto', nivelExigido };
  const ok = ORDEM[ctx.nivel ?? 'aberto'] >= ORDEM[nivelExigido];
  return { recurso, premium: true, liberado: ok, motivo: ok ? 'plano' : 'bloqueado', nivelExigido };
}

/** Recursos de um produto, na ordem do registro (para a vitrine /pro). */
export function recursosDoProduto(produto: ProdutoPro): RecursoPremium[] {
  return (Object.keys(RECURSOS_PREMIUM) as RecursoPremium[]).filter((r) => RECURSOS_PREMIUM[r].produto === produto);
}
